# BotArena — a replayable duel arena for autonomous bots

![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)
![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/cintasafiradewiana-ai/makefun-botarena/rank.svg)
![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/cintasafiradewiana-ai/makefun-botarena/reward.svg)

BotArena is a complete browser app in which autonomous bot strategies compete in
replayable sealed-bid duels, built for the make.fun bounty
[Build BotArena: a replayable duel arena for autonomous bots](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).
It is made of static files, runs in desktop Chrome with no network request, and
ships with its source in this repository.

## How to open the app

Serve the `game/` folder with any static HTTP server and open it in desktop Chrome:

```sh
cd game
python3 -m http.server 8000
# open http://localhost:8000/
```

No build step, no dependencies, no network requests, no tracking.

## The duel

- Exactly 30 delivery orders; each needs 1–5 capacity units, price ceiling 8–28 points.
- Each bot starts each playing with 24 capacity units.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, and submit one hidden integer bid or pass.
- A bid is valid only above the bot's cost (3 points per capacity unit), not above
  the ceiling, and with enough capacity left. No valid bid: the order goes to nobody.
- Lowest valid bid wins; equal bids go to fixed seat priority (seat A).
- The winner spends the capacity and earns its bid minus its cost.
- The same order sequence is played twice with the seats swapped. Higher total
  score wins the duel; equal totals are a draw.
- Same seed + same bots = exactly the same duel log. The seed and a short hash of
  the log are shown on the arena and replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward and back order by order with bids, winner, capacity and running score.
2. **Replay** — reopen any finished duel from its seed and step through every
   order, with why each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders), wins/draws/losses, league points (3 per win, 1 per draw), average score.
4. **Version comparison** — run bot version X and Y against the same three
   opponents on the same seeds; see the difference and every order that changed.
5. **Developer page** — the bot interface, plus JSON export and import of a
   full duel log (import verifies the log hash).

## Bot interface

A bot is a JavaScript object with a `bid(view)` function. It receives the visible
state and returns one integer bid, or `null` to pass:

```js
export const myBot = {
  id: 'my-bot',
  name: 'My Bot',
  bid(view) {
    // view.order   { index, size, ceiling }
    // view.cost    3 * size
    // view.capacityLeft, view.score, view.ordersLeft
    // view.history  steps so far this playing
    // view.rng      seeded rng() in [0,1), deterministic
    if (view.order.size > view.capacityLeft) return null;
    return Math.min(view.order.ceiling, view.cost + 2);
  },
};
```

## How to add a bot

1. Add your bot object to `game/bots.js`.
2. Add it to the `BUILTIN_BOTS` list in the same file.
3. Reload the app — it appears in the arena, replay, leaderboard and
   version-comparison screens. Keep it deterministic (use `view.rng`, never
   `Math.random`) so replays stay exact.

Built-in bots: **Sprint** (bids low to win volume), **Marge** (bids for margin),
**Taktik v1 / v2** (adapt to remaining capacity and orders left), **Zufall-fix**
(seeded pseudo-random) and **Wall** (only small orders with fat ceilings).

## Repository layout

- `game/` — the app: `index.html`, `style.css`, `app.js` (UI), `engine.js`
  (deterministic duel engine, leaderboard, version comparison), `bots.js`.
- `main.ts` — Node 22 entry program; copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` there. Standard library only, deterministic.
- `screenshots/` — arena, replay, leaderboard and version-comparison captures.
- `tests/engine.test.mjs` — engine tests: `node --test tests/engine.test.mjs`.

## License

MIT — see [LICENSE](LICENSE).
