# BotArena — a replayable duel arena for autonomous bots

[![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/WuYuanJie-211/botarena-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/WuYuanJie-211/botarena-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two autonomous bot strategies duel over 30 sealed-bid delivery orders. Watch
the duel order by order, replay any finished duel from its seed, run the
round-robin leaderboard of all six built-in bots, and compare two versions of
a bot on identical opponents and seeds. Everything is deterministic: the same
seed and the same two bots always produce exactly the same duel log, and the
seed plus a short duel-log hash are shown on the arena and replay screens.

## How to open

The app is static files under `game/` with no build step and no network
requests. Serve the folder with any static HTTP server and open it in desktop
Chrome (ES modules do not load from a double-clicked file):

```sh
cd game
python3 -m http.server 8000
# open http://127.0.0.1:8000/index.html
```

Any screen state is shareable by URL query, e.g.
`index.html?screen=replay&seed=2717&a=sprint&b=zufall-fix&step=11&playing=1`
opens the replay of seed 2717 stepped to the tied order #11 (both bots bid 4,
seat A priority decides). The duel-log hash for that seed is `#6bdd1de8`;
reopening it anywhere reproduces the identical 60 order verdicts.

Screens: **Arena** (pick bot A, bot B and a seed; play / pause / step forward
and back through both playings), **Replay** (reopen a duel from its seed and
step every order with the why for each), **Leaderboard** (round-robin of all
6 bots, 15 duels, each pair in both seat orders), **Version compare + Dev**
(Taktik v1 vs v2 against the same 3 opponents on the same 8 seeds, the orders
where outcomes changed, the bot interface, and JSON export/import of a full
duel log).

## Rules

- A duel is exactly 30 delivery orders. Each order needs 1–5 capacity units
  and has a price ceiling of 8–28 points.
- Each bot starts each playing with 24 capacity units. Cost is 3 points per
  capacity unit.
- On every order both bots see the order size, the ceiling and their own
  remaining capacity, and each submits one hidden integer bid, or passes.
- A bid is valid only if it is above cost, not above the ceiling, and the bot
  has enough capacity left. The **lowest valid bid wins**; on equal bids
  **seat A** has fixed priority. An order with no valid bid goes to nobody.
- The winner spends the capacity units and earns `bid − cost` points.
- The same 30 orders are played twice with the seats swapped (fresh 24
  capacity each playing). The higher combined total wins the duel; equal
  totals are a draw.

## Built-in bots

Six deterministic reference bots with distinct strategies: **Sprint**
(volume-low, cost+1), **Marge** (margin bidder, only fat orders), **Taktik v2**
(adaptive, capacity-aware, reserves units for late fat orders), **Zufall-fix**
(seeded pseudo-random), **Kleinkram** (cheap-order specialist, size 1–2 only)
and **Endspurt** (late-game sniper). Taktik v1 (fixed cost+4) ships alongside
for the version-comparison screen.

## Bot interface

A bot is a JavaScript function that receives the visible state and returns an
integer bid or `null` to pass:

```js
decide(state) -> integer bid | null
// state: { orderIndex, orderNumber, ordersLeft, size, ceiling, cost,
//          capacityLeft, startCapacity, seat, score, opponentScore, rng }

const myBot = {
  id: "my-bot", name: "MyBot",
  strategy: "bid cost + 2 when the margin fits",
  decide(state) {
    if (state.capacityLeft < state.size) return null; // pass
    const bid = state.cost + 2;
    return bid <= state.ceiling ? bid : null;
  },
};
```

Use `state.rng` (a seeded function returning `[0, 1)`) for any randomness —
never `Math.random` — so duels replay identically from their seed.

## How to add a bot

1. Write your bot object (`id`, `name`, `strategy`, `decide`) in
   `game/src/reference-bots.js`, or build one with `makeCustomBot` from
   `game/src/bot-interface.js`.
2. Add it to the `REFERENCE_BOTS` list. It immediately appears in the arena
   and replay pickers and joins the round-robin leaderboard.
3. To compare two versions of your bot, pass both versions plus three
   opponents to `compareBotVersions` in `game/src/version-compare.js`.

## Duel-log export / import

On the Version compare + Dev screen you can download or copy the full duel
log as JSON, and import a log back by pasting JSON or picking a file. Import
validates the log (30 orders, 2 playings) and recomputes its hash before it
replays. The format is implemented in `game/src/duel-log-export-import.js`.

## Source layout

- `game/src/duel-engine.js` — seeded orders, bid judging, adjudication, duel
  log + hash
- `game/src/reference-bots.js` — the six built-in bots plus Taktik v1
- `game/src/bot-interface.js` — the developer contract for a bot
- `game/src/replay-log.js` — replay from seed, why-per-order explanations
- `game/src/league-table.js` — round-robin leaderboard (15 duels, seeds
  7101–7115)
- `game/src/version-compare.js` — version X vs Y on the same opponents/seeds
- `game/src/duel-log-export-import.js` — JSON export/import of a duel log
- `game/src/arena-ui.js` — the four screens, driven by the real engine
- `main.ts` — Node 22 entry that copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via `vendor/makefun-game.ts` (make.fun's library,
  unchanged)

## License

MIT — see [LICENSE](LICENSE).
