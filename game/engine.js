// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// A duel is exactly 30 orders, played twice with the seats swapped.

export const ORDER_COUNT = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

// xmur3 string hash -> 32-bit seed, then mulberry32 PRNG.
export function seedToInt(seed) {
  const text = String(seed);
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

export function makeRng(seed) {
  let state = seedToInt(seed);
  return function rng() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 30 orders: size 1..5 capacity units, price ceiling 8..28 points.
export function generateOrders(seed) {
  const rng = makeRng(`orders:${seed}`);
  const orders = [];
  for (let i = 0; i < ORDER_COUNT; i++) {
    orders.push({
      index: i,
      size: 1 + Math.floor(rng() * 5),
      ceiling: 8 + Math.floor(rng() * 21),
    });
  }
  return orders;
}

export function bidCost(order) {
  return COST_PER_UNIT * order.size;
}

// A bid is valid only above cost, not above the ceiling, integer,
// and the bot must have enough capacity left. Pass is null.
export function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined || bid === 'pass') {
    return { valid: false, passed: true, reason: 'passed' };
  }
  if (!Number.isInteger(bid)) {
    return { valid: false, passed: false, reason: 'bid is not a whole number' };
  }
  if (order.size > capacityLeft) {
    return { valid: false, passed: false, reason: 'not enough capacity left' };
  }
  if (bid <= bidCost(order)) {
    return { valid: false, passed: false, reason: `bid not above cost ${bidCost(order)}` };
  }
  if (bid > order.ceiling) {
    return { valid: false, passed: false, reason: `bid above ceiling ${order.ceiling}` };
  }
  return { valid: true, passed: false, reason: 'valid bid' };
}

function visibleState(order, capacityLeft, score, ordersLeft, history, rng) {
  return {
    order: { index: order.index, size: order.size, ceiling: order.ceiling },
    cost: bidCost(order),
    capacityLeft,
    score,
    ordersLeft,
    history: history.slice(),
    rng,
  };
}

// One playing of the sequence. priorityId wins equal bids (fixed seat priority).
export function playSequence(orders, botA, botB, priorityId, seed, playing) {
  const state = {
    [botA.id]: { capacity: START_CAPACITY, score: 0, won: 0 },
    [botB.id]: { capacity: START_CAPACITY, score: 0, won: 0 },
  };
  const steps = [];
  for (const order of orders) {
    const ordersLeft = ORDER_COUNT - order.index;
    const bids = {};
    const checks = {};
    for (const bot of [botA, botB]) {
      const rng = makeRng(`bot:${seed}:${playing}:${bot.id}:${order.index}`);
      const view = visibleState(
        order, state[bot.id].capacity, state[bot.id].score, ordersLeft, steps, rng,
      );
      let bid = null;
      try {
        bid = bot.bid(view);
      } catch {
        bid = null;
      }
      bids[bot.id] = bid === 'pass' ? null : bid;
      checks[bot.id] = validateBid(bids[bot.id], order, state[bot.id].capacity);
    }
    const validBots = [botA, botB].filter((bot) => checks[bot.id].valid);
    let winner = null;
    let reason;
    if (validBots.length === 0) {
      reason = 'no valid bid, order goes to nobody';
    } else if (validBots.length === 1) {
      winner = validBots[0].id;
      reason = `only valid bid (${checks[validBots[0].id].reason} vs ${checks[validBots[0].id === botA.id ? botB.id : botA.id].reason})`;
    } else if (bids[botA.id] === bids[botB.id]) {
      winner = priorityId;
      reason = `equal bids ${bids[botA.id]}, seat priority decides`;
    } else {
      winner = bids[botA.id] < bids[botB.id] ? botA.id : botB.id;
      reason = `lowest valid bid ${bids[winner]} beats ${bids[winner === botA.id ? botB.id : botA.id]}`;
    }
    let earned = 0;
    if (winner) {
      earned = bids[winner] - bidCost(order);
      state[winner].capacity -= order.size;
      state[winner].score += earned;
      state[winner].won += 1;
    }
    steps.push({
      playing,
      index: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: bidCost(order),
      bids: { [botA.id]: bids[botA.id], [botB.id]: bids[botB.id] },
      valid: { [botA.id]: checks[botA.id].valid, [botB.id]: checks[botB.id].valid },
      winner,
      earned,
      reason,
      capacityAfter: { [botA.id]: state[botA.id].capacity, [botB.id]: state[botB.id].capacity },
      scoreAfter: { [botA.id]: state[botA.id].score, [botB.id]: state[botB.id].score },
    });
  }
  return { steps, totals: state };
}

