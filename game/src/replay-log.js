// replay-log.js — reopen a finished duel from its seed and step through it
// order by order, with a plain-language why for every order.

import { runDuel } from './duel-engine.js';
import { botById } from './reference-bots.js';

export function replayDuelFromSeed(seed, botAId, botBId) {
  return runDuel(botById(botAId), botById(botBId), seed);
}

export function explainOrder(row, seatAName, seatBName) {
  const bidText = (bid, valid, reason) =>
    bid === null ? 'pass' : 'bid ' + bid + (valid ? ' (valid)' : ' (invalid: ' + reason + ')');
  const head =
    'Order #' + row.n + ': size ' + row.size + ', ceiling ' + row.ceiling +
    ', cost ' + row.cost + '. ' + seatAName + ' (seat A) ' + bidText(row.bidA, row.validA, row.reasonA) +
    '; ' + seatBName + ' (seat B) ' + bidText(row.bidB, row.validB, row.reasonB) + '.';
  if (row.winnerSeat === null) {
    return head + ' Nobody wins: ' + row.verdict + '. Capacity and scores unchanged.';
  }
  const winnerName = row.winnerSeat === 'A' ? seatAName : seatBName;
  const winningBid = row.winnerSeat === 'A' ? row.bidA : row.bidB;
  return head + ' ' + winnerName + ' wins (' + row.verdict + '), spends ' + row.size +
    ' capacity, earns ' + winningBid + ' - ' + row.cost + ' = +' + row.points + ' points.';
}

export function replayStepState(log, playingNumber, step) {
  const playing = log.playings[playingNumber - 1];
  const clamped = Math.max(0, Math.min(30, step));
  const row = clamped === 0 ? null : playing.rows[clamped - 1];
  return {
    playing,
    step: clamped,
    row,
    why: row ? explainOrder(row, playing.seatAName, playing.seatBName) : 'Before order #1: both bots hold 24 capacity, score 0.',
    capacityA: row ? row.capacityA : 24,
    capacityB: row ? row.capacityB : 24,
    scoreA: row ? row.scoreA : 0,
    scoreB: row ? row.scoreB : 0,
  };
}

export function countVerdictKinds(log) {
  const kinds = { lowest: 0, tieSeatA: 0, onlyValid: 0, nobody: 0, pass: 0, invalid: 0 };
  for (const playing of log.playings) {
    for (const row of playing.rows) {
      if (row.verdict.startsWith('lowest')) kinds.lowest++;
      else if (row.verdict.startsWith('equal')) kinds.tieSeatA++;
      else if (row.verdict.startsWith('only')) kinds.onlyValid++;
      else kinds.nobody++;
      if (row.bidA === null) kinds.pass++;
      if (row.bidB === null) kinds.pass++;
      if (row.bidA !== null && !row.validA) kinds.invalid++;
      if (row.bidB !== null && !row.validB) kinds.invalid++;
    }
  }
  return kinds;
}
