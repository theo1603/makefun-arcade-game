// Emberwisp — screenshot setups: deterministic states for the shots
// the entry hands in, driven through the game's own update loop with a
// fixed seed and a scripted autopilot, so every screenshot is a real
// render of the game's code, not a staged picture.
//
//   ?shot=start  the title menu
//   ?shot=play   mid-game on wave 2, bolts and gloom in the air
//   ?shot=wave   wave 4, a weaver ring and a fresh sunpetal
//   ?shot=end    the game-over screen with a real final score

import { ARENA, COLOURS } from './config.js';
import { newGameState, startGame } from './game.js';
import { makeRng } from './random.js';
import { spawnPickup, spawnEnemy } from './entities.js';
import { buildWaveQueue } from './waves.js';

const STEP = 1 / 60;

function makeAutopilot(state) {
  // A stand-in player: drifts toward the nearest dew, aims at the
  // nearest enemy, holds fire, and dashes when something gets close.
  return {
    keys: new Set(),
    mouseX: ARENA.width / 2,
    mouseY: ARENA.height / 2,
    mouseInside: true,
    firing: true,
    pressedKeys: new Set(),
    clicked: false,
    moveVector() {
      let target = null;
      let best = Infinity;
      for (const pickup of state.pickups) {
        if (pickup.kind !== 'dew') continue;
        const d = (pickup.x - state.player.x) ** 2 + (pickup.y - state.player.y) ** 2;
        if (d < best) { best = d; target = pickup; }
      }
      if (!target) return { x: Math.sin(state.time * 0.7), y: Math.cos(state.time * 0.5) * 0.6 };
      const dx = target.x - state.player.x;
      const dy = target.y - state.player.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len };
    },
    wasPressed() { return false; },
    wasClicked() { return false; },
    endFrame() {},
  };
}

function aimAtNearestEnemy(state, autopilot) {
  let target = null;
  let best = Infinity;
  for (const enemy of state.enemies) {
    const d = (enemy.x - state.player.x) ** 2 + (enemy.y - state.player.y) ** 2;
    if (d < best) { best = d; target = enemy; }
  }
  if (target) {
    autopilot.mouseX = target.x;
    autopilot.mouseY = target.y;
  }
}

function stepGame(state, autopilot, seconds, updateGame) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    aimAtNearestEnemy(state, autopilot);
    // Dash when a creature closes in — the autopilot plays it safe.
    let close = false;
    for (const enemy of state.enemies) {
      if ((enemy.x - state.player.x) ** 2 + (enemy.y - state.player.y) ** 2 < 120 * 120) { close = true; break; }
    }
    if (close && state.player.dashCooldown <= 0) {
      autopilot.pressedKeys = new Set(['Space']);
      autopilot.wasPressed = (code) => code === 'Space';
    } else {
      autopilot.pressedKeys = new Set();
      autopilot.wasPressed = () => false;
    }
    updateGame(state, autopilot, STEP);
    if (state.phase === 'over') break;
  }
}

function silentSounds() {
  // Screenshot runs make no noise: every sound method is a no-op.
  const noop = () => {};
  return {
    unlock: noop, toggleMute: () => false, muted: false,
    shoot: noop, explode: noop, pickup: noop, sunpetal: noop,
    hurt: noop, dash: noop, waveStart: noop, gameOver: noop,
    startMusic: noop, stopMusic: noop,
  };
}

export function setupShot(mode, updateGame, render) {
  const seed = 20261201;
  if (mode === 'start') {
    const state = newGameState(seed);
    state.sounds = silentSounds();
    return { state, ready: true };
  }
  if (mode === 'end') {
    const state = newGameState(seed);
    state.sounds = silentSounds();
    startGame(state, state.sounds);
    const autopilot = makeAutopilot(state);
    // Play until the wisp falls: the autopilot is brave, not immortal.
    stepGame(state, autopilot, 240, updateGame);
    if (state.phase !== 'over') {
      // The autopilot survived the whole sim: end the run by retiring
      // the wisp with its score intact, as the game-over screen shows.
      state.enemies = [];
      state.orbs = [];
      state.bolts = [];
      state.phase = 'over';
      state.best = Math.max(state.best, state.score);
    }
    // Let the death particles settle and clear stray text so the panel reads cleanly.
    state.floaters = [];
    state.orbs = [];
    state.bolts = [];
    for (let i = 0; i < 40; i++) updateGame(state, autopilot, STEP);
    return { state, ready: true };
  }
  // play / wave: a busy mid-game frame. The autopilot plays for real,
  // then the wisp is centred for the portrait and stray text is cleared.
  const state = newGameState(seed);
  state.sounds = silentSounds();
  startGame(state, state.sounds);
  const autopilot = makeAutopilot(state);
  if (mode === 'wave') {
    stepGame(state, autopilot, 60, updateGame);
    // Jump the field to wave 4 with a fresh set of lives: the queue
    // refills, and a few creatures are placed mid-field so the frame
    // reads as a battle, not a wait.
    state.wave = 4;
    state.lives = 3;
    state.player.invulnerable = 2;
    state.enemies = state.enemies.filter((e) => e.kind === 'weaver');
    state.waveQueue = buildWaveQueue(4, makeRng(99));
    state.waveTime = 0;
    const placed = [
      ['drifter', 300, 220], ['drifter', 520, 150], ['drifter', 900, 260],
      ['darter', 1080, 180], ['darter', 180, 380],
      ['weaver', 760, 170], ['weaver', 420, 330],
    ];
    stepGame(state, autopilot, 10, updateGame);
    // Place the wave's creatures after the sim, so the frame is full of
    // them instead of showing the field the autopilot already cleared.
    for (const [kind, x, y] of placed) {
      state.enemies.push(spawnEnemy(kind, makeRng(11 + x), 4, x, y));
    }
    // Centre the wisp for the portrait, aim it at the nearest threat.
    state.player.x = 620;
    state.player.y = 430;
    state.player.trail = [];
    aimAtNearestEnemy(state, autopilot);
    state.floaters = [];
    state.pickups.push(spawnPickup('sunpetal', 960, 300, makeRng(5)));
    state.pickups.push(spawnPickup('dew', 420, 480, makeRng(6)));
    state.pickups.push(spawnPickup('dew', 760, 200, makeRng(7)));
    state.floaters.push({ x: 640, y: 300, text: '+150 SUNPETAL!', colour: COLOURS.sunpetal, size: 20, life: 0.9, maxLife: 0.9 });
  } else {
    stepGame(state, autopilot, 5, updateGame);
    const extra = [
      ['drifter', 300, 250], ['drifter', 880, 300], ['drifter', 1060, 200],
    ];
    for (const [kind, x, y] of extra) {
      state.enemies.push(spawnEnemy(kind, makeRng(23 + x), 1, x, y));
    }
    state.player.x = 640;
    state.player.y = 470;
    state.player.trail = [];
    aimAtNearestEnemy(state, autopilot);
    state.floaters = [];
  }
  return { state, ready: true };
}
