import { Router, type Response } from "express";
import { PrismaClient } from "@prisma/client";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { createHmac, randomInt, randomUUID } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { required, sendCode } from "./services";

export const db = new PrismaClient();
export const profile = { id: true, name: true, email: true } as const;
export const auth = Router();
const access = required("ACCESS_SECRET"),
  refresh = required("REFRESH_SECRET");
if (access === refresh || Math.min(access.length, refresh.length) < 32)
  throw Error("Use distinct secrets of at least 32 characters");
const ttl = 30 * 86400 * 1000;
const cookie = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: required("APP_URL").startsWith("https:"),
  path: "/api/auth",
};
const credentials = z.object({
  email: z.string().trim().email().max(190).toLowerCase(),
  password: z
    .string()
    .min(8)
    .refine((p) => Buffer.byteLength(p) <= 72),
});
const registration = credentials.extend({
  name: z.string().trim().min(1).max(60),
});
const digest = (email: string, code: string) =>
  createHmac("sha256", refresh)
    .update(email + ":" + code)
    .digest("hex");
export const limit = (count: number) =>
  rateLimit({
    windowMs: 60000,
    limit: count,
    message: { error: "Too many requests. Try again in a minute." },
  });
auth.post("/register", limit(5), async (req, res) => {
  const { email, password, name } = registration.parse(req.body);
  if (await db.user.findUnique({ where: { email } }))
    return res
      .status(409)
      .json({ error: "This email is already registered. Sign in instead." });
  const code = String(randomInt(100000, 1000000));
  const data = {
    id: randomUUID(),
    email,
    password: await bcrypt.hash(password, 12),
    name,
    digest: digest(email, code),
    expires: new Date(Date.now() + 600000),
    attempts: 0,
  };
  await db.registration.upsert({
    where: { email },
    create: data,
    update: data,
  });
  await sendCode(email, code);
  res.json({ id: data.id });
});

type Identity = { id: string; name: string; email: string };
function tokens(res: Response, user: Identity, sid: string, nonce: string) {
  const claims = { sub: user.id, sid };
  res.cookie(
    "refresh",
    jwt.sign({ ...claims, nonce }, refresh, { expiresIn: "30d" }),
    { ...cookie, maxAge: ttl },
  );
  res.json({ user, token: jwt.sign(claims, access, { expiresIn: "15m" }) });
}
async function login(res: Response, user: Identity) {
  const s = await db.session.create({
    data: {
      userId: user.id,
      nonce: randomUUID(),
      expires: new Date(Date.now() + ttl),
    },
  });
  tokens(res, user, s.id, s.nonce);
}

auth.post("/verify", limit(12), async (req, res) => {
  const { id, code } = z
    .object({ id: z.string().uuid(), code: z.string().regex(/^\d{6}$/) })
    .parse(req.body);
  const attempt = await db.registration.updateMany({
    where: { id, expires: { gt: new Date() }, attempts: { lt: 5 } },
    data: { attempts: { increment: 1 } },
  });
  const pending =
    attempt.count && (await db.registration.findUnique({ where: { id } }));
  if (!pending || pending.digest !== digest(pending.email, code))
    return res
      .status(400)
      .json({
        error: "Invalid or expired code. Try again or request a new one.",
      });
  const { email, name, password } = pending;
  const user = await db.$transaction(async (tx) => {
    await tx.registration.delete({ where: { id } });
    return tx.user.create({ data: { email, name, password }, select: profile });
  });
  await login(res, user);
});
auth.post("/login", limit(10), async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.password)))
    return res.status(401).json({ error: "Incorrect email or password." });
  await login(res, { id: user.id, email, name: user.name });
});

function decode(token: string, secret: string) {
  try {
    const p = jwt.verify(token, secret, { algorithms: ["HS256"] });
    if (
      typeof p === "object" &&
      typeof p.sub === "string" &&
      typeof p.sid === "string" &&
      p.exp
    )
      return {
        userId: p.sub,
        id: p.sid as string,
        exp: p.exp,
        nonce: p.nonce as string,
      };
  } catch {}
}
export async function authenticate(token: string) {
  const p = decode(token, access);
  if (
    p &&
    (await db.session.findFirst({
      where: { id: p.id, userId: p.userId, expires: { gt: new Date() } },
    }))
  )
    return p;
}
auth.post("/refresh", limit(60), async (req, res) => {
  const p = decode(req.cookies.refresh, refresh);
  if (p?.nonce) {
    const nonce = randomUUID();
    const result = await db.session.updateMany({
      where: {
        id: p.id,
        userId: p.userId,
        nonce: p.nonce,
        expires: { gt: new Date() },
      },
      data: { nonce, expires: new Date(Date.now() + ttl) },
    });
    if (result.count)
      return tokens(
        res,
        await db.user.findUniqueOrThrow({
          where: { id: p.userId },
          select: profile,
        }),
        p.id,
        nonce,
      );
  }
  res.status(401).json({ error: "Please sign in again." });
});
auth.post("/logout", async (req, res) => {
  const p = decode(req.cookies.refresh, refresh);
  if (p) {
    await db.session.deleteMany({ where: { id: p.id, userId: p.userId } });
    req.app.locals.io.in("session:" + p.id).disconnectSockets(true);
  }
  res.clearCookie("refresh", cookie).sendStatus(204);
});
