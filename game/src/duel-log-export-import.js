// duel-log-export-import.js — JSON export and import of a full duel log.
// Export: download or copy the JSON. Import: paste JSON or pick a file; the
// log is validated and its hash recomputed before it replays.

import { duelLogHash } from './duel-engine.js';

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function duelLogFilename(log) {
  return 'botarena-duel-seed-' + log.seed + '-' + log.hash + '.json';
}

export function downloadDuelLogJson(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = duelLogFilename(log);
  link.click();
  URL.revokeObjectURL(url);
}

export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: 'not valid JSON: ' + error.message };
  }
  if (!log || log.kind !== 'botarena-duel-log') {
    return { ok: false, error: 'missing kind "botarena-duel-log"' };
  }
  if (!Array.isArray(log.orders) || log.orders.length !== 30) {
    return { ok: false, error: 'a duel log holds exactly 30 orders' };
  }
  if (!Array.isArray(log.playings) || log.playings.length !== 2 ||
      log.playings.some((p) => !Array.isArray(p.rows) || p.rows.length !== 30)) {
    return { ok: false, error: 'a duel log holds 2 playings of 30 orders (seats swapped)' };
  }
  const recomputed = duelLogHash(log);
  if (log.hash !== recomputed) {
    return { ok: false, error: 'hash mismatch: log says ' + log.hash + ', recomputed ' + recomputed };
  }
  return { ok: true, log };
}

export function importDuelLogFile(file, onDone) {
  const reader = new FileReader();
  reader.onload = () => onDone(importDuelLogJson(String(reader.result)));
  reader.onerror = () => onDone({ ok: false, error: 'could not read file' });
  reader.readAsText(file);
}
