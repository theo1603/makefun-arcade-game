// Emberwisp — waves: how each wave's creatures arrive. A wave is a
// queue of spawn events (kind, delay, formation); game.js drains the
// queue while the wave runs, and the wave ends when the queue is empty
// and nothing hostile is left on screen.

import { ARENA, wavePlan } from './config.js';
import { randomRange } from './random.js';

export function buildWaveQueue(wave, rng) {
  const plan = wavePlan(wave);
  const queue = [];
  let t = 0.4;
  const push = (kind, count, gap, formation) => {
    for (let i = 0; i < count; i++) {
      queue.push({ at: t, kind, formation, index: i, total: count });
      t += gap;
    }
  };
  push('drifter', plan.drifters, Math.max(0.35, 1.1 - wave * 0.06), 'line');
  if (plan.darters > 0) push('darter', plan.darters, 0.9, 'flank');
  if (plan.weavers > 0) push('weaver', plan.weavers, 1.4, 'arc');
  if (plan.gloomheart > 0) queue.push({ at: t + 1.2, kind: 'gloomheart', formation: 'centre', index: 0, total: 1 });
  return queue;
}

// Where a queued creature enters, by formation and its index in the group.
export function spawnPosition(event, rng) {
  const { formation, index, total } = event;
  if (formation === 'line') {
    const spacing = ARENA.width / (total + 1);
    return { x: spacing * (index + 1) + randomRange(rng, -24, 24), y: randomRange(rng, -80, -30) };
  }
  if (formation === 'flank') {
    const side = index % 2 === 0 ? 'left' : 'right';
    return { x: side === 'left' ? randomRange(rng, 40, 220) : randomRange(rng, ARENA.width - 220, ARENA.width - 40), y: randomRange(rng, -70, -30) };
  }
  if (formation === 'arc') {
    const centre = ARENA.width / 2 + (index - (total - 1) / 2) * 150;
    return { x: centre, y: -40 - index * 46 };
  }
  return { x: ARENA.width / 2, y: -70 }; // centre (gloomheart)
}
