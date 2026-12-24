// bot-interface.js — the developer contract for a BotArena bot.
// A bot is a JavaScript function: decide(visibleState) -> integer bid | null.
// visibleState = { orderIndex, orderNumber, ordersLeft, size, ceiling, cost,
//   capacityLeft, startCapacity, seat, score, opponentScore, rng }
// rng is a seeded function returning [0,1): use it, never Math.random, so a
// duel replays identically from its seed. Return null to pass. A bid counts
// only if cost < bid <= ceiling and capacityLeft >= size; lowest valid wins.

export const BOT_INTERFACE_SIGNATURE =
  'decide(state) -> integer bid | null\n' +
  '// state: {size, ceiling, cost, capacityLeft, ordersLeft, seat, rng}';

export const BOT_INTERFACE_EXAMPLE = [
  'const myBot = {',
  '  id: "my-bot", name: "MyBot",',
  '  strategy: "bid cost + 2 when the margin fits",',
  '  decide(state) {',
  '    if (state.capacityLeft < state.size) return null; // pass',
  '    const bid = state.cost + 2;',
  '    return bid <= state.ceiling ? bid : null;',
  '  },',
  '};',
].join('\n');

export function describeBotInterface() {
  return {
    signature: BOT_INTERFACE_SIGNATURE,
    example: BOT_INTERFACE_EXAMPLE,
    rules: [
      'Return an integer bid, or null to pass.',
      'Valid only if cost < bid ≤ ceiling; lowest valid bid wins, ties go to seat A.',
      'Winner earns bid − cost. Use seeded state.rng, never Math.random.',
    ],
  };
}

export function validateBotFunction(bot) {
  const problems = [];
  if (!bot || typeof bot !== 'object') problems.push('bot must be an object');
  else {
    if (!bot.id) problems.push('bot.id is required');
    if (!bot.name) problems.push('bot.name is required');
    if (typeof bot.decide !== 'function') problems.push('bot.decide(state) must be a function');
  }
  return { ok: problems.length === 0, problems };
}

export function makeCustomBot(id, name, strategy, decideFunction) {
  const bot = { id, name, strategy, decide: decideFunction };
  const check = validateBotFunction(bot);
  if (!check.ok) throw new Error('invalid bot: ' + check.problems.join('; '));
  return bot;
}
