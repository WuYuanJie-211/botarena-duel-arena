// arena-ui.js — BotArena screens, all driven by the real duel engine:
// (1) arena live duel with play/pause/step, (2) replay from seed with why
// per order, (3) round-robin leaderboard, (4) version comparison plus the
// developer panel (bot interface, JSON export/import). Staging via URL query
// (?screen=replay&seed=2717&a=sprint&b=zufall-fix&step=11&playing=1) renders
// the same live app state the controls produce; default load is the arena.

import { runDuel } from './duel-engine.js';
import { REFERENCE_BOTS, botById, taktikV1Bot, taktikV2Bot } from './reference-bots.js';
import { explainOrder, countVerdictKinds } from './replay-log.js';
import { runRoundRobinLeague, LEAGUE_SEEDS } from './league-table.js';
import { compareBotVersions, COMPARE_SEEDS } from './version-compare.js';
import { describeBotInterface } from './bot-interface.js';
import {
  exportDuelLogJson, downloadDuelLogJson, importDuelLogJson, importDuelLogFile,
} from './duel-log-export-import.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('screen') || 'arena',
  seed: params.get('seed') || '2717',
  botAId: params.get('a') || 'sprint',
  botBId: params.get('b') || 'zufall-fix',
  step: Math.max(0, Math.min(30, Number(params.get('step') ?? 16))),
  playing: params.get('playing') === '2' ? 2 : 1,
  timer: null,
  importedLog: null,
};

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bidLabel = (bid) => (bid === null ? 'PASS' : String(bid));

function currentLog() {
  if (state.importedLog) return state.importedLog;
  return runDuel(botById(state.botAId), botById(state.botBId), state.seed);
}

function botOptions(selectedId) {
  return REFERENCE_BOTS.map((bot) =>
    '<option value="' + bot.id + '"' + (bot.id === selectedId ? ' selected' : '') + '>' + esc(bot.name) + '</option>').join('');
}

function controlsHtml(prefix, log) {
  return '<div class="controls">' +
    '<label>Bot A <select id="' + prefix + '-a">' + botOptions(state.botAId) + '</select></label>' +
    '<label>Bot B <select id="' + prefix + '-b">' + botOptions(state.botBId) + '</select></label>' +
    '<label>Seed <input class="seed" id="' + prefix + '-seed" value="' + esc(state.seed) + '"></label>' +
    '<button class="act" id="' + prefix + '-back" title="step back">◀ step</button>' +
    '<button class="act primary" id="' + prefix + '-play">▶ play</button>' +
    '<button class="act" id="' + prefix + '-fwd" title="step forward">step ▶</button>' +
    '<button class="act" id="' + prefix + '-swap">P' + state.playing + ' · seats ' +
      (state.playing === 1 ? 'as drawn' : 'swapped') + '</button>' +
    '<div class="seedhash"><div class="cap">SEED / DUEL-LOG HASH</div>' +
    '<div class="big">' + esc(log.seed) + ' / #' + log.hash + '</div></div></div>';
}

function botCardHtml(seat, bot, row, playing) {
  const isA = seat === 'A';
  const bid = row ? (isA ? row.bidA : row.bidB) : null;
  const valid = row ? (isA ? row.validA : row.validB) : false;
  const reason = row ? (isA ? row.reasonA : row.reasonB) : '';
  const capacity = row ? (isA ? row.capacityA : row.capacityB) : 24;
  const score = row ? (isA ? row.scoreA : row.scoreB) : 0;
  const won = playing.rows.slice(0, state.step).filter((r) => r.winnerSeat === seat).length;
  const wonHere = row && row.winnerSeat === seat;
  return '<div class="botcard seat' + seat + '">' +
    '<div class="seat">SEAT ' + seat + (seat === 'A' ? ' · WINS TIES' : '') + '</div>' +
    '<div class="name">' + esc(bot.name) + '</div>' +
    '<div class="strategy">' + esc(bot.strategy) + '</div>' +
    '<div class="bidlabel">HIDDEN BID · ORDER #' + (row ? row.n : '—') + '</div>' +
    '<div class="bid">' + (bid === null ? 'PASS' : '<small>bid</small> ' + bid) + '</div>' +
    '<div class="valid ' + (valid ? 'ok' : 'bad') + '">' +
      (row ? (valid ? 'valid bid' + (wonHere ? ' · WINS +' + row.points + ' pts' : '') : 'invalid: ' + esc(reason)) : 'ready') + '</div>' +
    '<div class="bidlabel">CAPACITY LEFT</div>' +
    '<div class="capbar"><div style="width:' + (capacity / 24 * 100) + '%"></div></div>' +
    '<div class="captext mono">' + capacity + ' / 24 units</div>' +
    '<div class="scorelabel">RUNNING SCORE · PLAYING ' + state.playing + '</div>' +
    '<div class="score">' + score + '</div>' +
    '<div class="wontext">orders won: ' + won + ' · spent: ' + (24 - capacity) + 'u</div></div>';
}

