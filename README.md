# Tank Front

[Play online](https://tank.mndp.cloud) · [Vercel mirror](https://tank-brown-seven.vercel.app)

Vietnamese arcade tank defense for desktop and mobile. Choose **Chơi đơn** to play offline or **Tạo phòng** to host. Share the six-character room code, link or QR with up to three teammates or nine Battle Royale opponents. Open once online to cache the assets for offline reloads over HTTPS or localhost.

Drive with WASD, aim with arrows or a mouse. On touchscreens use the left and right sticks. Fire is automatic. Esc opens the pause menu. The host controls multiplayer pause, start and rematch. The next connected player inherits host controls.

## Development

Use Node 24+ and run `npm ci`, then `npm start`. Visit http://localhost:4174. For LAN play open the computer's Wi-Fi IP on both devices before creating the room. Service workers require HTTPS or localhost.

Run `npm test` to check the simulation and cleanup deadlines. Run `npm run smoke` with Chrome installed and the server running. To test Cloudflare locally use `npx wrangler dev` and `URL=http://127.0.0.1:8787 npm run smoke`. Optional DECODE points at an installed jsqr package to decode the invitation independently.

## Release

Vercel publishes public/ from main. Deploy the game authority separately with `npx wrangler deploy` from the repository root. The same static assets are served on the Worker URL. Update VERSION in public/sw.js on each asset change. When moving domains, review the endpoint selection in public/game.js.

## Data lifecycle

The browser persists preferences and nickname locally and caches static assets only. Room codes act as bearer invitations. Game state is in volatile memory in one Durable Object per room. No Supabase writes. Disconnecting everyone clears the room immediately. The simulation stops at the result screen. A timer clears remaining clients and match data after ten minutes unless the host starts a fresh match. Lobbies and pauses have a ten-minute idle limit. Deploying or restarting the Worker may interrupt a room. Keep an eye on Cloudflare duration and request quotas.

## Art

Original arcade illustrations and sprite atlases generated for Tank Front. Be Vietnam Pro, Barlow Condensed, Lucide and qrcode-generator are bundled locally. See public/licenses.txt.

## Battle Royale

Tạo phòng → Battle Royale. Two to ten players, last survivor wins. Players start with Báo đêm and can optionally switch chassis in the lobby. Duplicate choices are allowed. Q or the skill button activates the class ability. Red gifts have randomized effects, purple cards offer a timed tradeoff (1–3), and cyan air drops restore armor and give a short shield. Bushes hide tanks beyond three tiles unless marked or detected by radar. Shots can reveal an approximate firing direction.

The server checks selection, movement, hits, pickups, cooldowns and shrinking-zone damage. Four 30-second phases each allow 10 seconds before contracting for 20 seconds. After the last phase all remaining tanks take damage. Simultaneous elimination is a draw. New players can join only in the lobby. Run `node royale.cjs` with the same URL option as the smoke test.
