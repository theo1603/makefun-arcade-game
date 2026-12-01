// Emberwisp — game: the state machine and the update loop. Phases:
// menu → playing → (paused) → dying → over → playing again.
// Scoring pays for risk: kills chain a combo, dew feeds it, and a
// sunpetal is worth grabbing only if you dare cross the field for it.

import { ARENA, COLOURS, PLAYER, SCORING, wavePlan } from './config.js';
import { makeRng, randomRange } from './random.js';
import {
  circlesTouch, makePlayer, spawnBolt, spawnEnemy, spawnGloomOrb, spawnParticles,
  spawnPickup, tryDash, updateBolt, updateEnemy, updateGloomOrb, updateParticle,
  updatePickup, updatePlayer,
} from './entities.js';
import { buildWaveQueue, spawnPosition } from './waves.js';

export function makeStars(rng) {
  const stars = [];
  const colours = ['#ffffff', '#bfe8ff', '#ffd166', '#ffb3d9'];
  for (let i = 0; i < 130; i++) {
    stars.push({
      x: rng() * ARENA.width,
      y: rng() * ARENA.height,
      size: 0.6 + rng() * 1.6,
      alpha: 0.3 + rng() * 0.6,
      twinkle: 0.5 + rng() * 2,
      phase: rng() * Math.PI * 2,
      colour: colours[Math.floor(rng() * colours.length)],
    });
  }
  return stars;
}

export function newGameState(seed) {
  const rng = makeRng(seed);
  return {
    phase: 'menu', // menu | playing | paused | dying | over
    rng,
    stars: makeStars(rng),
    player: makePlayer(),
    enemies: [],
    bolts: [],
    orbs: [],
    pickups: [],
    particles: [],
    floaters: [],
    score: 0,
    best: 0,
    lives: PLAYER.maxLives,
    wave: 1,
    kills: 0,
    dewCollected: 0,
    combo: 1,
    comboTimer: 0,
    bestCombo: 1,
    waveQueue: [],
    waveTime: 0,
    bannerTime: 0,
    dyingTime: 0,
    time: 0,
    shake: 0,
    sounds: null,
  };
}

export function startGame(state, sounds) {
  state.sounds = sounds;
  state.player = makePlayer();
  state.enemies = [];
  state.bolts = [];
  state.orbs = [];
  state.pickups = [];
  state.particles = [];
  state.floaters = [];
  state.score = 0;
  state.lives = PLAYER.maxLives;
  state.wave = 1;
  state.kills = 0;
  state.dewCollected = 0;
  state.combo = 1;
  state.comboTimer = 0;
  state.bestCombo = 1;
  state.dyingTime = 0;
  state.shake = 0;
  startWave(state);
  state.phase = 'playing';
  sounds.startMusic();
  sounds.waveStart();
}

export function startWave(state) {
  state.waveQueue = buildWaveQueue(state.wave, state.rng);
  state.waveTime = 0;
  state.bannerTime = 2.2;
}

function addScore(state, base, x, y, label) {
  const points = base * state.combo;
  state.score += points;
  state.floaters.push({
    x, y,
    text: `+${points}${label ? ` ${label}` : ''}`,
    colour: COLOURS.sunpetal,
    size: 18,
    life: 0.9,
    maxLife: 0.9,
  });
}

function raiseCombo(state) {
  state.combo = Math.min(SCORING.comboMax, state.combo + 1);
  state.comboTimer = SCORING.comboWindowSeconds;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
}

function killEnemy(state, enemy) {
  enemy.dead = true;
  state.kills++;
  raiseCombo(state);
  const base = SCORING[enemy.kind] ?? 10;
  addScore(state, base, enemy.x, enemy.y, enemy.kind === 'gloomheart' ? 'GLOOMHEART!' : '');
  spawnParticles(state.particles, enemy.x, enemy.y, COLOURS[enemy.kind] || COLOURS.drifter, enemy.kind === 'gloomheart' ? 60 : 22, enemy.kind === 'gloomheart' ? 320 : 220);
  state.sounds.explode(enemy.kind === 'gloomheart');
  // Gloom drops dew; a big one drops a sunpetal too.
  const dewCount = enemy.kind === 'gloomheart' ? 6 : enemy.kind === 'weaver' ? 2 : 1;
  for (let i = 0; i < dewCount; i++) {
    state.pickups.push(spawnPickup('dew', enemy.x + randomRange(state.rng, -30, 30), enemy.y + randomRange(state.rng, -20, 20), state.rng));
  }
  if (enemy.kind === 'gloomheart' || state.rng() < 0.06) {
    state.pickups.push(spawnPickup('sunpetal', enemy.x, enemy.y - 20, state.rng));
  }
}

function hurtPlayer(state) {
  const player = state.player;
  if (player.invulnerable > 0 || state.phase !== 'playing') return;
  state.lives--;
  state.combo = 1;
  state.comboTimer = 0;
  state.shake = 0.45;
  spawnParticles(state.particles, player.x, player.y, COLOURS.playerGlow, 40, 300);
  state.sounds.hurt();
  if (state.lives <= 0) {
    state.phase = 'dying';
    state.dyingTime = 1.1;
    spawnParticles(state.particles, player.x, player.y, COLOURS.player, 90, 420, 1.1);
    spawnParticles(state.particles, player.x, player.y, COLOURS.danger, 50, 300, 1.1);
    state.sounds.explode(true);
    state.sounds.stopMusic();
  } else {
    player.invulnerable = PLAYER.invulnerableSeconds;
    player.x = ARENA.width / 2;
    player.y = ARENA.height - 110;
    player.trail = [];
  }
}