function orderStripHtml(playing) {
  return '<div class="orderstrip">' + playing.rows.map((row, i) => {
    const future = i + 1 > state.step;
    const dead = row.ceiling <= row.cost;
    const cls = (i + 1 === state.step ? ' current' : future ? ' future' : '') + (dead ? ' dead' : '');
    // Unresolved orders carry no winner badge or win tint: pending only.
    const winCls = future ? '' : row.winnerSeat === 'A' ? ' winA' : row.winnerSeat === 'B' ? ' winB' : ' winNone';
    const stamp = future ? '<span class="stamp stampNone">…</span>'
      : row.winnerSeat === null ? '<span class="stamp stampNone">–</span>'
      : '<span class="stamp stamp' + row.winnerSeat + '">' + row.winnerSeat + '</span>';
    return '<div class="ordercell' + winCls + cls + '"' +
      (dead ? ' title="ceiling ≤ cost: no valid bid possible"' : '') + '>' + stamp +
      '<div class="n">#' + row.n + '</div><div class="sz">' + row.size + 'u</div>' +
      '<div class="ce">≤' + row.ceiling + ' pts' + (dead ? '<span class="deadmark">⊘</span>' : '') + '</div></div>';
  }).join('') + '</div>';
}

function renderArena() {
  const log = currentLog();
  const playing = log.playings[state.playing - 1];
  const other = log.playings[2 - state.playing];
  const row = state.step === 0 ? null : playing.rows[state.step - 1];
  const botA = botById(playing.seatABotId);
  const botB = botById(playing.seatBBotId);
  const kinds = countVerdictKinds(log);
  document.getElementById('screen-arena').innerHTML =
    controlsHtml('arena', log) +
    '<div class="arena-grid">' + botCardHtml('A', botA, row, playing) +
    '<div><div class="card"><div class="tilehead" style="font-size:13px;font-weight:900;letter-spacing:1px;color:#8d6e00">' +
    '30 DELIVERY ORDERS · SIZE 1-5u · CEILING 8-28 PTS · STEP ' + state.step + '/30 · PLAYING ' + state.playing + ' OF 2</div>' +
    orderStripHtml(playing) + '</div>' +
    '<div class="whycard"><div class="whyhead">WHY THIS ORDER · LOWEST VALID BID WINS · EQUAL BIDS → SEAT A</div>' +
    '<div class="whytext">' + esc(row ? explainOrder(row, playing.seatAName, playing.seatBName) : 'Press play or step: both bots bid hidden on order #1.') + '</div>' +
    '<div class="whynums">cost 3/unit · start capacity 24 · winner earns bid − cost<br>' +
    '⊘ ceiling ≤ cost = no valid bid possible · … = pending</div></div></div>' +
    botCardHtml('B', botB, row, playing) + '</div>' +
    '<div class="bottomrow">' +
    '<div class="card tile"><div class="tilehead">SEAT-SWAP P2 + COMBINED TOTAL (SAME 30 ORDERS)</div>' +
    '<div class="tilenums">P1 ' + esc(log.botAName) + ' ' + log.playings[0].scoreA + '–' + log.playings[0].scoreB + ' ' + esc(log.botBName) +
    ' · P2 swapped ' + other.seatAName + ' ' + log.playings[1].scoreA + '–' + log.playings[1].scoreB + ' ' + other.seatBName + '<br>' +
    'TOTAL ' + log.totalA + ' — ' + log.totalB + ' · ' + esc(log.result) + '</div></div>' +
    '<div class="card tile"><div class="tilehead">60 ORDER VERDICTS IN THIS DUEL</div>' +
    '<div class="tilenums">lowest ' + kinds.lowest + ' · tie→A ' + kinds.tieSeatA +
    '<br>only-valid ' + kinds.onlyValid + ' · nobody ' + kinds.nobody +
    '<br>passes ' + kinds.pass + ' · invalid ' + kinds.invalid + '</div></div>' +
    '<div class="card tile"><div class="tilehead">6 BUILT-IN BOTS · DETERMINISTIC</div><div class="roster">' +
    REFERENCE_BOTS.map((bot) => '<span class="chip" style="border-color:' + bot.color + '">' + esc(bot.name) + '</span>').join('') +
    '</div></div></div>' +
    '<div class="whycard" style="margin-top:8px"><div class="whytext" style="font-size:17px">' +
    'Rules: 30 orders (1–5u, ceiling 8–28 pts), 24 capacity each playing. Hidden integer bid or pass; ' +
    'valid only if cost &lt; bid ≤ ceiling. Lowest valid bid wins, ties go to seat A, and the winner ' +
    'earns bid − cost. Same orders twice with seats swapped; higher combined total wins.</div></div>';
  wireControls('arena');
}