// Full duel: same sequence twice, seats (and seat priority) swapped.
export function runDuel(seed, botA, botB) {
  const orders = generateOrders(seed);
  const first = playSequence(orders, botA, botB, botA.id, seed, 1);
  const second = playSequence(orders, botA, botB, botB.id, seed, 2);
  const totals = {
    [botA.id]: first.totals[botA.id].score + second.totals[botA.id].score,
    [botB.id]: first.totals[botB.id].score + second.totals[botB.id].score,
  };
  const winner = totals[botA.id] === totals[botB.id]
    ? null
    : totals[botA.id] > totals[botB.id] ? botA.id : botB.id;
  const log = {
    format: 'botarena-duel/1',
    seed: String(seed),
    bots: [
      { id: botA.id, name: botA.name },
      { id: botB.id, name: botB.name },
    ],
    seatPriority: 'seat A (swapped in the second playing)',
    orders,
    playings: [first.steps, second.steps],
    totals,
    winner,
  };
  log.hash = hashLog(log);
  return log;
}

// Short stable hash of the canonical duel log (FNV-1a 64-bit, hex).
export function hashLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = (1n << 64n) - 1n;
  for (let i = 0; i < text.length; i++) {
    h1 ^= BigInt(text.charCodeAt(i));
    h1 = (h1 * prime) & mask;
  }
  return h1.toString(16).padStart(16, '0');
}

// Round-robin leaderboard: every pair duels (both seat orders inside
// runDuel) over the given seeds. League points: 3 win, 1 draw.
export function computeLeaderboard(bots, seeds) {
  const table = new Map(bots.map((bot) => [bot.id, {
    id: bot.id, name: bot.name, played: 0, wins: 0, draws: 0, losses: 0,
    points: 0, scoreSum: 0,
  }]));
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        const log = runDuel(seed, bots[i], bots[j]);
        for (const bot of [bots[i], bots[j]]) {
          const row = table.get(bot.id);
          row.played += 1;
          row.scoreSum += log.totals[bot.id];
          if (log.winner === null) { row.draws += 1; row.points += 1; }
          else if (log.winner === bot.id) { row.wins += 1; row.points += 3; }
          else { row.losses += 1; }
        }
      }
    }
  }
  return [...table.values()]
    .map((row) => ({ ...row, avgScore: row.played ? row.scoreSum / row.played : 0 }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore || a.name.localeCompare(b.name));
}

// Version comparison: bot X and bot Y face the same opponents on the
// same seeds. Lists every order whose winner or bids changed.
export function compareVersions(botX, botY, opponents, seeds) {
  const rows = [];
  const changedOrders = [];
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const logX = runDuel(seed, botX, opponent);
      const logY = runDuel(seed, botY, opponent);
      rows.push({
        opponent: opponent.name,
        seed: String(seed),
        scoreX: logX.totals[botX.id],
        scoreY: logY.totals[botY.id],
        diff: logY.totals[botY.id] - logX.totals[botX.id],
        winnerX: logX.winner === botX.id ? 'win' : logX.winner === null ? 'draw' : 'loss',
        winnerY: logY.winner === botY.id ? 'win' : logY.winner === null ? 'draw' : 'loss',
      });
      for (let playing = 0; playing < 2; playing++) {
        for (let index = 0; index < ORDER_COUNT; index++) {
          const sx = logX.playings[playing][index];
          const sy = logY.playings[playing][index];
          const winnerX = sx.winner === botX.id ? 'version' : sx.winner === opponent.id ? 'opponent' : 'none';
          const winnerY = sy.winner === botY.id ? 'version' : sy.winner === opponent.id ? 'opponent' : 'none';
          if (winnerX !== winnerY || sx.bids[botX.id] !== sy.bids[botY.id]) {
            changedOrders.push({
              opponent: opponent.name, seed: String(seed),
              playing: playing + 1, order: index + 1,
              size: sx.size, ceiling: sx.ceiling,
              bidX: sx.bids[botX.id], bidY: sy.bids[botY.id],
              winnerX, winnerY,
            });
          }
        }
      }
    }
  }
  const totalX = rows.reduce((sum, row) => sum + row.scoreX, 0);
  const totalY = rows.reduce((sum, row) => sum + row.scoreY, 0);
  return { rows, changedOrders, totalX, totalY, diff: totalY - totalX };
}

export function explainStep(step, botA, botB) {
  const name = (id) => (id === botA.id ? botA.name : id === botB.id ? botB.name : 'nobody');
  if (!step.winner) return `Order ${step.index + 1}: ${step.reason}.`;
  return `Order ${step.index + 1}: ${name(step.winner)} wins, ${step.reason}; `
    + `earns ${step.earned} (bid ${step.bids[step.winner]} - cost ${step.cost}), `
    + `capacity left ${step.capacityAfter[step.winner]}.`;
}
