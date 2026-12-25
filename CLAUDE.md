# CLAUDE.md

@AGENTS.md

## What this is

Telly (working name): board and party games for one room. The TV shows the board, everyone's phone is their controller. Join by QR code or a 4-digit PIN, nothing to install. One website serves both screens. Thirty-six games for adults, several of them Iranian. Each file in `server/games/` states its own player limits.

## Commands

- `pnpm build && pnpm start`: the real thing. Port 80 if it's free, otherwise 3000. Prints the TV and phone addresses and keeps the Mac awake.
- `pnpm dev`: development, port 3000
- `pnpm test`: rules and room tests
- `pnpm typecheck`, `pnpm lint`
- `node scripts/bots.ts <pin> <count> [host]`: fills a room with players that play any game by themselves
- `TELLY_DICE=1266124263 pnpm start`: fixes the first rolls. That sequence is a short two-player game with ladders, a snake and a win.

## Layout

| Path | What |
| --- | --- |
| `server/games/` | One file per game. Pure rules: no timers, sockets or names. Shape in `server/game.ts` |
| `server/room.ts` | Players, host, turns, time limits. Takes a clock and dice so tests can control both |
| `server/index.ts` | Runs Next.js, the `/ws` socket, `/photo` and `/qr.svg` on one port |
| `server/data/` | Questions, prompts, words and songs |
| `src/components/tv/Tv.tsx` | TV shell: lobby, board games, podium. `games/` has one file per board, `Party.tsx` has every party game |
| `src/components/three/` | Shared 3D pieces |
| `src/components/phone/` | Join screen, controller, and the drawing pad |

## Adding a game

Write `server/games/<name>.ts` to the `Game` interface and add it to `GAMES` in `server/room.ts`. The phone draws whatever `view()` returns (headline, buttons, cards, bingo card, dial, form, text box, drawing pad), so it usually needs no change. On the TV, a board game needs a scene and a rail in `BOARDS` in `Tv.tsx`; a party game needs a component in `CONTENT` in `Party.tsx`.

A game that never stops moving (Kart Race) also has `live`: the room runs `tick` twenty times a second, phones send `steer`, and TVs get a small `frame` message. Phones and the rail only update when `mark` changes, so keep fast-changing numbers out of it. For a game in short rounds, write a spec for `rounds()` in `server/games/rounds.ts` (it handles the countdown, points and who is out) and a scene in `src/components/tv/games/Action.tsx`. Guess the Show plays scenes from `server/data/clips.ts` in YouTube's own player: each video must allow embedding, start within 18 seconds (playback can stop after about 50) and not show its title in the picture.

## Things to know

- The server decides everything. Phones send a button id, sometimes some text, and the step they were looking at, so a late tap is ignored.
- The lobby on the TV lists every game. The host picks on their phone, or anyone clicks one on the TV.
- Each page remembers the build it loaded and reloads itself when the server comes back with a newer one.
- `tv()` must never return a secret (a role, a hand, the word). The whole room can see it. Secrets go in `view()`, which is per player.
- Every quiz is made by `quiz()` in `server/games/quiz.ts`. A new topic is a list in `server/data/quizzes.ts` and one `topic()` line, plus its id in `CONTENT` in `Party.tsx`.
- The Logo Quiz gets its pictures from cdn.simpleicons.org through `/logo/<id>`, so it needs internet. The id hides whose logo it is. Only use logos without the name written on them.
- Guess the Song plays Apple's 30-second previews from `server/data/songs.ts`, so it needs internet. `node scripts/songs.ts` rebuilds that list.
- Never stop the server with `pkill`. Stop it by its process number.
- `TIMING` in `snakes.ts` drives both the server's wait and the TV animation. Change it there only.
- Rooms and photos live in memory. A restart ends every game. Don't deploy this to serverless functions: all players in a room must reach the same process.
- At home the site is plain http, so phone features that need https don't work: camera streams, motion sensors, wake lock, clipboard. Photos use file inputs for that reason.
- When hosted, set `PUBLIC_URL` so the QR code points at the right address.

## Design

Follow `DESIGN.md` for every UI change. Look at 375x667 and 1920x1080 before calling UI work done.

Linear: Telly (P-MOB-34)
