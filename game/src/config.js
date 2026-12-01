// Emberwisp — configuration: arena, colours, tuning and wave tables.
// One place for every number the rest of the game reads, so balancing
// never means hunting through the update code.

export const ARENA = { width: 1280, height: 720 };

export const COLOURS = {
  backgroundTop: '#0d1233',
  backgroundBottom: '#05070f',
  nebulaA: '#1b2a6b',
  nebulaB: '#3d1a5e',
  nebulaC: '#0e3a4d',
  grid: 'rgba(120, 160, 255, 0.07)',
  player: '#ffe9a8',
  playerCore: '#fff6d8',
  playerGlow: '#ffb347',
  bolt: '#7df9ff',
  boltCore: '#eaffff',
  drifter: '#b78cff',
  darter: '#ff9a3d',
  weaver: '#ff5da2',
  gloomheart: '#ff3d6e',
  gloomOrb: '#c86bff',
  dew: '#4de3ff',
  sunpetal: '#ffd166',
  text: '#eef4ff',
  textDim: '#9fb2d8',
  danger: '#ff5470',
  hudPanel: 'rgba(8, 12, 32, 0.55)',
};

export const PLAYER = {
  radius: 16,
  speed: 340,
  fireInterval: 0.14,
  boltSpeed: 720,
  maxLives: 3,
  invulnerableSeconds: 2.0,
  dashSpeed: 980,
  dashSeconds: 0.16,
  dashCooldown: 1.1,
};

export const SCORING = {
  drifter: 10,
  darter: 25,
  weaver: 40,
  gloomheart: 250,
  dew: 15,
  sunpetal: 150,
  waveClearBonus: 100,
  comboWindowSeconds: 2.5,
  comboMax: 8,
};

// Wave N spawns this many creatures, split across the patterns below.
// Every 5th wave a Gloomheart joins the field.
export function wavePlan(wave) {
  const budget = 6 + wave * 3;
  const darters = wave >= 2 ? Math.min(2 + wave, Math.floor(budget * 0.3)) : 0;
  const weavers = wave >= 3 ? Math.min(1 + Math.floor(wave / 2), Math.floor(budget * 0.25)) : 0;
  const gloomheart = wave % 5 === 0 ? 1 : 0;
  const drifters = Math.max(2, budget - darters - weavers - gloomheart);
  return { drifters, darters, weavers, gloomheart, total: drifters + darters + weavers + gloomheart };
}

export function enemySpeed(kind, wave) {
  const ramp = 1 + (wave - 1) * 0.06;
  if (kind === 'drifter') return 55 * ramp;
  if (kind === 'darter') return 150 * ramp;
  if (kind === 'weaver') return 70 * ramp;
  return 42 * ramp; // gloomheart
}

export function enemyHealth(kind, wave) {
  if (kind === 'gloomheart') return 26 + wave * 2;
  if (kind === 'weaver') return 3;
  if (kind === 'darter') return 2;
  return 1;
}
