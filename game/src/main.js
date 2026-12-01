// Emberwisp — bootstrap: canvas setup, the frame loop, and the
// deterministic screenshot modes (?shot=start|play|wave|end).
// The live game runs on requestAnimationFrame; a shot mode steps the
// same update code on a fixed clock and renders once, so the picture
// it takes is the game itself, frozen mid-play.

import { ARENA } from './config.js';
import { InputState } from './input.js';
import { SoundBank } from './audio.js';
import { newGameState, updateGame } from './game.js';
import { drawWorld } from './render.js';
import { setupShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / ARENA.width, window.innerHeight / ARENA.height);
  canvas.style.width = `${Math.floor(ARENA.width * scale)}px`;
  canvas.style.height = `${Math.floor(ARENA.height * scale)}px`;
}

function announce(state) {
  const text =
    state.phase === 'menu'
      ? 'Emberwisp. Press Enter to play.'
      : state.phase === 'over'
        ? `Game over. Final score ${state.score}, wave ${state.wave}.`
        : `Score ${state.score}, wave ${state.wave}, ${state.lives} lives.`;
  if (statusLine.textContent !== text) statusLine.textContent = text;
}

function renderFrame(state) {
  ctx.save();
  ctx.clearRect(0, 0, ARENA.width, ARENA.height);
  if (state.shake > 0) {
    const magnitude = state.shake * 14;
    ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
  }
  drawWorld(ctx, state, state.time);
  ctx.restore();
}

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');

if (shotMode) {
  // Screenshot mode: no animation loop, one deterministic frame.
  fitCanvas();
  const { state } = setupShot(shotMode, updateGame, drawWorld);
  renderFrame(state);
  announce(state);
  document.title = `Emberwisp — ${shotMode}`;
  window.__emberwispShotReady = true;
} else {
  const sounds = new SoundBank();
  const state = newGameState((Date.now() % 2147483647) || 1);
  state.sounds = sounds;
  const input = new InputState(canvas);
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  // The first gesture unlocks audio (browsers require it) and starts play.
  const unlockOnGesture = () => sounds.unlock();
  window.addEventListener('pointerdown', unlockOnGesture, { once: true });
  window.addEventListener('keydown', unlockOnGesture, { once: true });

  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (input.wasPressed('KeyM')) {
      const muted = sounds.toggleMute();
      void muted;
    }
    updateGame(state, input, dt);
    renderFrame(state);
    announce(state);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
