# Tank Front

Node 22.13+ and npm. Run `npm ci` and `npm start`. Open http://localhost:4174 or use the computer's Wi-Fi IP on both devices. Invite starts a fresh room. Rooms expire when the last player disconnects. The host controls pause, map and restart. Movement or firing starts a match.

WASD moves, arrows aim in eight directions, Space fires. Mouse aims freely. On a landscape phone use the left stick to drive and drag the right stick to aim and shoot. Protect the star for five waves. Yellow drops accelerate fire and green drops repair armor.

## Cloudflare
Run `npx wrangler dev` for local emulation. Run `npx wrangler deploy` when ready to publish assets, Worker and SQLite-backed Durable Object together. No database secrets required. One active room runs one simulation in memory. Active sockets with a timer incur duration usage even when paused. Close idle tabs. No persistent progress. Monitor free quotas before public distribution. Room links are bearer invites. Add rate limits before an unrestricted public launch.

## Optional Vercel
Serve public/ as static output without a build step. Set origin in public/game.js to the HTTPS Cloudflare Worker URL before publishing Vercel for co-op. Solo runs independently. Supabase is unused.

## Smoke test
With Google Chrome and the local server running, run `npm test`. For Wrangler use `URL=http://127.0.0.1:8787 npm test`.
