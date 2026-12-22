// BotArena UI: five screens, all driven by the real duel engine.
import {
  runDuel, computeLeaderboard, compareVersions, explainStep, hashLog, START_CAPACITY,
} from './engine.js';
import { BUILTIN_BOTS, botById } from './bots.js';

const $ = (id) => document.getElementById(id);
const OPPONENTS = ['sprint', 'marge', 'zufall-fix'].map(botById);

function fillBotSelect(select, selectedId) {
  select.innerHTML = BUILTIN_BOTS
    .map((bot) => `<option value="${bot.id}"${bot.id === selectedId ? ' selected' : ''}>${bot.name}</option>`)
    .join('');
}

function flatSteps(log) {
  return [...log.playings[0], ...log.playings[1]];
}

// ---------- tabs ----------
for (const tab of document.querySelectorAll('.tab')) {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
    document.querySelectorAll('.screen').forEach((s) => {
      s.classList.toggle('active', s.id === `screen-${tab.dataset.screen}`);
    });
  });
}

// ---------- arena ----------
const arena = { log: null, botA: null, botB: null, step: 0, timer: null };

function arenaNewDuel() {
  arena.botA = botById($('arena-bot-a').value);
  arena.botB = botById($('arena-bot-b').value);
  arena.log = runDuel($('arena-seed').value || 'arena-1', arena.botA, arena.botB);
  arena.step = 0;
  arenaPause();
  arenaRender();
}

function arenaStateAt(stepCount) {
  const steps = flatSteps(arena.log);
  const shown = steps.slice(0, stepCount);
  const lastOfPlaying = (playing) => shown.filter((s) => s.playing === playing).at(-1);
  // Scores accumulate over both playings; capacity resets each playing.
  const score = { [arena.botA.id]: 0, [arena.botB.id]: 0 };
  for (const step of shown) if (step.winner) score[step.winner] += step.earned;
  const currentPlaying = stepCount > 30 ? 2 : 1;
  const last = lastOfPlaying(currentPlaying);
  const capacity = last
    ? last.capacityAfter
    : { [arena.botA.id]: START_CAPACITY, [arena.botB.id]: START_CAPACITY };
  return { steps, current: shown.at(-1) || null, score, capacity, currentPlaying };
}

function arenaRender() {
  const { log, botA, botB, step } = arena;
  const state = arenaStateAt(step);
  $('arena-seed-view').textContent = log.seed;
  $('arena-hash').textContent = log.hash;
  $('arena-progress').textContent = `Order ${step} / 60`;
  $('name-a').textContent = botA.name;
  $('name-b').textContent = botB.name;
  $('blurb-a').textContent = botA.blurb;
  $('blurb-b').textContent = botB.blurb;
  $('score-a').textContent = state.score[botA.id];
  $('score-b').textContent = state.score[botB.id];
  $('cap-a').textContent = state.capacity[botA.id];
  $('cap-b').textContent = state.capacity[botB.id];
  $('bar-a').style.width = `${(state.capacity[botA.id] / START_CAPACITY) * 100}%`;
  $('bar-b').style.width = `${(state.capacity[botB.id] / START_CAPACITY) * 100}%`;
  const cur = state.current;
  $('bid-a').textContent = cur ? (cur.bids[botA.id] ?? 'pass') : '—';
  $('bid-b').textContent = cur ? (cur.bids[botB.id] ?? 'pass') : '—';
  $('card-a').classList.toggle('winner', !!cur && cur.winner === botA.id);
  $('card-b').classList.toggle('winner', !!cur && cur.winner === botB.id);
  $('order-kicker').textContent = step === 60
    ? 'Duel finished'
    : `Playing ${state.currentPlaying} · ${state.currentPlaying === 1 ? 'seat priority: ' + botA.name : 'seats swapped · seat priority: ' + botB.name}`;
  if (cur) {
    $('order-size').textContent = `Order ${cur.index + 1} · size ${cur.size}`;
    $('order-meta').textContent = `ceiling ${cur.ceiling} · cost ${cur.cost} · bids ${cur.bids[botA.id] ?? 'pass'} vs ${cur.bids[botB.id] ?? 'pass'}`;
    $('order-result').textContent = cur.winner
      ? `${cur.winner === botA.id ? botA.name : botB.name} wins +${cur.earned}`
      : 'Nobody wins this order';
    $('order-why').textContent = explainStep(cur, botA, botB);
  } else {
    $('order-size').textContent = 'Ready';
    $('order-meta').textContent = '30 orders · played twice, seats swapped';
    $('order-result').textContent = 'Press Play or Step to reveal the first sealed bids.';
    $('order-why').textContent = '';
  }
  if (step === 60) {
    const winnerName = log.winner === null ? 'Draw'
      : `${log.winner === botA.id ? botA.name : botB.name} wins the duel`;
    $('order-result').textContent = `${winnerName} · ${log.totals[botA.id]} – ${log.totals[botB.id]}`;
  }
  $('order-track').innerHTML = state.steps.map((s, i) => {
    const cls = s.winner === botA.id ? 'a' : s.winner === botB.id ? 'b' : 'none';
    const current = i === step - 1 ? ' current' : '';
    const shown = i < step ? cls : '';
    return `<div class="cell ${shown}${current}" title="Playing ${s.playing} order ${s.index + 1}">${s.index + 1}</div>`;
  }).join('');
}

