# Tank Front

[Play online](https://tank.mndp.cloud) · [Vercel mirror](https://tank-brown-seven.vercel.app)

Vietnamese arcade tank defense for desktop and mobile. Choose **Chơi đơn** to play offline or **Tạo phòng** to host. Share the six-character room code, link or QR with up to three teammates or nine Battle Royale opponents. Open once online to cache the assets for offline reloads over HTTPS or localhost.

Drive with WASD, aim with arrows or a mouse. On touchscreens, rotate to landscape and use the left and right sticks. Fire is automatic in combat. Use V or the antenna in co-op to call for support. Esc opens the pause menu. The host controls multiplayer pause, start and rematch. The next connected player handles host controls during a disconnect.

## Practice and controls

The turret follows the mouse while driving. Arrow keys aim in eight directions. Hold Shift and tap or hold Left or Right to fine-tune the angle. On mobile, aim with the right stick or tap and drag on the field. Releasing the stick preserves the heading. Settings include **Độ nhạy ngắm** (50–160%) and **Đường ngắm**. The barrel responds locally, while hits and damage stay server-authoritative online.

Creating or joining a room puts you straight on the practice field. The room code copies the link and the corner QR opens a larger version. Tap the player count to see target scores. Hold Space, an arrow key, the mouse button or the right stick to shoot. Battle Royale kits have a four-second practice cooldown. No score, control input or cooldown carries into a match.

Settings persist locally. Camera zoom ranges from 75% to 160% and joystick size from 70% to 145%, capped for small screens. Rotating to portrait pauses solo games and releases controls in online rooms. Audio starts after an interaction. Music and effects have separate volume sliders.

## Returning without an account

Reloading the same tab, navigating away and back, or briefly losing network automatically tries to reclaim your seat. After closing a tab normally you can also use **Vào lại** on the home screen in the same browser profile and origin. The server reserves the seat for 60 seconds. **Rời phòng** releases it immediately. A private per-seat ticket travels over the socket separately from the shareable room code. The active ticket lives in session storage. A short-lived return shortcut in local storage is removed on return, explicit leave or when the home screen finds it expired.

The match continues while someone is connected. Disconnected tanks stop driving and firing, remain vulnerable, and do not count toward the minimum to start. Rejoining restores the current server state, including damage and eliminations. The server sleeps if everyone disconnects. A server restart, deployment or clearing browser storage can prevent recovery.

## Development

Use Node 24+ and run `npm ci`, then `npm start`. Visit http://localhost:4174. The local server restarts on changes to its imported modules, closing any local rooms. Reload the browser after editing the client. For LAN play open the computer's Wi-Fi IP on both devices before creating the room. Service workers require HTTPS or localhost.

Run `npm test` to check the simulation and cleanup deadlines. Run `npm run smoke` with Chrome installed and the server running. It checks practice with one player, two-player Battle Royale, offline play and co-op. To test Cloudflare locally use `npx wrangler dev` and `URL=http://127.0.0.1:8787 npm run smoke`. Optional DECODE points at an installed jsqr package to decode the invitation independently.

## Release

Vercel publishes public/ from main. Deploy the game authority separately with `npx wrangler deploy` from the repository root. The same static assets are served on the Worker URL. Update VERSION in public/sw.js on each asset change. When moving domains, review the endpoint selection in public/game.js.

## Data lifecycle

The browser persists preferences, nickname and the recovery data above locally and caches static assets only. Room codes act as bearer invitations. Game state is in volatile memory in one Durable Object per room. No Supabase writes. The last explicit departure or expiring seat clears the room. The simulation sleeps in an idle practice room and stops at the result screen. A timer clears remaining clients and match data after ten minutes unless the host starts a fresh match. Lobbies and pauses have a ten-minute idle limit. Deploying or restarting the Worker may interrupt a room. Keep an eye on Cloudflare duration and request quotas.

## Art

Original arcade illustrations and sprite atlases generated for Tank Front. Sound generated the instrumental menu theme, six biome loops and effects, edited and encoded to MP3 for offline use. Be Vietnam Pro, Barlow Condensed, Lucide and qrcode-generator are bundled locally. See public/licenses.txt.

## Battle Royale

Tạo phòng → Battle Royale. Two to ten players, last survivor wins. Players start with Báo đêm and can optionally switch chassis in the lobby. Duplicate choices are allowed. Q or the skill button activates the class ability. Red gifts have randomized effects, purple cards offer a timed tradeoff (1–3), and cyan air drops restore armor and give a short shield. Bushes hide tanks beyond three tiles unless marked or detected by radar. Shots can reveal an approximate firing direction.

A seed deals 15 districts from 12 plans with nine kinds of buildings. Solid buildings and boulders block shots, breakable sandbags allow shortcuts and vehicles can shoot across liquid. Each plan can rotate and change orientation independently. A connectivity pass opens trapped ground and dead ends. Landings favor escape routes and cover. The last circle converges on open terrain.

The server checks selection, movement, hits, pickups, cooldowns and shrinking-zone damage. Five 45-second phases each allow 15 seconds before contracting for 30 seconds. After the last phase all remaining tanks take damage. Simultaneous elimination is a draw. New players can join only in the lobby. Run `node royale.cjs` with the same URL option as the smoke test.
