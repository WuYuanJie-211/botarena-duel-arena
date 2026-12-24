// league-table.js — round-robin leaderboard: every pair of the six built-in
// bots duels once (15 duels), and each duel already plays the same 30 orders
// twice with seats swapped, so every pair meets in both seat orders.
// League points: 3 per duel win, 1 per draw, 0 per loss. Deterministic seed
// set: LEAGUE_SEEDS, one stated seed per pair, in pair order.

import { runDuel } from './duel-engine.js';

export const LEAGUE_SEEDS = [7101, 7102, 7103, 7104, 7105, 7106, 7107, 7108, 7109, 7110, 7111, 7112, 7113, 7114, 7115];

export function runRoundRobinLeague(bots, seeds = LEAGUE_SEEDS) {
  const table = new Map(bots.map((bot) => [bot.id, {
    botId: bot.id, name: bot.name, strategy: bot.strategy,
    played: 0, wins: 0, draws: 0, losses: 0, points: 0,
    scoreFor: 0, scoreAgainst: 0,
  }]));
  const duels = [];
  let pairIndex = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      const seed = seeds[pairIndex++];
      const log = runDuel(bots[i], bots[j], seed);
      const a = table.get(bots[i].id);
      const b = table.get(bots[j].id);
      a.played++; b.played++;
      a.scoreFor += log.totalA; a.scoreAgainst += log.totalB;
      b.scoreFor += log.totalB; b.scoreAgainst += log.totalA;
      if (log.winnerBotId === bots[i].id) { a.wins++; b.losses++; a.points += 3; }
      else if (log.winnerBotId === bots[j].id) { b.wins++; a.losses++; b.points += 3; }
      else { a.draws++; b.draws++; a.points += 1; b.points += 1; }
      duels.push({
        seed, botAId: bots[i].id, botBId: bots[j].id,
        botAName: bots[i].name, botBName: bots[j].name,
        totalA: log.totalA, totalB: log.totalB,
        winnerBotId: log.winnerBotId, hash: log.hash,
      });
    }
  }
  const standings = [...table.values()]
    .map((row) => ({ ...row, avgScore: row.played ? row.scoreFor / row.played : 0 }))
    .sort((x, y) => y.points - x.points || y.scoreFor - x.scoreFor || x.name.localeCompare(y.name));
  return { standings, duels, seeds };
}