function logTableHtml(playing) {
  const head = '<tr><th>#</th><th>size</th><th>ceil</th><th>cost</th><th>bid A</th><th>bid B</th><th>win</th><th>pts</th><th>cap A/B</th><th>score A–B</th><th>why</th></tr>';
  const rows = playing.rows.map((row, i) => {
    const cls = i + 1 === state.step ? ' class="current"' : i + 1 > state.step ? ' class="future"' : '';
    const whyShort = row.verdict.startsWith('lowest') ? 'lowest valid'
      : row.verdict.startsWith('equal') ? 'tie → seat A'
      : row.verdict.startsWith('only') ? 'only valid' : 'no valid bid';
    const bidCell = (bid, valid, reason) => bid === null ? 'pass'
      : valid ? String(bid) : bid + '✗';
    return '<tr' + cls + '><td>' + row.n + '</td><td>' + row.size + 'u</td><td>' + row.ceiling + '</td><td>' + row.cost +
      '</td><td>' + bidCell(row.bidA, row.validA, row.reasonA) + '</td><td>' + bidCell(row.bidB, row.validB, row.reasonB) +
      '</td><td>' + (row.winnerSeat || '–') + '</td><td>' + (row.points ? '+' + row.points : '0') +
      '</td><td>' + row.capacityA + '/' + row.capacityB + '</td><td>' + row.scoreA + '–' + row.scoreB +
      '</td><td style="text-align:left;font-family:Segoe UI,sans-serif;font-size:12.5px">' + whyShort + '</td></tr>';
  }).join('');
  return '<table class="log">' + head + rows + '</table>';
}

