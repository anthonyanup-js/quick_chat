import { Router } from "express";
import { Server } from "socket.io";
import multer from "multer";
import { z } from "zod";
import { db, profile, authenticate, limit } from "./auth";
import { download, upload, remove } from "./services";

const id = z.string().uuid();
const messageFields = {
  id: true,
  fromId: true,
  toId: true,
  createdAt: true,
  readAt: true,
  text: true,
  mime: true,
};
const multipart = multer({
  limits: { fileSize: 16 * 1024 * 1024, fields: 2, files: 1 },
});
function matchesType(file: Express.Multer.File) {
  const data = file.buffer;
  const starts = (hex: string) =>
    data.subarray(0, hex.length / 2).toString("hex") === hex;
  const tag = (offset: number) => data.toString("latin1", offset, offset + 4);
  switch (file.mimetype) {
    case "image/png":
      return starts("89504e470d0a1a0a");
    case "image/jpeg":
      return starts("ffd8ff");
    case "image/gif":
      return tag(0) === "GIF8";
    case "image/webp":
      return tag(0) === "RIFF" && tag(8) === "WEBP";
    case "video/mp4":
      return tag(4) === "ftyp";
    case "video/webm":
      return starts("1a45dfa3");
    case "audio/mpeg":
      return starts("494433") || (data[0] === 255 && (data[1] & 224) === 224);
    case "audio/ogg":
      return tag(0) === "OggS";
    case "audio/wav":
      return tag(0) === "RIFF" && tag(8) === "WAVE";
    default:
      return false;
  }
}
export function chat(io: Server) {
  const api = Router();
  const online = (user: string) => io.sockets.adapter.rooms.has(user);
  io.use(async (socket, next) => {
    try {
      const session = await authenticate(socket.handshake.auth.token);
      if (session) {
        socket.data.session = session;
        return next();
      }
    } catch {}
    next(new Error("Unauthorized"));
  });
  io.on("connection", (socket) => {
    const { userId, id: sid, exp } = socket.data.session;
    socket.join([userId, "session:" + sid]);
    const announce = () =>
      io.to("watch:" + userId).emit("presence", userId, online(userId));
    announce();
    const timer = setTimeout(
      () => socket.disconnect(true),
      exp * 1000 - Date.now(),
    );
    socket.on("disconnect", () => {
      clearTimeout(timer);
      announce();
    });
    socket.on("watch", (input) => {
      const parsed = z.array(id).max(500).safeParse(input);
      if (!parsed.success) return;
      for (const room of socket.rooms)
        if (room.startsWith("watch:")) socket.leave(room);
      for (const peer of parsed.data) {
        socket.join("watch:" + peer);
        socket.emit("presence", peer, online(peer));
      }
    });
  });
  api.use(async (req, res, next) => {
    const session = await authenticate(
      req.headers.authorization?.split(" ")[1] || "",
    );
    if (!session) return res.status(401).json({ error: "Sign in again." });
    res.locals.me = session.userId;
    next();
  });
  api.get("/search", limit(45), async (req, res) => {
    const email = z
      .string()
      .trim()
      .email()
      .toLowerCase()
      .parse(req.query.email);
    const user = await db.user.findUnique({
      where: { email },
      select: profile,
    });
    res.json(user?.id === res.locals.me ? null : user);
  });
  api.get("/chats", async (req, res) => {
    const me: string = res.locals.me;
    const groups = await db.message.groupBy({
      by: ["fromId", "toId"],
      where: { OR: [{ fromId: me }, { toId: me }] },
      _max: { id: true },
    });
    const latest = new Map<string, number>();
    for (const g of groups) {
      const peer = g.fromId === me ? g.toId : g.fromId;
      latest.set(peer, Math.max(latest.get(peer) || 0, g._max.id!));
    }
    const messages = await db.message.findMany({
      where: { id: { in: [...latest.values()] } },
      select: {
        ...messageFields,
        sender: { select: profile },
        recipient: { select: profile },
      },
      orderBy: { id: "desc" },
    });
    const unread = await db.message.groupBy({
      by: ["fromId"],
      where: { toId: me, readAt: null },
      _count: true,
    });
    res.json(
      messages.map(({ sender, recipient, ...last }) => {
        const user = sender.id === me ? recipient : sender;
        return {
          ...user,
          last,
          unread: unread.find((r) => r.fromId === user.id)?._count || 0,
        };
      }),
    );
  });
  api.get("/messages/:peer", async (req, res) => {
    const me = res.locals.me,
      peer = id.parse(req.params.peer);
    const before = z.coerce
      .number()
      .int()
      .positive()
      .optional()
      .parse(req.query.before);
    const rows = await db.message.findMany({
      where: {
        OR: [
          { fromId: me, toId: peer },
          { fromId: peer, toId: me },
        ],
        id: { lt: before },
      },
      select: messageFields,
      orderBy: { id: "desc" },
      take: 50,
    });
    res.json(rows.reverse());
  });
  api.post("/read/:peer", async (req, res) => {
    const me = res.locals.me,
      peer = id.parse(req.params.peer);
    const through = z.number().int().positive().parse(req.body.through);
    await db.message.updateMany({
      where: { fromId: peer, toId: me, readAt: null, id: { lte: through } },
      data: { readAt: new Date() },
    });
    io.to(peer).to(me).emit("read", { fromId: peer, toId: me, through });
    res.sendStatus(204);
  });
  api.post(
    "/messages/:peer",
    limit(90),
    multipart.single("media"),
    async (req, res) => {
      const fromId = res.locals.me,
        toId = id.parse(req.params.peer);
      const text = z
        .string()
        .trim()
        .max(4000)
        .parse(req.body.text || "");
      const mime = req.file?.mimetype;
      if ((!text && !req.file) || (req.file && !matchesType(req.file)))
        return res
          .status(400)
          .json({ error: "Enter a message or select a supported file." });
      if (
        fromId === toId ||
        !(await db.user.findUnique({ where: { id: toId } }))
      )
        return res.sendStatus(404);
      const media = req.file ? await upload(req.file.buffer, mime!) : null;
      const message = await db.message
        .create({
          data: { fromId, toId, text, media, mime },
          select: messageFields,
        })
        .catch(async (error) => {
          if (media) await remove(media);
          throw error;
        });
      io.to(fromId).to(toId).emit("message", message);
      res.json(message);
    },
  );
  api.get("/media/:message", async (req, res) => {
    const me = res.locals.me;
    const message = await db.message.findFirst({
      where: {
        id: z.coerce.number().int().parse(req.params.message),
        OR: [{ fromId: me }, { toId: me }],
      },
    });
    if (!message?.media) return res.sendStatus(404);
    const file = await download(message.media);
    if (!file) return res.sendStatus(404);
    res.set({
      "Content-Type": message.mime!,
      "Content-Length": String(file.length),
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "attachment",
    });
    file.stream.on("error", () => res.destroy()).pipe(res);
  });
  return api;
}
