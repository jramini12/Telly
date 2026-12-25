# CLAUDE.md

@AGENTS.md

## What this is

Telly (working name): board and party games for one room. The TV shows the board, everyone's phone is their controller. Join by QR code or a 4-digit PIN, nothing to install. One website serves both screens. First game: Snakes and Ladders, 2 to 10 players.

## Commands

- `pnpm build && pnpm start`: the real thing. Port 80 if it's free, otherwise 3000. Prints the TV and phone addresses and keeps the Mac awake.
- `pnpm dev`: development, port 3000
- `pnpm test`: rules and room tests
- `pnpm typecheck`, `pnpm lint`
- `node scripts/bots.ts <pin> <count> [host]`: fills a room with players that roll by themselves
- `TELLY_DICE=1266124263 pnpm start`: fixes the first rolls. That sequence is a short two-player game with ladders, a snake and a win.

## Layout

| Path | What |
| --- | --- |
| `server/games/` | One file per game. Pure rules: no timers, sockets or names. Shape in `server/game.ts` |
| `server/room.ts` | Players, host, turns, time limits. Takes a clock and dice so tests can control both |
| `server/index.ts` | Runs Next.js, the `/ws` socket, `/photo` and `/qr.svg` on one port |
| `src/components/tv/` | TV screen. `src/components/three/` is the 3D |
| `src/components/phone/` | Join screen and controller |

## Adding a game

Write `server/games/<name>.ts` to the `Game` interface and add it to `GAMES` in `server/room.ts`. The phone draws whatever `view()` returns (headline, detail, buttons), so it usually needs no change. The TV needs a scene: `Tv.tsx` and `Scene.tsx` currently assume Snakes and Ladders.

## Things to know

- The server decides every roll. Phones only send a button id.
- `TIMING` in `snakes.ts` drives both the server's wait and the TV animation. Change it there only.
- Rooms and photos live in memory. A restart ends every game. Don't deploy this to serverless functions: all players in a room must reach the same process.
- At home the site is plain http, so phone features that need https don't work: camera streams, motion sensors, wake lock, clipboard. Photos use file inputs for that reason.
- When hosted, set `PUBLIC_URL` so the QR code points at the right address.

## Design

Follow `DESIGN.md` for every UI change. Look at 375x667 and 1920x1080 before calling UI work done.

Linear: Telly (P-MOB-34)