function updatePlaying(state, input, dt) {
  const player = state.player;
  const sounds = state.sounds;

  if (input.wasPressed('Space')) tryDash(player, sounds);
  updatePlayer(player, input, dt, state.rng);

  // Firing: hold the mouse button (or hold Z) to shoot at the aim point.
  const firing = input.firing || input.keys.has('KeyZ');
  if (firing && player.fireCooldown <= 0) {
    player.fireCooldown = PLAYER.fireInterval;
    state.bolts.push(spawnBolt(player));
    sounds.shoot();
  }

  // Drain the wave's spawn queue.
  state.waveTime += dt;
  while (state.waveQueue.length > 0 && state.waveQueue[0].at <= state.waveTime) {
    const event = state.waveQueue.shift();
    const position = spawnPosition(event, state.rng);
    state.enemies.push(spawnEnemy(event.kind, state.rng, state.wave, position.x, position.y));
  }

  for (const enemy of state.enemies) updateEnemy(enemy, player, dt, state.time, state.orbs);
  for (const bolt of state.bolts) updateBolt(bolt, dt);
  for (const orb of state.orbs) updateGloomOrb(orb, dt);
  for (const pickup of state.pickups) updatePickup(pickup, dt, state.time);
  for (const particle of state.particles) updateParticle(particle, dt);
  for (const floater of state.floaters) {
    floater.y -= 34 * dt;
    floater.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);

  // Bolts vs enemies.
  for (const bolt of state.bolts) {
    if (bolt.dead) continue;
    for (const enemy of state.enemies) {
      if (enemy.dead) continue;
      if (circlesTouch(bolt, enemy)) {
        bolt.dead = true;
        enemy.health--;
        enemy.flash = 0.12;
        spawnParticles(state.particles, bolt.x, bolt.y, COLOURS.bolt, 5, 140, 0.35);
        if (enemy.health <= 0) killEnemy(state, enemy);
        break;
      }
    }
  }

  // Enemies vs player: a touch costs a life, and the creature burns too.
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    if (circlesTouch(player, enemy) && player.invulnerable <= 0) {
      if (enemy.kind !== 'gloomheart') {
        enemy.health = 0;
        killEnemy(state, enemy);
      }
      hurtPlayer(state);
      break;
    }
  }

  // Gloom orbs vs player.
  for (const orb of state.orbs) {
    if (orb.dead) continue;
    if (circlesTouch(player, orb)) {
      orb.dead = true;
      hurtPlayer(state);
      break;
    }
  }

  // Pickups vs player.
  for (const pickup of state.pickups) {
    if (pickup.dead) continue;
    if (circlesTouch(player, pickup)) {
      pickup.dead = true;
      if (pickup.kind === 'dew') {
        state.dewCollected++;
        raiseCombo(state);
        addScore(state, SCORING.dew, pickup.x, pickup.y, '');
        state.sounds.pickup(state.combo);
        spawnParticles(state.particles, pickup.x, pickup.y, COLOURS.dew, 8, 120, 0.4);
      } else {
        addScore(state, SCORING.sunpetal, pickup.x, pickup.y, 'SUNPETAL!');
        state.sounds.sunpetal();
        spawnParticles(state.particles, pickup.x, pickup.y, COLOURS.sunpetal, 24, 200, 0.7);
      }
    }
  }

  // Combo decays when the chain goes quiet.
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 1;
  }

  state.enemies = state.enemies.filter((e) => !e.dead);
  state.bolts = state.bolts.filter((b) => !b.dead);
  state.orbs = state.orbs.filter((o) => !o.dead);
  state.pickups = state.pickups.filter((p) => !p.dead);
  state.particles = state.particles.filter((p) => !p.dead);

  // Wave clear: queue empty and field empty of hostiles.
  if (state.waveQueue.length === 0 && state.enemies.length === 0 && state.phase === 'playing') {
    const bonus = SCORING.waveClearBonus * state.wave;
    state.score += bonus;
    state.floaters.push({
      x: ARENA.width / 2, y: ARENA.height / 2 - 90,
      text: `WAVE CLEAR  +${bonus}`,
      colour: COLOURS.sunpetal, size: 26, life: 1.4, maxLife: 1.4,
    });
    state.wave++;
    startWave(state);
    sounds.waveStart();
  }
  void wavePlan;
  void spawnGloomOrb;
}

export function updateGame(state, input, dt) {
  state.time += dt;
  if (state.bannerTime > 0) state.bannerTime -= dt;
  if (state.shake > 0) state.shake -= dt;

  if (state.phase === 'menu') {
    if (input.wasPressed('Enter') || input.wasPressed('Space') || input.wasClicked()) {
      state.sounds.unlock();
      startGame(state, state.sounds);
    }
    return;
  }
  if (state.phase === 'playing') {
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      state.phase = 'paused';
      state.sounds.stopMusic();
      return;
    }
    updatePlaying(state, input, dt);
    return;
  }
  if (state.phase === 'paused') {
    if (input.wasPressed('KeyP') || input.wasPressed('Escape') || input.wasPressed('Enter')) {
      state.phase = 'playing';
      state.sounds.startMusic();
    }
    return;
  }
  if (state.phase === 'dying') {
    for (const particle of state.particles) updateParticle(particle, dt);
    state.particles = state.particles.filter((p) => !p.dead);
    state.dyingTime -= dt;
    if (state.dyingTime <= 0) {
      state.phase = 'over';
      state.best = Math.max(state.best, state.score);
      state.sounds.gameOver();
    }
    return;
  }
  if (state.phase === 'over') {
    for (const particle of state.particles) updateParticle(particle, dt);
    state.particles = state.particles.filter((p) => !p.dead);
    if (input.wasPressed('Enter') || input.wasPressed('Space') || input.wasClicked()) {
      state.sounds.unlock();
      startGame(state, state.sounds);
    }
  }
}
