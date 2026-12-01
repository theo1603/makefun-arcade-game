// Emberwisp — entities: the wisp, the gloom creatures, bolts, orbs,
// pickups and particles. Each kind knows how to move, how it is drawn
// and what happens when it is hit; game.js owns collisions and scoring.

import { ARENA, COLOURS, PLAYER, enemyHealth, enemySpeed } from './config.js';
import { clamp, distanceSquared, randomRange } from './random.js';

export function makePlayer() {
  return {
    x: ARENA.width / 2,
    y: ARENA.height - 110,
    vx: 0,
    vy: 0,
    radius: PLAYER.radius,
    aimAngle: -Math.PI / 2,
    fireCooldown: 0,
    dashTime: 0,
    dashCooldown: 0,
    invulnerable: 0,
    trail: [],
  };
}

export function spawnEnemy(kind, rng, wave, x = null, y = null) {
  const margin = 30;
  const enemy = {
    kind,
    x: x ?? randomRange(rng, margin, ARENA.width - margin),
    y: y ?? randomRange(rng, -90, -30),
    radius: kind === 'gloomheart' ? 52 : kind === 'weaver' ? 24 : kind === 'darter' ? 18 : 20,
    health: enemyHealth(kind, wave),
    maxHealth: enemyHealth(kind, wave),
    speed: enemySpeed(kind, wave),
    angle: 0,
    stateTime: randomRange(rng, 0, 1.5),
    fireCooldown: randomRange(rng, 1.2, 2.4),
    swayPhase: rng() * Math.PI * 2,
    flash: 0,
    dead: false,
  };
  return enemy;
}

export function spawnBolt(player) {
  const muzzle = player.radius + 10;
  return {
    x: player.x + Math.cos(player.aimAngle) * muzzle,
    y: player.y + Math.sin(player.aimAngle) * muzzle,
    vx: Math.cos(player.aimAngle) * PLAYER.boltSpeed,
    vy: Math.sin(player.aimAngle) * PLAYER.boltSpeed,
    radius: 5,
    life: 1.2,
    dead: false,
  };
}

export function spawnGloomOrb(enemy, angle) {
  return {
    x: enemy.x,
    y: enemy.y,
    vx: Math.cos(angle) * 150,
    vy: Math.sin(angle) * 150,
    radius: 8,
    life: 6,
    dead: false,
  };
}

export function spawnPickup(kind, x, y, rng) {
  return {
    kind, // 'dew' or 'sunpetal'
    x: clamp(x, 24, ARENA.width - 24),
    y: clamp(y, 24, ARENA.height - 24),
    vx: randomRange(rng, -24, 24),
    vy: randomRange(rng, -10, 30),
    radius: kind === 'sunpetal' ? 14 : 9,
    bobPhase: rng() * Math.PI * 2,
    life: kind === 'sunpetal' ? 9 : 12,
    dead: false,
  };
}

export function spawnParticles(list, x, y, colour, count, speed, life = 0.6) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const power = speed * (0.3 + Math.random() * 0.7);
    list.push({
      x, y,
      vx: Math.cos(angle) * power,
      vy: Math.sin(angle) * power,
      radius: 1.5 + Math.random() * 3.5,
      colour,
      life: life * (0.6 + Math.random() * 0.6),
      maxLife: life,
      dead: false,
    });
  }
}

export function updatePlayer(player, input, dt, rng) {
  const move = input.moveVector();
  const dashing = player.dashTime > 0;
  const speed = dashing ? PLAYER.dashSpeed : PLAYER.speed;
  player.vx = move.x * speed;
  player.vy = move.y * speed;
  player.x = clamp(player.x + player.vx * dt, player.radius, ARENA.width - player.radius);
  player.y = clamp(player.y + player.vy * dt, player.radius, ARENA.height - player.radius);
  if (input.mouseInside) {
    player.aimAngle = Math.atan2(input.mouseY - player.y, input.mouseX - player.x);
  } else if (move.x !== 0 || move.y !== 0) {
    player.aimAngle = Math.atan2(move.y, move.x);
  }
  if (player.dashTime > 0) player.dashTime -= dt;
  if (player.dashCooldown > 0) player.dashCooldown -= dt;
  if (player.invulnerable > 0) player.invulnerable -= dt;
  if (player.fireCooldown > 0) player.fireCooldown -= dt;
  player.trail.unshift({ x: player.x, y: player.y });
  if (player.trail.length > 14) player.trail.pop();
  return dashing;
}

