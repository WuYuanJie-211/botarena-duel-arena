// reference-bots.js — six deterministic built-in bots with distinct visible
// strategies, plus Taktik v1 vs v2 for the version-comparison screen.
// Every bot is decide(visibleState) -> integer bid | null (see
// bot-interface.js). Randomness comes only from the seeded state.rng.

function clampBid(state, bid) {
  if (state.capacityLeft < state.size) return null;
  if (bid <= state.cost || bid > state.ceiling) return null;
  return bid;
}

export const sprintBot = {
  id: 'sprint', name: 'Sprint', color: '#e07b1f',
  strategy: 'volume-low bidder: cost+1 on any real margin, earns 1/order',
  decide(state) {
    if (state.ceiling - state.cost < 4) return null;
    return clampBid(state, state.cost + 1);
  },
};

export const margeBot = {
  id: 'marge', name: 'Marge', color: '#0e9594',
  strategy: 'margin bidder: only fat orders, bids cost + 40% of margin',
  decide(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 9) return null;
    return clampBid(state, state.cost + Math.ceil(margin * 0.4));
  },
};

export const taktikV1Bot = {
  id: 'taktik-v1', name: 'Taktik v1', color: '#7c4dff',
  strategy: 'fixed margin: always cost+4, no capacity planning',
  decide(state) {
    return clampBid(state, state.cost + 4);
  },
};

export const taktikV2Bot = {
  id: 'taktik-v2', name: 'Taktik v2', color: '#5e35b1',
  strategy: 'adaptive: capacity-aware, reserves units for late fat orders',
  decide(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 2) return null;
    const marginPerUnit = margin / state.size;
    // Reserve capacity early: only strike when the margin per unit is fat.
    if (state.ordersLeft > 12 && marginPerUnit < 4) return null;
    if (state.ordersLeft > 6 && state.capacityLeft < 8 && marginPerUnit < 3) return null;
    // Undercut margin bidders on fat orders (cost+3); take up to cost+6
    // on thinner ones once the reserve phase is over.
    const target = margin >= 10 ? state.cost + 3 : state.cost + Math.min(6, Math.max(2, margin - 1));
    return clampBid(state, Math.min(target, state.ceiling));
  },
};

export const zufallFixBot = {
  id: 'zufall-fix', name: 'Zufall-fix', color: '#c2185b',
  strategy: 'seeded pseudo-random: same seed, same wild bids',
  decide(state) {
    const roll = state.rng();
    if (roll < 0.12) return null;
    // Deliberately sloppy range: sometimes at/below cost or above ceiling,
    // so replays show invalid-bid reasons. Still fully deterministic.
    const low = state.cost - 1;
    const high = state.ceiling + 2;
    return low + Math.floor(state.rng() * (high - low + 1));
  },
};

export const kleinkramBot = {
  id: 'kleinkram', name: 'Kleinkram', color: '#2e7d32',
  strategy: 'cheap-order specialist: only size 1-2 orders, cost+3',
  decide(state) {
    if (state.size > 2) return null;
    return clampBid(state, state.cost + 3);
  },
};

export const endspurtBot = {
  id: 'endspurt', name: 'Endspurt', color: '#1565c0',
  strategy: 'late-game sniper: passes early, strikes the last 12 orders',
  decide(state) {
    if (state.ordersLeft > 12) return null;
    const margin = state.ceiling - state.cost;
    if (margin < 4) return null;
    return clampBid(state, state.cost + 4);
  },
};

export const REFERENCE_BOTS = [sprintBot, margeBot, taktikV2Bot, zufallFixBot, kleinkramBot, endspurtBot];

export function botById(id) {
  if (id === taktikV1Bot.id) return taktikV1Bot;
  return REFERENCE_BOTS.find((bot) => bot.id === id) || REFERENCE_BOTS[0];
}
