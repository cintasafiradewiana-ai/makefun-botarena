import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ORDER_COUNT, START_CAPACITY, generateOrders, runDuel, validateBid,
} from '../game/engine.js';
import { BUILTIN_BOTS, botById } from '../game/bots.js';

test('orders: exactly 30, size 1-5, ceiling 8-28, deterministic', () => {
  const a = generateOrders('arena-1');
  const b = generateOrders('arena-1');
  assert.equal(a.length, ORDER_COUNT);
  assert.deepEqual(a, b);
  for (const order of a) {
    assert.ok(order.size >= 1 && order.size <= 5);
    assert.ok(order.ceiling >= 8 && order.ceiling <= 28);
  }
});

test('bid validity: above cost 3/unit, at most ceiling, capacity needed', () => {
  const order = { index: 0, size: 2, ceiling: 20 };
  assert.equal(validateBid(6, order, 24).valid, false); // equal to cost
  assert.equal(validateBid(7, order, 24).valid, true);
  assert.equal(validateBid(20, order, 24).valid, true);
  assert.equal(validateBid(21, order, 24).valid, false); // above ceiling
  assert.equal(validateBid(10, order, 1).valid, false); // capacity
  assert.equal(validateBid(10.5, order, 24).valid, false); // integer only
  assert.equal(validateBid(null, order, 24).passed, true);
});

test('duel: two playings, seats swapped, capacity and scores consistent', () => {
  const log = runDuel('arena-1', botById('taktik-v2'), botById('marge'));
  assert.equal(log.playings.length, 2);
  for (const steps of log.playings) {
    assert.equal(steps.length, 30);
    let cap = { 'taktik-v2': START_CAPACITY, marge: START_CAPACITY };
    let score = { 'taktik-v2': 0, marge: 0 };
    for (const step of steps) {
      if (step.winner) {
        assert.ok(step.valid[step.winner]);
        assert.equal(step.earned, step.bids[step.winner] - step.cost);
        cap[step.winner] -= step.size;
        score[step.winner] += step.earned;
      }
      assert.deepEqual(step.capacityAfter, cap);
      assert.deepEqual(step.scoreAfter, score);
      assert.ok(cap['taktik-v2'] >= 0 && cap.marge >= 0);
    }
  }
  const total = (id) => log.playings.reduce(
    (sum, steps) => sum + steps[29].scoreAfter[id], 0,
  );
  assert.equal(log.totals['taktik-v2'], total('taktik-v2'));
  assert.equal(log.totals.marge, total('marge'));
  const expectedWinner = log.totals['taktik-v2'] === log.totals.marge
    ? null
    : log.totals['taktik-v2'] > log.totals.marge ? 'taktik-v2' : 'marge';
  assert.equal(log.winner, expectedWinner);
});

test('lowest valid bid wins, equal bids go to seat priority', () => {
  const low = { id: 'low', name: 'Low', bid: (v) => v.cost + 1 };
  const high = { id: 'high', name: 'High', bid: (v) => Math.min(v.order.ceiling, v.cost + 5) };
  const log = runDuel('tie-seed', low, high);
  for (const steps of log.playings) {
    for (const step of steps) {
      if (step.valid.low && step.valid.high && step.bids.low !== step.bids.high) {
        assert.equal(step.winner, step.bids.low < step.bids.high ? 'low' : 'high');
      }
    }
  }
  const twinA = { id: 'twin-a', name: 'Twin A', bid: (v) => v.cost + 2 };
  const twinB = { id: 'twin-b', name: 'Twin B', bid: (v) => v.cost + 2 };
  const tie = runDuel('tie-seed', twinA, twinB);
  // Playing 1 seat priority is twin-a, playing 2 (swapped) is twin-b.
  for (const step of tie.playings[0]) {
    if (step.valid['twin-a'] && step.valid['twin-b']) assert.equal(step.winner, 'twin-a');
  }
  for (const step of tie.playings[1]) {
    if (step.valid['twin-a'] && step.valid['twin-b']) assert.equal(step.winner, 'twin-b');
  }
});

test('determinism: same seed and bots give identical log and hash', () => {
  for (const bot of BUILTIN_BOTS) {
    const a = runDuel('seed-42', bot, botById('sprint'));
    const b = runDuel('seed-42', bot, botById('sprint'));
    assert.deepEqual(a, b);
    assert.match(a.hash, /^[0-9a-f]{16}$/);
  }
});