export function tryDash(player, sounds) {
  if (player.dashCooldown > 0 || player.dashTime > 0) return false;
  player.dashTime = PLAYER.dashSeconds;
  player.dashCooldown = PLAYER.dashCooldown;
  player.invulnerable = Math.max(player.invulnerable, PLAYER.dashSeconds + 0.08);
  sounds.dash();
  return true;
}

// One enemy's movement for a frame. Darter telegraphs, then charges;
// Weaver drifts sideways and shoots; Gloomheart sinks slowly and
// fires rings; Drifter sways down the screen.
export function updateEnemy(enemy, player, dt, time, orbs) {
  enemy.stateTime += dt;
  if (enemy.flash > 0) enemy.flash -= dt;
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (enemy.kind === 'drifter') {
    enemy.y += enemy.speed * dt;
    enemy.x += Math.sin(time * 1.6 + enemy.swayPhase) * 46 * dt;
    if (enemy.y > ARENA.height + 40) enemy.y = -30;
  } else if (enemy.kind === 'darter') {
    if (enemy.stateTime < 0.9) {
      // Telegraph: hover and tremble before the charge.
      enemy.x += Math.sin(time * 22) * 3 * dt * 10;
      enemy.y += enemy.speed * 0.25 * dt;
    } else if (enemy.stateTime < 1.5) {
      enemy.x += (dx / dist) * enemy.speed * 2.6 * dt;
      enemy.y += (dy / dist) * enemy.speed * 2.6 * dt;
    } else {
      enemy.stateTime = 0;
    }
  } else if (enemy.kind === 'weaver') {
    enemy.y += enemy.speed * 0.55 * dt;
    enemy.x += Math.cos(time * 1.1 + enemy.swayPhase) * 70 * dt;
    enemy.x = clamp(enemy.x, enemy.radius, ARENA.width - enemy.radius);
    enemy.fireCooldown -= dt;
    if (enemy.fireCooldown <= 0 && enemy.y > 0 && enemy.y < ARENA.height * 0.7) {
      enemy.fireCooldown = 2.1 + Math.random() * 0.8;
      const baseAngle = Math.atan2(dy, dx);
      orbs.push(spawnGloomOrb(enemy, baseAngle - 0.18));
      orbs.push(spawnGloomOrb(enemy, baseAngle));
      orbs.push(spawnGloomOrb(enemy, baseAngle + 0.18));
    }
    if (enemy.y > ARENA.height + 40) enemy.y = -30;
  } else if (enemy.kind === 'gloomheart') {
    enemy.y += enemy.speed * 0.4 * dt;
    if (enemy.y > 170) enemy.y = 170;
    enemy.x += Math.sin(time * 0.7 + enemy.swayPhase) * 40 * dt;
    enemy.fireCooldown -= dt;
    if (enemy.fireCooldown <= 0) {
      enemy.fireCooldown = 2.6;
      for (let i = 0; i < 10; i++) {
        orbs.push(spawnGloomOrb(enemy, (i / 10) * Math.PI * 2 + time));
      }
    }
  }
  enemy.angle += dt * 1.5;
}

export function updateBolt(bolt, dt) {
  bolt.x += bolt.vx * dt;
  bolt.y += bolt.vy * dt;
  bolt.life -= dt;
  if (bolt.life <= 0 || bolt.x < -20 || bolt.x > ARENA.width + 20 || bolt.y < -20 || bolt.y > ARENA.height + 20) bolt.dead = true;
}

export function updateGloomOrb(orb, dt) {
  orb.x += orb.vx * dt;
  orb.y += orb.vy * dt;
  orb.life -= dt;
  if (orb.life <= 0 || orb.x < -20 || orb.x > ARENA.width + 20 || orb.y < -20 || orb.y > ARENA.height + 20) orb.dead = true;
}

export function updatePickup(pickup, dt, time) {
  pickup.x += pickup.vx * dt;
  pickup.y += pickup.vy * dt;
  pickup.vx *= 0.98;
  pickup.vy *= 0.98;
  pickup.life -= dt;
  if (pickup.life <= 0) pickup.dead = true;
  pickup.x = clamp(pickup.x, pickup.radius, ARENA.width - pickup.radius);
  pickup.y = clamp(pickup.y, pickup.radius, ARENA.height - pickup.radius);
  void time;
}

export function updateParticle(particle, dt) {
  particle.x += particle.vx * dt;
  particle.y += particle.vy * dt;
  particle.vx *= 0.985;
  particle.vy *= 0.985;
  particle.life -= dt;
  if (particle.life <= 0) particle.dead = true;
}

export function circlesTouch(a, b) {
  const radii = a.radius + b.radius;
  return distanceSquared(a.x, a.y, b.x, b.y) < radii * radii;
}