function renderReplay() {
  const log = currentLog();
  const playing = log.playings[state.playing - 1];
  const row = state.step === 0 ? null : playing.rows[state.step - 1];
  const kinds = countVerdictKinds(log);
  document.getElementById('screen-replay').innerHTML =
    '<div class="replay-grid"><div class="card">' +
    '<h2 class="screenhead">Replay · playing ' + state.playing + ' of 2 <small>' + esc(playing.seatAName) +
    ' (A) vs ' + esc(playing.seatBName) + ' (B) · step ' + state.step + '/30</small></h2>' +
    logTableHtml(playing) + '</div>' +
    '<div><div class="card replay-seedhash"><div class="cap">SEED · DUEL-LOG HASH</div>' +
    '<div class="big">' + esc(log.seed) + '<br>#' + log.hash + '</div>' +
    '<div style="font-weight:700">same seed + same bots = identical log, every time</div></div>' +
    '<div class="controls" style="margin-top:10px;flex-wrap:wrap">' +
    '<label>Bot A <select id="replay-a">' + botOptions(state.botAId) + '</select></label>' +
    '<label>Bot B <select id="replay-b">' + botOptions(state.botBId) + '</select></label>' +
    '<label>Seed <input class="seed" id="replay-seed" value="' + esc(state.seed) + '"></label>' +
    '<button class="act" id="replay-back">◀ step</button>' +
    '<button class="act primary" id="replay-play">▶ play</button>' +
    '<button class="act" id="replay-fwd">step ▶</button>' +
    '<button class="act" id="replay-swap">playing ' + state.playing + ' of 2</button></div>' +
    '<div class="whycard"><div class="whyhead">WHY ORDER #' + (row ? row.n : '—') + ' WENT THIS WAY</div>' +
    '<div class="whytext">' + esc(row ? explainOrder(row, playing.seatAName, playing.seatBName) : 'Step forward to replay order #1.') + '</div></div>' +
    '<div class="card tile" style="margin-top:10px"><div class="tilehead">BOTH PLAYINGS · COMBINED TOTAL</div>' +
    '<div class="tilenums">P1 ' + log.playings[0].scoreA + '–' + log.playings[0].scoreB +
    ' · P2 swapped ' + log.playings[1].scoreA + '–' + log.playings[1].scoreB + '<br>' +
    esc(log.botAName) + ' ' + log.totalA + ' — ' + log.totalB + ' ' + esc(log.botBName) + ' · ' + esc(log.result) + '<br>' +
    'verdicts: lowest ' + kinds.lowest + ' · tie→A ' + kinds.tieSeatA + ' · only-valid ' + kinds.onlyValid +
    ' · nobody ' + kinds.nobody + ' · invalid bids ' + kinds.invalid + '</div></div>' +
    '<div class="card tile" style="margin-top:10px"><div class="tilehead">READING THE LOG</div>' +
    '<div style="font-weight:700;font-size:15.5px;line-height:1.45">bid✗ = invalid (at/below cost, above ceiling, or no capacity left) · ' +
    'pass = bot declined · – = nobody won · cap A/B and score A–B are running totals after each order. ' +
    'Export this duel as JSON on the Version compare + Dev screen; import replays it bit for bit.</div></div></div></div>';
  wireControls('replay');
}

function renderLeague() {
  const league = runRoundRobinLeague(REFERENCE_BOTS);
  const standingsRows = league.standings.map((row, i) =>
    '<tr><td class="botname">' + (i + 1) + '. ' + esc(row.name) + '<small>' + esc(row.strategy) + '</small></td>' +
    '<td>' + row.played + '</td><td>' + row.wins + '</td><td>' + row.draws + '</td><td>' + row.losses +
    '</td><td>' + row.points + '</td><td>' + row.avgScore.toFixed(1) + '</td></tr>').join('');
  const duelCards = league.duels.map((duel) =>
    '<div class="duelcard"><div class="vs">' + esc(duel.botAName) + ' vs ' + esc(duel.botBName) + '</div>' +
    '<div class="sc">' + duel.totalA + '–' + duel.totalB + '</div>' +
    '<div class="meta">seed ' + duel.seed + ' · #' + duel.hash + ' · both seat orders</div></div>').join('');
  document.getElementById('screen-league').innerHTML =
    '<h2 class="screenhead">Leaderboard · round-robin of all 6 bots <small>15 duels · each pair both seat orders · ' +
    '3 pts/win, 1/draw · deterministic seeds ' + LEAGUE_SEEDS[0] + '–' + LEAGUE_SEEDS[LEAGUE_SEEDS.length - 1] + '</small></h2>' +
    '<div class="league-grid"><div class="card"><table class="standings">' +
    '<tr><th>Bot</th><th>P</th><th>W</th><th>D</th><th>L</th><th>Pts</th><th>Avg score</th></tr>' +
    standingsRows + '</table>' +
    '<div style="margin-top:8px;font-weight:700">Avg score = points per duel (both playings combined). ' +
    'Sprint wins volume at cost+1 and earns 1/order — capacity burns fast; reserving capacity wins leagues.</div></div>' +
    '<div><div class="duelgrid">' + duelCards + '</div></div></div>';
}

