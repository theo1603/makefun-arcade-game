// Emberwisp — render: everything the player sees, drawn on one canvas.
// The HUD (score top centre, wave top left, lives top right) is part of
// the canvas, so it is in every screenshot exactly as the player sees it.

import { ARENA, COLOURS, PLAYER, SCORING } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glowCircle(ctx, x, y, radius, colour, alpha = 1) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function drawBackground(ctx, stars, time) {
  const gradient = ctx.createLinearGradient(0, 0, 0, ARENA.height);
  gradient.addColorStop(0, COLOURS.backgroundTop);
  gradient.addColorStop(1, COLOURS.backgroundBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, ARENA.width, ARENA.height);

  // Slow nebula blobs drifting across the garden.
  glowCircle(ctx, 300 + Math.sin(time * 0.05) * 40, 180, 260, COLOURS.nebulaB, 0.5);
  glowCircle(ctx, 980 + Math.cos(time * 0.04) * 50, 480, 300, COLOURS.nebulaA, 0.45);
  glowCircle(ctx, 640, 620 + Math.sin(time * 0.06) * 24, 240, COLOURS.nebulaC, 0.4);

  // Faint grid so motion reads at a glance.
  ctx.strokeStyle = COLOURS.grid;
  ctx.lineWidth = 1;
  for (let x = 80; x < ARENA.width; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, ARENA.height);
    ctx.stroke();
  }
  for (let y = 80; y < ARENA.height; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(ARENA.width, y);
    ctx.stroke();
  }

  // Twinkling starfield.
  for (const star of stars) {
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * star.twinkle + star.phase));
    ctx.globalAlpha = twinkle * star.alpha;
    ctx.fillStyle = star.colour;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWisp(ctx, player, time) {
  const blink = player.invulnerable > 0 && Math.floor(time * 14) % 2 === 0;
  if (blink) return;
  // Tail: the last few positions, fading.
  player.trail.forEach((point, i) => {
    const alpha = (1 - i / player.trail.length) * 0.35;
    glowCircle(ctx, point.x, point.y, player.radius * (1 - i / player.trail.length) * 0.9 + 4, COLOURS.playerGlow, alpha);
  });
  glowCircle(ctx, player.x, player.y, player.radius * 3.2, COLOURS.playerGlow, 0.55);
  // Body: a bright ember with two wing petals.
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.aimAngle);
  ctx.fillStyle = COLOURS.player;
  ctx.beginPath();
  ctx.ellipse(0, 0, player.radius + 6, player.radius * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLOURS.playerCore;
  ctx.beginPath();
  ctx.arc(2, 0, player.radius * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1030';
  ctx.beginPath();
  ctx.arc(6, -3, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Aim tick.
  ctx.strokeStyle = COLOURS.bolt;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(player.radius + 4, 0);
  ctx.lineTo(player.radius + 14, 0);
  ctx.stroke();
  ctx.restore();
  // Dash readiness ring.
  if (player.dashCooldown <= 0) {
    ctx.strokeStyle = 'rgba(125, 249, 255, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 12, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawEnemy(ctx, enemy, time) {
  const flash = enemy.flash > 0;
  const colour = flash ? '#ffffff' : COLOURS[enemy.kind] || COLOURS.drifter;
  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  glowCircle(ctx, 0, 0, enemy.radius * 2.4, colour, 0.5);
  if (enemy.kind === 'drifter') {
    // A bobbing violet spore with stubby arms.
    ctx.rotate(Math.sin(time * 2 + enemy.swayPhase) * 0.3);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1050';
    ctx.beginPath();
    ctx.arc(-6, -4, 3.5, 0, Math.PI * 2);
    ctx.arc(7, -4, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-enemy.radius, 6);
    ctx.lineTo(-enemy.radius - 8, 14);
    ctx.moveTo(enemy.radius, 6);
    ctx.lineTo(enemy.radius + 8, 14);
    ctx.stroke();
  } else if (enemy.kind === 'darter') {
    // An orange shard; it flashes white while it telegraphs a charge.
    const telegraph = enemy.stateTime < 0.9;
    ctx.rotate(enemy.angle * 0.4);
    ctx.fillStyle = telegraph && Math.floor(time * 12) % 2 === 0 ? '#ffffff' : colour;
    ctx.beginPath();
    ctx.moveTo(enemy.radius + 8, 0);
    ctx.lineTo(-enemy.radius, enemy.radius * 0.8);
    ctx.lineTo(-enemy.radius * 0.5, 0);
    ctx.lineTo(-enemy.radius, -enemy.radius * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a1500';
    ctx.beginPath();
    ctx.arc(4, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (enemy.kind === 'weaver') {
    // A pink bloom that spins and spits gloom.
    ctx.rotate(enemy.angle);
    ctx.fillStyle = colour;
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.ellipse(enemy.radius * 0.75, 0, enemy.radius * 0.55, enemy.radius * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#4d0a2e';
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Gloomheart: a big pulsing heart of the gloom, ringed with thorns.
    const pulse = 1 + Math.sin(time * 3) * 0.06;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff9db4';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + time * 0.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * enemy.radius * 0.85, Math.sin(a) * enemy.radius * 0.85);
      ctx.lineTo(Math.cos(a) * (enemy.radius + 14), Math.sin(a) * (enemy.radius + 14));
      ctx.stroke();
    }
    ctx.fillStyle = '#3d0218';
    ctx.beginPath();
    ctx.arc(-14, -8, 7, 0, Math.PI * 2);
    ctx.arc(14, -8, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-12, -10, 2.4, 0, Math.PI * 2);
    ctx.arc(16, -10, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Health bar over anything tougher than one hit.
  if (enemy.maxHealth > 1) {
    const width = enemy.radius * 2;
    const ratio = Math.max(0, enemy.health / enemy.maxHealth);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(enemy.x - width / 2, enemy.y - enemy.radius - 14, width, 5);
    ctx.fillStyle = COLOURS.danger;
    ctx.fillRect(enemy.x - width / 2, enemy.y - enemy.radius - 14, width * ratio, 5);
  }
}

function drawBolt(ctx, bolt) {
  ctx.save();
  ctx.translate(bolt.x, bolt.y);
  ctx.rotate(Math.atan2(bolt.vy, bolt.vx));
  ctx.strokeStyle = COLOURS.bolt;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(8, 0);
  ctx.stroke();
  ctx.strokeStyle = COLOURS.boltCore;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(8, 0);
  ctx.stroke();
  ctx.restore();
}

function drawGloomOrb(ctx, orb, time) {
  const pulse = 1 + Math.sin(time * 6 + orb.x) * 0.15;
  glowCircle(ctx, orb.x, orb.y, orb.radius * 2.6 * pulse, COLOURS.gloomOrb, 0.6);
  ctx.fillStyle = COLOURS.gloomOrb;
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, orb.radius * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a0a44';
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, orb.radius * 0.45 * pulse, 0, Math.PI * 2);
  ctx.fill();
}

function drawPickup(ctx, pickup, time) {
  const bob = Math.sin(time * 3 + pickup.bobPhase) * 3;
  const fade = pickup.life < 3 ? (Math.floor(time * 6) % 2 === 0 ? 0.4 : 1) : 1;
  ctx.globalAlpha = fade;
  if (pickup.kind === 'dew') {
    glowCircle(ctx, pickup.x, pickup.y + bob, 22, COLOURS.dew, 0.7);
    ctx.fillStyle = COLOURS.dew;
    ctx.beginPath();
    ctx.arc(pickup.x, pickup.y + bob, pickup.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eaffff';
    ctx.beginPath();
    ctx.arc(pickup.x - 3, pickup.y + bob - 3, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    glowCircle(ctx, pickup.x, pickup.y + bob, 44, COLOURS.sunpetal, 0.8);
    ctx.fillStyle = COLOURS.sunpetal;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + time;
      ctx.beginPath();
      ctx.ellipse(pickup.x + Math.cos(a) * 11, pickup.y + bob + Math.sin(a) * 11, 7, 4, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(pickup.x, pickup.y + bob, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloatingTexts(ctx, texts) {
  ctx.textAlign = 'center';
  for (const text of texts) {
    ctx.globalAlpha = Math.max(0, text.life / text.maxLife);
    ctx.font = `bold ${text.size}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = text.colour;
    ctx.fillText(text.text, text.x, text.y);
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, state) {
  // Score, top centre, with the combo multiplier beneath it.
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`SCORE  ${state.score.toLocaleString('en-US')}`, ARENA.width / 2, 44);
  if (state.combo > 1) {
    ctx.fillStyle = COLOURS.sunpetal;
    ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`COMBO x${state.combo}`, ARENA.width / 2, 72);
  }
  // Wave, top left.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`WAVE ${state.wave}`, 24, 44);
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`${state.kills} downed`, 24, 72);
  // Lives, top right, as little wisps.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('LIVES', ARENA.width - 24, 44);
  for (let i = 0; i < PLAYER.maxLives; i++) {
    const x = ARENA.width - 36 - i * 34;
    const y = 66;
    if (i < state.lives) {
      glowCircle(ctx, x, y, 16, COLOURS.playerGlow, 0.7);
      ctx.fillStyle = COLOURS.player;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(159, 178, 216, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Dash cooldown, bottom left.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '16px "Segoe UI", system-ui, sans-serif';
  const dashReady = state.player.dashCooldown <= 0;
  ctx.fillText(dashReady ? 'SPACE — dash ready' : 'SPACE — dash recharging…', 24, ARENA.height - 22);
  // Mute state, bottom right.
  ctx.textAlign = 'right';
  ctx.fillText(state.sounds.muted ? 'M — sound off' : 'M — sound on', ARENA.width - 24, ARENA.height - 22);
  void SCORING;
}

function centredPanel(ctx, width, height) {
  const x = (ARENA.width - width) / 2;
  const y = (ARENA.height - height) / 2;
  ctx.fillStyle = COLOURS.hudPanel;
  roundRect(ctx, x, y, width, height, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(125, 249, 255, 0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, width, height, 18);
  ctx.stroke();
  return { x, y };
}

export function drawMenu(ctx, best) {
  const panel = centredPanel(ctx, 760, 430);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.sunpetal;
  ctx.font = 'bold 64px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('EMBERWISP', ARENA.width / 2, panel.y + 92);
  ctx.fillStyle = COLOURS.text;
  ctx.font = '22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('A neon garden arcade — burn back the gloom, gather the dew.', ARENA.width / 2, panel.y + 132);
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('WASD / arrows — fly      Mouse — aim      Click / hold — shoot', ARENA.width / 2, panel.y + 186);
  ctx.fillText('SPACE — dash through danger      P — pause      M — mute', ARENA.width / 2, panel.y + 218);
  ctx.fillText('Chain kills to raise your combo. Dew feeds it. Sunpetals pay big.', ARENA.width / 2, panel.y + 250);
  ctx.fillStyle = COLOURS.bolt;
  ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO PLAY', ARENA.width / 2, panel.y + 316);
  if (best > 0) {
    ctx.fillStyle = COLOURS.textDim;
    ctx.font = '19px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`Best score so far: ${best.toLocaleString('en-US')}`, ARENA.width / 2, panel.y + 356);
  }
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Every 5th wave a Gloomheart rises. Survive it, and the garden is yours.', ARENA.width / 2, panel.y + 392);
}

export function drawWaveBanner(ctx, state) {
  if (state.bannerTime <= 0) return;
  const alpha = Math.min(1, state.bannerTime);
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.sunpetal;
  ctx.font = 'bold 56px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`WAVE ${state.wave}`, ARENA.width / 2, ARENA.height / 2 - 40);
  ctx.fillStyle = COLOURS.text;
  ctx.font = '22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(state.wave % 5 === 0 ? 'Something huge stirs in the dark…' : 'The gloom gathers again', ARENA.width / 2, ARENA.height / 2 + 4);
  ctx.globalAlpha = 1;
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(5, 7, 15, 0.6)';
  ctx.fillRect(0, 0, ARENA.width, ARENA.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 52px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PAUSED', ARENA.width / 2, ARENA.height / 2 - 8);
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Press P to keep flying', ARENA.width / 2, ARENA.height / 2 + 32);
}

export function drawGameOver(ctx, state) {
  const panel = centredPanel(ctx, 760, 460);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.danger;
  ctx.font = 'bold 58px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('GAME OVER', ARENA.width / 2, panel.y + 88);
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('The gloom takes the garden… this time.', ARENA.width / 2, panel.y + 124);
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 30px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`FINAL SCORE  ${state.score.toLocaleString('en-US')}`, ARENA.width / 2, panel.y + 190);
  ctx.fillStyle = COLOURS.sunpetal;
  ctx.font = 'bold 22px "Segoe UI", system-ui, sans-serif';
  if (state.score >= state.best && state.score > 0) ctx.fillText('★ NEW BEST SCORE ★', ARENA.width / 2, panel.y + 226);
  ctx.fillStyle = COLOURS.text;
  ctx.font = '21px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`Wave reached: ${state.wave}      Gloom downed: ${state.kills}`, ARENA.width / 2, panel.y + 272);
  ctx.fillText(`Best combo: x${state.bestCombo}      Dew gathered: ${state.dewCollected}`, ARENA.width / 2, panel.y + 304);
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`Best score: ${state.best.toLocaleString('en-US')}`, ARENA.width / 2, panel.y + 340);
  ctx.fillStyle = COLOURS.bolt;
  ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PRESS ENTER OR CLICK TO FLY AGAIN', ARENA.width / 2, panel.y + 404);
}

export function drawWorld(ctx, state, time) {
  drawBackground(ctx, state.stars, time);
  for (const pickup of state.pickups) drawPickup(ctx, pickup, time);
  for (const enemy of state.enemies) drawEnemy(ctx, enemy, time);
  for (const orb of state.orbs) drawGloomOrb(ctx, orb, time);
  for (const bolt of state.bolts) drawBolt(ctx, bolt);
  if (state.phase === 'playing' || state.phase === 'dying' || state.phase === 'over') drawWisp(ctx, state.player, time);
  drawParticles(ctx, state.particles);
  drawFloatingTexts(ctx, state.floaters);
  if (state.phase === 'playing' || state.phase === 'dying' || state.phase === 'paused' || state.phase === 'over') drawHud(ctx, state);
  if (state.phase === 'playing' || state.phase === 'dying') drawWaveBanner(ctx, state);
  if (state.phase === 'menu') drawMenu(ctx, state.best);
  if (state.phase === 'paused') drawPaused(ctx);
  if (state.phase === 'over') drawGameOver(ctx, state);
}
