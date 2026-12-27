import "dotenv/config";
import express, { type ErrorRequestHandler } from "express";
import { createServer } from "node:http";
import cookieParser from "cookie-parser";
import next from "next";
import { Server } from "socket.io";
import { ZodError } from "zod";
import { MulterError } from "multer";
import { auth, db } from "./auth";
import { chat } from "./chat";
import { required, local } from "./services";

async function start() {
  const dev = process.env.NODE_ENV !== "production";
  const origin = new URL(required("APP_URL")).origin;
  if (!dev && !origin.startsWith("https://"))
    throw Error("Production requires HTTPS APP_URL");
  const port = Number(process.env.PORT || 3000);
  const ui = next({ dev, port, hostname: "localhost" });
  await db.$connect();
  await ui.prepare();
  const app = express();
  const http = createServer(app);
  const io = new Server(http, {
    allowRequest: (req, done) => done(null, req.headers.origin === origin),
  });
  app.locals.io = io;
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (req.method !== "GET" && req.headers.origin !== origin)
        return res.sendStatus(403);
      next();
    },
    express.json({ limit: "32kb" }),
    cookieParser(),
  );
  app.use("/api/auth", auth);
  app.use("/api", chat(io));
  const errors: ErrorRequestHandler = (err, req, res, next) => {
    if (err instanceof ZodError || err.status === 400)
      return res.status(400).json({
        error:
          "Check your input. Passwords must be at least 8 characters and at most 72 bytes.",
      });
    if (err instanceof MulterError)
      return res.status(400).json({ error: "Choose one file up to 16 MB." });
    console.error(err.name, err.code);
    res
      .status(500)
      .json({ error: "Could not complete the request. Try again." });
  };
  app.use(errors);
  const handle = ui.getRequestHandler();
  app.use((req, res) => handle(req, res));
  const upgrade = ui.getUpgradeHandler();
  http.on("upgrade", (req, socket, head) => {
    if (!req.url?.startsWith("/socket.io/")) void upgrade(req, socket, head);
  });
  http.listen(port, local ? "127.0.0.1" : "0.0.0.0", () =>
    console.log("Quick Chat ready at " + origin),
  );
}
start().catch((error) => {
  console.error(error);
  process.exit(1);
});