function renderCompare() {
  const opponents = [botById('sprint'), botById('marge'), botById('zufall-fix')];
  const cmp = compareBotVersions(taktikV1Bot, taktikV2Bot, opponents);
  const log = currentLog();
  const iface = describeBotInterface();
  const oppRows = cmp.opponents.map((row) =>
    '<tr><td class="opp">vs ' + esc(row.opponentName) + ' · 8 seeds</td><td>' + row.totalX + '</td><td>' + row.totalY +
    '</td><td class="' + (row.delta >= 0 ? 'ok' : 'bad') + '">' + (row.delta >= 0 ? '+' : '') + row.delta +
    '</td><td>' + row.changed + '</td></tr>').join('');
  // Split counters: changed slots (winner or points) vs winner flips.
  // Chips sample winner flips only, interleaved across all 3 opponents.
  const winnerFlips = cmp.changedOrders.filter((c) => c.xWon !== c.yWon);
  const flipsByOpponent = opponents.map((opp) =>
    winnerFlips.filter((c) => c.opponentName === opp.name));
  const flipSample = [];
  for (let k = 0; flipSample.length < 15; k++) {
    for (const list of flipsByOpponent) {
      if (list[k] && flipSample.length < 15) flipSample.push(list[k]);
    }
  }
  const changedChips = flipSample.map((c) =>
    '<span class="chip">' + esc(c.opponentName) + ' ' + c.seed + ' P' + c.playing + ' #' + c.n +
    ': ' + (c.xWon ? '+' + c.xPoints : 'lost') + ' → ' + (c.yWon ? '+' + c.yPoints : 'lost') + '</span>').join('');
  document.getElementById('screen-compare').innerHTML =
    '<h2 class="screenhead">Version comparison · Taktik v1 → v2 <small>same 3 opponents · same 8 seeds ' +
    COMPARE_SEEDS[0] + '–' + COMPARE_SEEDS[COMPARE_SEEDS.length - 1] + ' · ' + cmp.duelsPerVersion + ' duels per version</small></h2>' +
    '<div class="compare-grid"><div class="card"><table class="compare">' +
    '<tr><th>Opponent</th><th>v1 total</th><th>v2 total</th><th>Δ</th><th>slots changed</th></tr>' + oppRows +
    '<tr class="total"><td class="opp">TOTAL · duel wins v1 ' + cmp.winsX + ' → v2 ' + cmp.winsY + '</td><td>' + cmp.totalX +
    '</td><td>' + cmp.totalY + '</td><td class="' + (cmp.delta >= 0 ? 'ok' : 'bad') + '">' + (cmp.delta >= 0 ? '+' : '') + cmp.delta +
    '</td><td>' + cmp.changedOrders.length + '</td></tr></table>' +
    '<div style="margin-top:7px;font-weight:700">v1: ' + esc(cmp.versionXStrategy) + '<br>v2: ' + esc(cmp.versionYStrategy) + '</div></div>' +
    '<div class="card tile"><div class="tilehead">' + cmp.changedOrders.length + ' OF ' +
    (cmp.duelsPerVersion * 60) + ' ORDER SLOTS CHANGED · ' + winnerFlips.length + ' CHANGED THE WINNER</div>' +
    '<div style="font-weight:700;margin-top:3px">sample of Taktik winner changes (v1 → v2), seed ' +
    flipSample[0].seed + ' — ' + flipSample.length + ' of ' + winnerFlips.length + '</div>' +
    '<div class="changedchips">' + changedChips + '</div></div></div>' +
    '<div class="devrow"><div class="card"><div class="tilehead" style="font-size:13px;font-weight:900;letter-spacing:1px;color:#8d6e00">' +
    'DEVELOPER PAGE · BOT INTERFACE</div><pre class="code">' + esc(iface.signature) + '\n' + esc(iface.example) + '</pre>' +
    '<div style="font-weight:700;margin-top:6px">' + iface.rules.map(esc).join(' ') + '</div></div>' +
    '<div class="card"><div class="tilehead" style="font-size:13px;font-weight:900;letter-spacing:1px;color:#8d6e00">' +
    'DUEL LOG · JSON EXPORT / IMPORT · SEED ' + esc(log.seed) + ' #' + log.hash + '</div>' +
    '<div class="devbtns"><button class="act primary" id="dev-download">⬇ export JSON</button>' +
    '<button class="act" id="dev-copy">copy JSON</button>' +
    '<button class="act" id="dev-import">import pasted</button>' +
    '<label class="act" style="cursor:pointer">import file<input type="file" id="dev-file" accept=".json" style="display:none"></label>' +
    '<span class="status" id="dev-status"></span></div>' +
    '<textarea class="json" id="dev-json">' + esc(exportDuelLogJson(log)) + '</textarea>' +
    '<div class="jsoncap">full log in box — scroll down for all 30 orders</div></div></div>';
  document.getElementById('dev-download').onclick = () => downloadDuelLogJson(currentLog());
  document.getElementById('dev-copy').onclick = async () => {
    await navigator.clipboard.writeText(exportDuelLogJson(currentLog()));
    document.getElementById('dev-status').textContent = 'copied full duel log JSON';
  };
  document.getElementById('dev-import').onclick = () => {
    const result = importDuelLogJson(document.getElementById('dev-json').value);
    const status = document.getElementById('dev-status');
    if (result.ok) {
      state.importedLog = result.log;
      state.seed = result.log.seed;
      state.step = 30;
      status.textContent = 'imported seed ' + result.log.seed + ' #' + result.log.hash + ' — open Replay';
      renderAll();
    } else {
      status.textContent = 'import failed: ' + result.error;
    }
  };
  document.getElementById('dev-file').onchange = (event) => {
    importDuelLogFile(event.target.files[0], (result) => {
      const status = document.getElementById('dev-status');
      if (result.ok) {
        state.importedLog = result.log;
        state.seed = result.log.seed;
        state.step = 30;
        renderAll();
      } else status.textContent = 'import failed: ' + result.error;
    });
  };
}

