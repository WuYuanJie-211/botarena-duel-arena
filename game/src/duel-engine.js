// duel-engine.js — BotArena sealed-bid duel engine.
// Rules (exact): 30 delivery orders, size 1-5 capacity units, price ceiling
// 8-28 points. Each bot starts each playing with 24 capacity units. Cost is
// 3 points per unit. A bid is valid only if it is an integer above cost, not
// above the ceiling, and the bot has enough capacity left. The LOWEST valid
// bid wins; equal bids go to seat A (fixed seat priority). The winner spends
// the capacity and earns bid - cost points. No valid bid: nobody wins.
// The same 30 orders are played twice with seats swapped, fresh 24 capacity
// each playing. Higher combined total wins the duel; equal totals draw.
// Determinism: seeded RNG only, never Math.random.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = 'A';

export function hashSeedString(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function makeSeededRng(seedText) {
  let state = hashSeedString(seedText) || 2654435769;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rng = makeSeededRng('orders:' + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      n: i + 1,
      size: 1 + Math.floor(rng() * 5),
      ceiling: 8 + Math.floor(rng() * 21),
    });
  }
  return orders;
}

export function orderCost(order) {
  return order.size * COST_PER_UNIT;
}

export function judgeBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer bid' };
  if (capacityLeft < order.size) return { valid: false, reason: 'not enough capacity' };
  if (bid <= orderCost(order)) return { valid: false, reason: 'bid not above cost ' + orderCost(order) };
  if (bid > order.ceiling) return { valid: false, reason: 'bid above ceiling ' + order.ceiling };
  return { valid: true, reason: 'valid' };
}

export function adjudicateOrder(order, bidA, bidB, capacityA, capacityB) {
  const a = judgeBid(bidA, order, capacityA);
  const b = judgeBid(bidB, order, capacityB);
  let winnerSeat = null;
  let verdict = 'no valid bid — order goes to nobody';
  if (a.valid && b.valid) {
    if (bidA < bidB) { winnerSeat = 'A'; verdict = 'lowest valid bid wins'; }
    else if (bidB < bidA) { winnerSeat = 'B'; verdict = 'lowest valid bid wins'; }
    else { winnerSeat = TIE_PRIORITY_SEAT; verdict = 'equal bids — seat A priority'; }
  } else if (a.valid) { winnerSeat = 'A'; verdict = 'only valid bid'; }
  else if (b.valid) { winnerSeat = 'B'; verdict = 'only valid bid'; }
  const winningBid = winnerSeat === 'A' ? bidA : winnerSeat === 'B' ? bidB : null;
  return {
    validA: a.valid, validB: b.valid, reasonA: a.reason, reasonB: b.reason,
    winnerSeat, verdict,
    points: winningBid === null ? 0 : winningBid - orderCost(order),
  };
}

function visibleStateFor(order, index, capacityLeft, seat, rng, score, opponentScore) {
  return {
    orderIndex: index,
    orderNumber: order.n,
    ordersLeft: ORDERS_PER_DUEL - index,
    size: order.size,
    ceiling: order.ceiling,
    cost: orderCost(order),
    capacityLeft,
    startCapacity: START_CAPACITY,
    seat,
    score,
    opponentScore,
    rng,
  };
}

export function playOnePlaying(orders, botSeatA, botSeatB, seed, playingNumber) {
  const rngA = makeSeededRng(seed + ':p' + playingNumber + ':' + botSeatA.id + ':A');
  const rngB = makeSeededRng(seed + ':p' + playingNumber + ':' + botSeatB.id + ':B');
  let capacityA = START_CAPACITY;
  let capacityB = START_CAPACITY;
  let scoreA = 0;
  let scoreB = 0;
  let wonA = 0;
  let wonB = 0;
  const rows = [];
  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    const bidA = botSeatA.decide(visibleStateFor(order, i, capacityA, 'A', rngA, scoreA, scoreB));
    const bidB = botSeatB.decide(visibleStateFor(order, i, capacityB, 'B', rngB, scoreB, scoreA));
    const judged = adjudicateOrder(order, bidA, bidB, capacityA, capacityB);
    if (judged.winnerSeat === 'A') { capacityA -= order.size; scoreA += judged.points; wonA++; }
    if (judged.winnerSeat === 'B') { capacityB -= order.size; scoreB += judged.points; wonB++; }
    rows.push({
      n: order.n, size: order.size, ceiling: order.ceiling, cost: orderCost(order),
      bidA: bidA === undefined ? null : bidA, bidB: bidB === undefined ? null : bidB,
      validA: judged.validA, validB: judged.validB,
      reasonA: judged.reasonA, reasonB: judged.reasonB,
      winnerSeat: judged.winnerSeat, verdict: judged.verdict, points: judged.points,
      capacityA, capacityB, scoreA, scoreB,
    });
  }
  return {
    playing: playingNumber,
    seatABotId: botSeatA.id, seatBBotId: botSeatB.id,
    seatAName: botSeatA.name, seatBName: botSeatB.name,
    rows, scoreA, scoreB, wonA, wonB,
    capacityLeftA: capacityA, capacityLeftB: capacityB,
  };
}

export function duelLogHash(log) {
  const canonical = JSON.stringify({
    seed: log.seed, botA: log.botAId, botB: log.botBId,
    playings: log.playings.map((p) => p.rows.map((r) => [r.bidA, r.bidB, r.winnerSeat, r.points, r.capacityA, r.capacityB, r.scoreA, r.scoreB])),
    totals: log.totals,
  });
  return hashSeedString(canonical).toString(16).padStart(8, '0');
}

export function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const first = playOnePlaying(orders, botA, botB, seed, 1);
  const swapped = playOnePlaying(orders, botB, botA, seed, 2);
  const totalA = first.scoreA + swapped.scoreB;
  const totalB = first.scoreB + swapped.scoreA;
  const log = {
    kind: 'botarena-duel-log', version: 1,
    seed: String(seed), botAId: botA.id, botBId: botB.id,
    botAName: botA.name, botBName: botB.name,
    tiePrioritySeat: TIE_PRIORITY_SEAT,
    orders,
    playings: [first, swapped],
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    totalA, totalB,
    winnerBotId: totalA > totalB ? botA.id : totalB > totalA ? botB.id : null,
    result: totalA === totalB ? 'draw' : (totalA > totalB ? botA.name : botB.name) + ' wins',
  };
  log.hash = duelLogHash(log);
  return log;
}
