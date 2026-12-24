// version-compare.js — bot version X vs version Y against the same three
// opponents on the same eight seeds. Reports totals, the delta, and every
// order whose outcome changed between the two versions.

import { runDuel } from './duel-engine.js';

export const COMPARE_SEEDS = [8801, 8802, 8803, 8804, 8805, 8806, 8807, 8808];

function outcomeForVersion(log, versionBotId) {
  // Per playing, per order: did the version bot win, and how many points?
  const cells = [];
  for (const playing of log.playings) {
    const versionSeat = playing.seatABotId === versionBotId ? 'A' : 'B';
    for (const row of playing.rows) {
      cells.push({
        playing: playing.playing, n: row.n,
        won: row.winnerSeat === versionSeat,
        points: row.winnerSeat === versionSeat ? row.points : 0,
        bid: versionSeat === 'A' ? row.bidA : row.bidB,
      });
    }
  }
  return cells;
}

export function compareBotVersions(versionX, versionY, opponents, seeds = COMPARE_SEEDS) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  let winsX = 0;
  let winsY = 0;
  let drawsX = 0;
  let drawsY = 0;
  for (const opponent of opponents) {
    let oppTotalX = 0;
    let oppTotalY = 0;
    let oppChanged = 0;
    for (const seed of seeds) {
      const logX = runDuel(versionX, opponent, seed);
      const logY = runDuel(versionY, opponent, seed);
      oppTotalX += logX.totalA;
      oppTotalY += logY.totalA;
      if (logX.winnerBotId === versionX.id) winsX++; else if (logX.winnerBotId === null) drawsX++;
      if (logY.winnerBotId === versionY.id) winsY++; else if (logY.winnerBotId === null) drawsY++;
      const cellsX = outcomeForVersion(logX, versionX.id);
      const cellsY = outcomeForVersion(logY, versionY.id);
      for (let k = 0; k < cellsX.length; k++) {
        if (cellsX[k].won !== cellsY[k].won || cellsX[k].points !== cellsY[k].points) {
          oppChanged++;
          changedOrders.push({
            opponentName: opponent.name, seed,
            playing: cellsX[k].playing, n: cellsX[k].n,
            xWon: cellsX[k].won, xPoints: cellsX[k].points, xBid: cellsX[k].bid,
            yWon: cellsY[k].won, yPoints: cellsY[k].points, yBid: cellsY[k].bid,
          });
        }
      }
    }
    totalX += oppTotalX;
    totalY += oppTotalY;
    perOpponent.push({
      opponentId: opponent.id, opponentName: opponent.name,
      totalX: oppTotalX, totalY: oppTotalY, delta: oppTotalY - oppTotalX,
      changed: oppChanged, duels: seeds.length,
    });
  }
  return {
    versionXName: versionX.name, versionYName: versionY.name,
    versionXStrategy: versionX.strategy, versionYStrategy: versionY.strategy,
    opponents: perOpponent, seeds,
    totalX, totalY, delta: totalY - totalX,
    winsX, winsY, drawsX, drawsY,
    duelsPerVersion: opponents.length * seeds.length,
    changedOrders,
  };
}