function stopTimer() {
  if (state.timer) { clearInterval(state.timer); state.timer = null; }
}

function wireControls(prefix) {
  const rerender = () => { stopTimer(); renderAll(); };
  document.getElementById(prefix + '-a').onchange = (e) => { state.botAId = e.target.value; state.importedLog = null; rerender(); };
  document.getElementById(prefix + '-b').onchange = (e) => { state.botBId = e.target.value; state.importedLog = null; rerender(); };
  document.getElementById(prefix + '-seed').onchange = (e) => { state.seed = e.target.value.trim() || '1'; state.importedLog = null; rerender(); };
  document.getElementById(prefix + '-back').onclick = () => { state.step = Math.max(0, state.step - 1); rerender(); };
  document.getElementById(prefix + '-fwd').onclick = () => { state.step = Math.min(30, state.step + 1); rerender(); };
  document.getElementById(prefix + '-swap').onclick = () => { state.playing = state.playing === 1 ? 2 : 1; rerender(); };
  document.getElementById(prefix + '-play').onclick = (e) => {
    if (state.timer) { stopTimer(); e.target.textContent = '▶ play'; return; }
    if (state.step >= 30) state.step = 0;
    e.target.textContent = '⏸ pause';
    state.timer = setInterval(() => {
      state.step++;
      if (state.step >= 30) { state.step = 30; stopTimer(); }
      renderAll();
      const btn = document.getElementById(prefix + '-play');
      if (btn && state.timer) btn.textContent = '⏸ pause';
    }, 650);
  };
}

const COUNTS_BY_SCREEN = {
  arena: '30 orders · 6 bots · 1 duel · 2 playings',
  replay: '30 orders · 6 bots · 1 duel · 2 playings',
  league: '30 orders · 6 bots · 15 duels · 15 seeds',
  compare: '30 orders · 6 bots · 24 duels/version · 8 seeds',
};

function renderAll() {
  document.getElementById('counts').innerHTML = COUNTS_BY_SCREEN[state.screen] +
    '<br>cost 3/unit · lowest valid bid wins · seat A wins ties';
  renderArena();
  renderReplay();
  renderLeague();
  renderCompare();
  document.querySelectorAll('#tabs button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.screen === state.screen);
  });
  document.querySelectorAll('section.screen').forEach((section) => {
    section.classList.toggle('active', section.id === 'screen-' + state.screen);
  });
}

document.querySelectorAll('#tabs button').forEach((btn) => {
  btn.onclick = () => { state.screen = btn.dataset.screen; stopTimer(); renderAll(); };
});

renderAll();