function arenaPause() {
  if (arena.timer) clearInterval(arena.timer);
  arena.timer = null;
  $('arena-play').textContent = '▶ Play';
}
$('arena-play').addEventListener('click', () => {
  if (arena.timer) { arenaPause(); return; }
  if (arena.step >= 60) arena.step = 0;
  $('arena-play').textContent = '⏸ Pause';
  arena.timer = setInterval(() => {
    arena.step += 1;
    arenaRender();
    if (arena.step >= 60) arenaPause();
  }, 650);
});
$('arena-step').addEventListener('click', () => {
  arenaPause();
  arena.step = Math.min(60, arena.step + 1);
  arenaRender();
});
$('arena-back').addEventListener('click', () => {
  arenaPause();
  arena.step = Math.max(0, arena.step - 1);
  arenaRender();
});
$('arena-new').addEventListener('click', arenaNewDuel);

// ---------- replay ----------
const replay = { log: null, botA: null, botB: null, step: 0 };

function replayOpen() {
  replay.botA = botById($('replay-bot-a').value);
  replay.botB = botById($('replay-bot-b').value);
  replay.log = runDuel($('replay-seed').value || 'arena-1', replay.botA, replay.botB);
  replay.step = 0;
  replayRender();
}

function replayRender() {
  const { log, botA, botB, step } = replay;
  if (!log) return;
  const steps = flatSteps(log);
  $('replay-seed-view').textContent = log.seed;
  $('replay-hash').textContent = log.hash;
  $('replay-progress').textContent = `Step ${step} / 60 · totals ${log.totals[botA.id]} – ${log.totals[botB.id]}`;
  $('replay-slider').value = step;
  const cur = steps[step - 1];
  $('replay-detail').textContent = cur
    ? `Playing ${cur.playing}. ${explainStep(cur, botA, botB)} `
      + `Score now ${cur.scoreAfter[botA.id]} – ${cur.scoreAfter[botB.id]} in this playing.`
    : 'Step forward to replay the duel order by order.';
  $('replay-list').innerHTML = steps.map((s, i) => {
    const winner = s.winner === botA.id ? botA.name : s.winner === botB.id ? botB.name : 'nobody';
    return `<li class="${i === step - 1 ? 'current' : ''}">P${s.playing} #${s.index + 1} `
      + `size ${s.size} ceiling ${s.ceiling} · bids ${s.bids[botA.id] ?? 'pass'} vs ${s.bids[botB.id] ?? 'pass'} `
      + `→ ${winner}${s.winner ? ` +${s.earned}` : ''} (${s.reason})</li>`;
  }).join('');
}
$('replay-open').addEventListener('click', replayOpen);
$('replay-step').addEventListener('click', () => {
  replay.step = Math.min(60, replay.step + 1);
  replayRender();
});
$('replay-back').addEventListener('click', () => {
  replay.step = Math.max(0, replay.step - 1);
  replayRender();
});
$('replay-slider').addEventListener('input', (event) => {
  replay.step = Number(event.target.value);
  replayRender();
});

