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

## Docker

The [Docker workflow](https://github.com/anthonyanup-js/quick_chat/actions/workflows/docker.yml) builds a Linux amd64 image on application changes to main. It runs migrations against temporary MySQL 8.4 and checks that the production server serves the homepage before publishing the full Git commit SHA and `latest` tags to GitHub Container Registry.

Prepare a private `.env.production` file using the AWS and deployment settings above. Use a MySQL hostname reachable from the container. The image runs as the Node user and excludes local data, credentials and development dependencies. Provide credentials at runtime through the hosting environment or an IAM role.

If the package is private, sign in with `docker login ghcr.io` using a GitHub account with package read access. Run these commands on the Docker host.

```sh
docker pull ghcr.io/anthonyanup-js/quick_chat:latest
docker run --rm --env-file .env.production ghcr.io/anthonyanup-js/quick_chat:latest npm run db:deploy
docker run -d --name quick-chat --restart unless-stopped --env-file .env.production -p 127.0.0.1:3000:3000 ghcr.io/anthonyanup-js/quick_chat:latest
```

Keep `PORT=3000` inside the container for this mapping. Point the HTTPS reverse proxy on the host to port 3000 and enable WebSocket upgrades. For repeatable deployments, replace `latest` with a published commit SHA. To build from source instead, run `docker build -t quick-chat:local .` and use that tag in both run commands.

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
