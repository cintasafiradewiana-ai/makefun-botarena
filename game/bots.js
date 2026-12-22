// Built-in deterministic reference bots.
// Bot interface: bid(view) -> integer bid, or null to pass.
// view: { order:{index,size,ceiling}, cost, capacityLeft, score,
//         ordersLeft, history, rng }  (rng is seeded, deterministic)

function clampBid(view, wanted) {
  if (view.order.size > view.capacityLeft) return null;
  const bid = Math.min(view.order.ceiling, Math.max(view.cost + 1, Math.round(wanted)));
  return bid > view.cost && bid <= view.order.ceiling ? bid : null;
}

// Sprint: bids just above cost to win volume early.
export const sprintBot = {
  id: 'sprint',
  name: 'Sprint',
  blurb: 'Bids low, one point over cost, to win volume.',
  bid(view) {
    return clampBid(view, view.cost + 1);
  },
};

// Marge: bids for margin, around 70% of the ceiling.
export const margeBot = {
  id: 'marge',
  name: 'Marge',
  blurb: 'Bids for margin, near 70% of the ceiling.',
  bid(view) {
    return clampBid(view, view.cost + (view.order.ceiling - view.cost) * 0.7);
  },
};

// Taktik v1: adapts to remaining capacity and orders left.
export const taktikV1Bot = {
  id: 'taktik-v1',
  name: 'Taktik v1',
  blurb: 'Adapts margin to capacity left vs orders left.',
  bid(view) {
    const pressure = view.capacityLeft / Math.max(1, view.ordersLeft);
    const share = pressure > 1.2 ? 0.25 : pressure > 0.7 ? 0.45 : 0.65;
    return clampBid(view, view.cost + (view.order.ceiling - view.cost) * share);
  },
};

// Taktik v2: like v1, but passes thin orders and spends late capacity.
export const taktikV2Bot = {
  id: 'taktik-v2',
  name: 'Taktik v2',
  blurb: 'V1 plus: skips thin margins early, spends capacity late.',
  bid(view) {
    const marginRoom = view.order.ceiling - view.cost;
    if (marginRoom < 3 && view.ordersLeft > 8) return null;
    const pressure = view.capacityLeft / Math.max(1, view.ordersLeft);
    let share = pressure > 1.2 ? 0.2 : pressure > 0.7 ? 0.4 : 0.6;
    if (view.ordersLeft <= 5 && view.capacityLeft >= view.order.size) share = 0.1;
    return clampBid(view, view.cost + marginRoom * share);
  },
};

// Zufall-fix: seeded pseudo-random margin, same every replay.
export const zufallBot = {
  id: 'zufall-fix',
  name: 'Zufall-fix',
  blurb: 'Seeded pseudo-random margin between cost and ceiling.',
  bid(view) {
    const share = 0.1 + view.rng() * 0.8;
    return clampBid(view, view.cost + (view.order.ceiling - view.cost) * share);
  },
};

// Wall: only takes small orders with fat ceilings.
export const wallBot = {
  id: 'wall',
  name: 'Wall',
  blurb: 'Only small orders with a fat ceiling, at a high price.',
  bid(view) {
    if (view.order.size > 2 || view.order.ceiling - view.cost < 8) return null;
    return clampBid(view, view.cost + (view.order.ceiling - view.cost) * 0.85);
  },
};

export const BUILTIN_BOTS = [sprintBot, margeBot, taktikV1Bot, taktikV2Bot, zufallBot, wallBot];

export function botById(id) {
  return BUILTIN_BOTS.find((bot) => bot.id === id) || BUILTIN_BOTS[0];
}