// ---------- leaderboard ----------
function leagueRun() {
  const seeds = $('league-seeds').value.split(',').map((s) => s.trim()).filter(Boolean);
  const rows = computeLeaderboard(BUILTIN_BOTS, seeds.length ? seeds : ['arena-1']);
  document.querySelector('#league-table tbody').innerHTML = rows.map((row, i) => (
    `<tr><td>${i + 1}</td><td>${row.name}</td><td>${row.played}</td><td>${row.wins}</td>`
    + `<td>${row.draws}</td><td>${row.losses}</td><td>${row.points}</td>`
    + `<td>${row.avgScore.toFixed(1)}</td></tr>`
  )).join('');
}
$('league-run').addEventListener('click', leagueRun);

// ---------- version comparison ----------
function compareRun() {
  const botX = botById($('compare-x').value);
  const botY = botById($('compare-y').value);
  const seeds = $('compare-seeds').value.split(',').map((s) => s.trim()).filter(Boolean);
  const result = compareVersions(botX, botY, OPPONENTS, seeds.length ? seeds : ['arena-1']);
  $('compare-title').textContent = `${botX.name} (X) vs ${botY.name} (Y)`;
  $('compare-summary').textContent = `Total X ${result.totalX} · Total Y ${result.totalY} · `
    + `difference ${result.diff >= 0 ? '+' : ''}${result.diff} for Y over ${result.rows.length} duels`;
  document.querySelector('#compare-table tbody').innerHTML = result.rows.map((row) => (
    `<tr><td>${row.opponent}</td><td class="mono">${row.seed}</td><td>${row.scoreX}</td>`
    + `<td>${row.scoreY}</td><td>${row.diff >= 0 ? '+' : ''}${row.diff}</td>`
    + `<td>${row.winnerX}</td><td>${row.winnerY}</td></tr>`
  )).join('');
  $('compare-changed').innerHTML = result.changedOrders.slice(0, 60).map((c) => (
    `<div>vs ${c.opponent} · seed <span class="mono">${c.seed}</span> · playing ${c.playing} `
    + `order ${c.order} (size ${c.size}, ceiling ${c.ceiling})<br>`
    + `X bid ${c.bidX ?? 'pass'} → ${c.winnerX} · Y bid ${c.bidY ?? 'pass'} → ${c.winnerY}</div>`
  )).join('') || '<div>No order changed.</div>';
}
$('compare-run').addEventListener('click', compareRun);

// ---------- developer: export / import duel log ----------
function exportDuelLog() {
  const text = JSON.stringify(arena.log, null, 2);
  $('log-text').value = text;
  const blob = new Blob([text], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `botarena-duel-${arena.log.seed}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  $('log-status').textContent = `Exported seed ${arena.log.seed}, hash ${arena.log.hash}.`;
}

function importDuelLog(text) {
  try {
    const log = JSON.parse(text);
    if (log.format !== 'botarena-duel/1' || !Array.isArray(log.playings)) {
      throw new Error('not a botarena-duel/1 log');
    }
    const recomputed = hashLog(log);
    const names = log.bots.map((b) => b.name).join(' vs ');
    $('import-summary').textContent = `Imported ${names} · seed ${log.seed} · `
      + `totals ${Object.values(log.totals).join(' – ')} · hash ${log.hash} `
      + `(${recomputed === log.hash ? 'hash verified' : 'HASH MISMATCH'})`;
    $('log-status').textContent = 'Import ok.';
  } catch (error) {
    $('log-status').textContent = `Import failed: ${error.message}`;
    $('import-summary').textContent = '';
  }
}
$('export-log').addEventListener('click', exportDuelLog);
$('import-text').addEventListener('click', () => importDuelLog($('log-text').value));
$('import-log').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (file) importDuelLog(await file.text());
});

// ---------- init ----------
fillBotSelect($('arena-bot-a'), 'taktik-v2');
fillBotSelect($('arena-bot-b'), 'marge');
fillBotSelect($('replay-bot-a'), 'taktik-v2');
fillBotSelect($('replay-bot-b'), 'marge');
fillBotSelect($('compare-x'), 'taktik-v1');
fillBotSelect($('compare-y'), 'taktik-v2');
$('bot-list').innerHTML = BUILTIN_BOTS
  .map((bot) => `<li><strong>${bot.name}</strong> — ${bot.blurb}</li>`).join('');
arenaNewDuel();
arena.step = 18; // open mid-duel so the arena shows a live state at once
arenaRender();
replayOpen();
replay.step = 24;
replayRender();
leagueRun();
compareRun();
