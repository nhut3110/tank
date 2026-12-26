// Symmetric open-ground duels. This deliberately excludes terrain, loot and player skill.
import { fleet, command, stepBR, startBR } from './public/royale.mjs'
let seed = 91
const random = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const wins = fleet.map(() => 0),
  rounds = 200
for (let i = 0; i < 10; i++)
  for (let j = i + 1; j < 10; j++)
    for (let n = 0; n < rounds; n++) {
      const players = [i, j].map((kind, id) => ({ kind, id, c: 0, shield: 0 }))
      const s = {
        players,
        map: 0,
        time: 0,
        run: true,
        shots: [],
        fx: [],
        drops: [],
      }
      const r = {
        s,
        clients: new Map(players.map((p) => [p.id, { input: {} }])),
      }
      startBR(r)
      r.grid.clear()
      s.bushes = []
      s.delay = 0
      const d = 3 + random() * 8
      players.forEach((p) => {
        p.x = 21 + (p.id - 0.5) * d
        p.y = 13
        p.phase = Math.floor(random() * 50)
      })
      for (let t = 0; t < 480 && !s.end; t++) {
        s.drops = []
        for (const p of players) {
          const target = players[1 - p.id],
            k = r.clients.get(p.id).input
          if (!t || random() < 0.045)
            k.y = random() < 0.12 ? 0 : random() < 0.5 ? 1 : -1
          if (!target.veil || p.scan || d < 3) {
            k.a =
              Math.atan2(
                target.y -
                  p.y +
                  ((n % 3) *
                    0.35 *
                    (r.clients.get(target.id).input.y || 0) *
                    fleet[target.kind].speed *
                    d) /
                    11,
                target.x - p.x,
              ) +
              (random() - 0.5) * 0.17
            p.a = k.a
          }
          if (t === 15 + (p.kind === 4 ? 35 : 0))
            command(s, p, { cmd: 'skill' })
        }
        stepBR(r, 600000)
      }
      if (s.winner >= 0) wins[players[s.winner].kind]++
      else {
        wins[i] += 0.5
        wins[j] += 0.5
      }
    }
console.table(
  fleet.map((p, i) => [p.name, Math.round((100 * wins[i]) / (9 * rounds))]),
)
