# Quick Chat

One-to-one messaging with Next.js, React, Tailwind CSS and Zustand. One TypeScript process serves the UI, Express API and Socket.IO WebSocket connections. Prisma stores accounts, sessions and message history in MySQL. The server saves each message before broadcasting it.

## Local setup

Use Node.js 24, npm and MySQL 8. Create a dedicated database and a user with migration permissions on that database.

1. Run `npm ci` and copy `.env.example` to `.env`.
2. Set `DATABASE_URL` to your MySQL URL. URL-encode any special characters in the password.
3. Run `node -p "require('node:crypto').randomBytes(32).toString('hex')"` twice. Use separate values for `ACCESS_SECRET` and `REFRESH_SECRET`.
4. Run `npm run db:deploy`, then `npm run dev`. Open [localhost:3000](http://localhost:3000). If changing ports, set both `PORT` and the exact browser origin in `APP_URL`.
5. Create an account. With `LOCAL_SERVICES=true` the server prints verification codes to its terminal and saves uploads under `.local/media`. This mode binds to loopback and is disabled in production. Create another user in a second browser profile. Search by their full email address to start chatting.

## AWS and deployment

- Set `LOCAL_SERVICES=false`, `AWS_REGION`, `SES_FROM` and `S3_BUCKET`. Use a verified SES sender and private S3 bucket in that region. Use verified recipients while in the SES sandbox.
- Supply AWS credentials through the SDK credential chain, preferably a runtime IAM role. Grant `ses:SendEmail` for the sender and `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` for the bucket’s objects. Keep public access blocked. The API checks conversation membership before streaming media.
- Use a separate production database and secrets. Set `APP_URL` to the public HTTPS origin. Forward HTTP and WebSocket upgrades for `/socket.io/` to the Node process.
- Run `npm ci`, `npm run build`, `npm run db:deploy` and `npm start`. Use a long-running Node host. Presence, socket rooms and rate limits currently run in one process.

## Behavior

Verification codes expire after ten minutes and allow five attempts. The access JWT stays in Zustand memory for up to 15 minutes. Refresh JWTs rotate on use and expire after 30 days. The HTTP-only refresh cookie is restricted to the auth path and uses Secure over HTTPS.

Each message supports up to 4,000 characters and one file up to 16 MiB. Supported formats include JPEG, PNG, WebP, GIF, MP4, WebM, MP3, Ogg and WAV. Messages and attachments are accessible to the server. There is no end-to-end encryption.

## Checks

Run `npm run check` for TypeScript or `npm run build` for the production build.

The Playwright test uses installed Google Chrome and two isolated browser contexts. It creates accounts and media. Use a disposable development database with `LOCAL_SERVICES=true`. Start the server from the repository root with stdout redirected to the ignored test log.

```sh
node -e "require('node:fs').mkdirSync('.local',{recursive:true})"
node --import tsx server/index.ts > .local/server.log
```

Run `npx playwright test` from another terminal. The test reads verification codes from that log. Keep it private.
