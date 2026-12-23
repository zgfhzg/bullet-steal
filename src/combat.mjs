import { STAGES, stageFor } from './stages.mjs';

export const FIELD = { width: 360, height: 640, x: 180, y: 316, rx: 168, ry: 250 };
export const MAX_HP = 6;
export const AMMO = {
  spread: { color: '#b9ff66', label: '확산탄' },
  pierce: { color: '#ff69d4', label: '관통탄' },
  rift: { color: '#ffc273', label: '균열탄' }
};
export const MODES = {
  easy: { label: '쉬움', detail: '공격이 순서대로 날아와요.', interval: 1.58, speed: 88 },
  normal: { label: '보통', detail: '두 종류의 탄막이 겹쳐요.', interval: 1.25, speed: 108 },
  hard: { label: '어려움', detail: '흡수할 수 없는 균열탄이 섞여요.', interval: 1.03, speed: 132 }
};
export const ITEMS = {
  lens: { label: '쌍발 렌즈', icon: '⋔', detail: '되쏜 탄이 두 방향으로 갈라져요.' },
  core: { label: '압축 코어', icon: '◆', detail: '가득 채워 쏘면 탄을 강한 한 발로 압축해요.' },
  mixer: { label: '혼합기', icon: '✦', detail: '두 종류를 함께 쏘면 첫 적을 맞힐 때 탄이 퍼져요.' },
  cell: { label: '여분 셀', icon: '▤', detail: '방패의 저장 한도가 8발이 돼요.' }
};
const TAU = Math.PI * 2;

export function createRun(mode, gameType = 'campaign', stage = 0) {
  return {
    mode, stage, survival: gameType === 'endless' ? { tier: 1, nextSpawn: 0, nextBoss: 60, spawned: 0 } : null,
    phase: 'entry', wave: 0, time: 0, phaseTime: 0.9, charge: [],
    player: { x: 180, y: 456, hp: MAX_HP, radius: 10, invulnerable: 0, shield: false, angle: -Math.PI / 2 },
    enemies: [], shots: [], effects: [], items: [], offers: [], nextEnemyId: 1, stats: { captured: 0, shots: 0, time: 0 }
  };
}

export function capacity(run) {
  return run.items.includes('cell') ? 8 : 6;
}

export function isFighting(run) {
  return run.phase === 'fight';
}

export function targetFor(run) {
  const { x, y } = run.player;
  let nearest = null;
  let shortest = Infinity;
  for (const enemy of run.enemies) {
    const distance = (enemy.x - x) ** 2 + (enemy.y - y) ** 2;
    if (enemy.hp > 0 && distance < shortest) {
      shortest = distance;
      nearest = enemy;
    }
  }
  return nearest;
}

function spawnEnemy(run, spec, index) {
  const boss = spec.kind === 'boss';
  const stage = stageFor(run);
  const hasGuard = boss && stage.guard === true;
  const tier = run.survival?.tier ?? 1;
  const maxHp = boss ? stage.bossHp + Math.min(36, (tier - 1) * 3)
    : (run.wave === 0 ? 6 : 9) + Math.min(6, Math.floor((tier - 1) / 2));
  return {
    ...spec, id: run.nextEnemyId++, originX: spec.x, originY: spec.y, radius: boss ? 32 : 17,
    maxHp, hp: maxHp, hasGuard, guarded: hasGuard, guardTime: 0, pattern: 0, flash: 0, windup: 0,
    timer: 0.55 + index * (run.mode === 'easy' ? 0.82 : 0.25)
  };
}

function startWave(run) {
  run.enemies = stageFor(run).waves[run.wave].map((spec, index) => spawnEnemy(run, spec, index));
  run.phase = 'fight';
}

function addEffect(run, x, y, color, size) {
  run.effects.push({ x, y, color, size, life: 0.28, duration: 0.28 });
}

function projectile(x, y, angle, speed, kind, friendly, damage = 1, hits = 1, burst = null) {
  return {
    x, y, angle, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    kind, friendly, damage, hits, burst, struck: new Set(), dead: false
  };
}

function fan(run, source, angle, options) {
  const { count, width, speed, kind, damage, hits, burst } = options;
  for (let i = 0; i < count; i++) {
    const offset = count === 1 ? 0 : (i / (count - 1) - 0.5) * width;
    run.shots.push(projectile(source.x, source.y, angle + offset, speed, kind, true, damage, hits, burst));
  }
}

export function release(run) {
  run.player.shield = false;
  const target = targetFor(run);
  if (!isFighting(run) || !target || !run.charge.length) return false;
  const player = run.player;
  const aim = Math.atan2(target.y - player.y, target.x - player.x);
  const batch = run.charge.splice(0);
  player.angle = aim;
  run.stats.shots += 1;
  addEffect(run, player.x, player.y, '#70fff4', 34);
  if (run.items.includes('core') && batch.length === capacity(run)) {
    fan(run, player, aim, { count: 1, width: 0, speed: 490, kind: 'core', damage: batch.length * 4, hits: 1 });
    return true;
  }
  const burst = run.items.includes('mixer') && new Set(batch).size > 1 ? { used: false } : null;
  const lanes = run.items.includes('lens') ? [-0.16, 0.16] : [0];
  batch.forEach((kind, index) => {
    const isSpread = kind === 'spread';
    const offset = (index - (batch.length - 1) / 2) * 0.033;
    for (const lane of lanes) {
      fan(run, player, aim + offset + lane, {
        count: isSpread ? 3 : 1, width: 0.31, speed: isSpread ? 390 : 480, kind,
        damage: isSpread ? 1 : 3, hits: isSpread ? 1 : 3, burst
      });
    }
  });
  return true;
}

export function cancelShield(run) {
  run.player.shield = false;
}

export function equip(run, item, slot = run.items.length) {
  if (!run.offers.includes(item) || run.items.includes(item) || slot < 0 || slot > 1 || slot > run.items.length) return false;
  run.items[slot] = item;
  run.charge.length = Math.min(run.charge.length, capacity(run));
  return true;
}

export function advanceStage(run) {
  if (run.survival || run.phase !== 'stageClear' || run.stage + 1 >= STAGES.length) return false;
  const fresh = createRun(run.mode);
  Object.assign(run, fresh, { stage: run.stage + 1, items: run.items, stats: run.stats });
  return true;
}

export function enterBoss(run) {
  if (run.phase !== 'reward') return;
  run.wave = 2;
  run.phase = 'entry';
  run.phaseTime = 1.15;
}

function constrain(player) {
  const { x, y, rx, ry } = FIELD;
  const scale = Math.max(1, Math.hypot((player.x - x) / rx, (player.y - y) / ry));
  player.x = x + (player.x - x) / scale;
  player.y = y + (player.y - y) / scale;
}

function nextAttack(run, enemy, index) {
  const boss = enemy.kind === 'boss';
  const attack = stageFor(run).attack;
  const tier = run.survival?.tier ?? 1;
  const specialRift = (!run.survival && ['rift', 'storm'].includes(attack)) || tier >= 3;
  if ((run.mode === 'hard' || specialRift) && ((boss && enemy.pattern % 4 === 2) ||
      (!boss && index === 0 && enemy.pattern % 4 === 3))) return 'rift';
  if (!boss) return enemy.kind;
  if (attack === 'needle') return enemy.pattern % 3 === 1 ? 'spread' : 'pierce';
  return enemy.pattern % 2 === 0 ? 'spread' : 'pierce';
}

function enemyAttack(run, enemy, kind) {
  const mode = MODES[run.mode];
  const stage = stageFor(run);
  const tier = run.survival?.tier ?? 1;
  const speedScale = 1 + Math.min(0.85, (tier - 1) * 0.075);
  const aim = Math.atan2(run.player.y - enemy.y, run.player.x - enemy.x);
  const boss = enemy.kind === 'boss';
  const count = kind === 'rift' ? (boss ? 3 : 1) : boss ? 5 : kind === 'spread' ? 3 : run.mode === 'easy' ? 1 : 2;
  const width = kind === 'pierce' ? 0.28 : boss ? 0.75 : 0.40;
  const speed = mode.speed * speedScale * (kind === 'rift' ? 0.72 : kind === 'pierce' ? 1.17 : 1);
  for (let i = 0; i < count; i++) {
    const offset = count === 1 ? 0 : (i / (count - 1) - 0.5) * width;
    const angle = aim + offset + (boss && stage.attack === 'mirror' ? (enemy.pattern % 2 ? -0.55 : 0.55) : 0);
    run.shots.push(projectile(enemy.x, enemy.y, angle, speed, kind, false));
  }
  if (boss && (stage.attack === 'ring' || run.mode !== 'easy' || tier >= 4) && enemy.pattern % 2 === 1) {
    const offset = enemy.pattern * 0.41;
    for (let i = 0; i < 10; i++) {
      const angle = offset + i * TAU / 10;
      run.shots.push(projectile(enemy.x, enemy.y, angle, mode.speed * speedScale * 0.73, 'spread', false));
    }
  }
  if (boss && ['station', 'vault'].includes(stage.attack ?? stage.id) &&
      enemy.pattern % 4 === 3 && run.enemies.filter(other => other.hp > 0).length === 1) {
    for (const side of [-1, 1]) {
      run.enemies.push(spawnEnemy(run, { x: 180 + side * 82, y: 248, kind: 'spread' }, side === 1 ? 2 : 1));
    }
  }
}

function updateSurvival(run) {
  const survival = run.survival;
  const elapsed = run.stats.time;
  survival.tier = Math.floor(elapsed / 20) + 1;
  const maxEnemies = Math.min(9, 2 + survival.tier);
  run.enemies = run.enemies.filter(enemy => enemy.hp > 0);
  if (elapsed >= survival.nextBoss && !run.enemies.some(enemy => enemy.kind === 'boss')) {
    run.enemies.push(spawnEnemy(run, { x: 180, y: 138, kind: 'boss' }, 0));
    survival.nextBoss = (Math.floor(elapsed / 60) + 1) * 60;
  }
  if (elapsed < survival.nextSpawn || run.enemies.length >= maxEnemies) return;
  const positions = [[88,192],[267,197],[180,125],[62,301],[298,298],[121,153],[240,153],[180,236]];
  const [x, y] = positions[survival.spawned % positions.length];
  const kind = survival.spawned % 2 ? 'pierce' : 'spread';
  run.enemies.push(spawnEnemy(run, { x, y, kind }, 0));
  survival.spawned++;
  survival.nextSpawn = elapsed + Math.max(1.05, 3.8 - (survival.tier - 1) * 0.38);
}

function updateEnemies(run, dt) {
  const mode = MODES[run.mode];
  const tier = run.survival?.tier ?? 1;
  const sequential = run.mode === 'easy' && tier < 3;
  let singleAttack = sequential && run.enemies.some(enemy => enemy.hp > 0 && enemy.windup > 0);
  run.enemies.forEach((enemy, index) => {
    if (enemy.hp <= 0) return;
    const boss = enemy.kind === 'boss';
    const factory = stageFor(run).id === 'factory';
    const drift = (run.wave > 0 || run.survival) && !factory ? (boss ? 30 : 25) : 0;
    if (enemy.hasGuard) {
      enemy.guardTime = (enemy.guardTime + dt) % 4.8;
      enemy.guarded = enemy.guardTime < 3.0;
    }
    enemy.x = enemy.originX + Math.sin(run.time * (boss ? 1 : 1.45) + index * 2) * drift;
    enemy.y = enemy.originY + Math.cos(run.time * 1.6 + index) * (drift ? 7 : 0);
    enemy.flash = Math.max(0, enemy.flash - dt);
    if (enemy.windup > 0) {
      enemy.windup = Math.max(0, enemy.windup - dt);
      if (enemy.windup === 0) {
        enemyAttack(run, enemy, enemy.pending);
        enemy.pattern++;
        const pacing = sequential && !boss ? run.enemies.length * 0.75 : 1;
        enemy.timer = Math.max(0.40, mode.interval * pacing / (1 + (tier - 1) * 0.10));
      }
      return;
    }
    enemy.timer -= dt;
    if (enemy.timer <= 0 && !singleAttack) {
      enemy.pending = nextAttack(run, enemy, index);
      enemy.windup = enemy.pending === 'rift' ? 0.67 : 0.34;
      if (sequential) singleAttack = true;
    }
  });
}

function touching(shot, startX, startY, circle, radius) {
  const dx = shot.x - startX;
  const dy = shot.y - startY;
  const t = Math.max(0, Math.min(1, ((circle.x - startX) * dx + (circle.y - startY) * dy) / (dx * dx + dy * dy || 1)));
  return (startX + dx * t - circle.x) ** 2 + (startY + dy * t - circle.y) ** 2 <= radius ** 2;
}

function hitEnemy(run, shot, enemy) {
  if (enemy.guarded && shot.kind !== 'pierce') {
    shot.hits = 0;
    addEffect(run, shot.x, shot.y, '#ffc273', 17);
    return;
  }
  enemy.hp = Math.max(0, enemy.hp - shot.damage);
  enemy.flash = 0.1;
  if (run.survival && enemy.kind === 'boss' && enemy.hp === 0) {
    run.player.hp = Math.min(MAX_HP, run.player.hp + 1);
  }
  shot.struck.add(enemy.id);
  shot.hits -= 1;
  addEffect(run, enemy.x, enemy.y, '#a6fff8', enemy.hp === 0 ? 62 : 23);
  if (shot.kind === 'pierce' && shot.burst && !shot.burst.used) {
    shot.burst.used = true;
    fan(run, enemy, shot.angle, { count: 5, width: 0.8, speed: 365, kind: 'spread', damage: 2, hits: 1 });
    for (const fragment of run.shots.slice(-5)) fragment.struck.add(enemy.id);
  }
}

function updateShots(run, dt) {
  const player = run.player;
  for (const shot of [...run.shots]) {
    const { x, y } = shot;
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    if (shot.friendly) {
      for (const enemy of run.enemies) {
        if (shot.hits === 0) break;
        if (enemy.hp === 0 || shot.struck.has(enemy.id) || !touching(shot, x, y, enemy, enemy.radius + 3)) continue;
        hitEnemy(run, shot, enemy);
      }
      shot.dead = shot.hits === 0;
    } else if (shot.kind !== 'rift' && player.shield && run.charge.length < capacity(run) && touching(shot, x, y, player, 29)) {
      run.charge.push(shot.kind);
      run.stats.captured += 1;
      addEffect(run, shot.x, shot.y, AMMO[shot.kind].color, 17);
      shot.dead = true;
    } else if (touching(shot, x, y, player, player.radius + 4)) {
      shot.dead = true;
      if (player.invulnerable <= 0) {
        player.hp = Math.max(0, player.hp - 1);
        player.invulnerable = 0.86;
        addEffect(run, player.x, player.y, '#ff6894', 36);
      }
    }
    if (!shot.friendly && !shot.dead && !shot.reflected && stageFor(run).attack === 'mirror' &&
        ((shot.x < 13 && shot.vx < 0) || (shot.x > FIELD.width - 13 && shot.vx > 0))) {
      shot.x = Math.max(13, Math.min(FIELD.width - 13, shot.x));
      shot.vx *= -1;
      shot.angle = Math.atan2(shot.vy, shot.vx);
      shot.reflected = true;
    }
    shot.dead ||= shot.x < -30 || shot.y < 35 || shot.x > FIELD.width + 30 || shot.y > FIELD.height - 5;
  }
  run.shots = run.shots.filter(shot => !shot.dead);
}

function endWave(run, random) {
  run.shots = [];
  run.enemies = [];
  cancelShield(run);
  if (run.wave === 0) {
    run.wave = 1;
    run.phase = 'entry';
    run.phaseTime = 0.95;
  } else if (run.wave === 1) {
    const available = Object.keys(ITEMS).filter(item => !run.items.includes(item));
    run.offers = [];
    while (available.length && run.offers.length < 3) {
      run.offers.push(available.splice(Math.floor(random() * available.length), 1)[0]);
    }
    run.phase = 'reward';
  } else {
    run.phase = run.stage + 1 < STAGES.length ? 'stageClear' : 'won';
  }
}

export function step(run, dt, move = { x: 0, y: 0 }, random = Math.random) {
  if (run.phase !== 'entry' && !isFighting(run)) return;
  const player = run.player;
  run.time += dt;
  for (const effect of run.effects) effect.life -= dt;
  run.effects = run.effects.filter(effect => effect.life > 0);
  player.invulnerable = Math.max(0, player.invulnerable - dt);
  const length = Math.max(1, Math.hypot(move.x, move.y));
  player.x += move.x / length * 186 * dt;
  player.y += move.y / length * 186 * dt;
  if (isFighting(run)) {
    const belt = stageFor(run).belts[run.wave].find(({ x, y, width, height }) =>
      player.x >= x && player.x <= x + width && player.y >= y && player.y <= y + height);
    if (belt) player.x += belt.speed * dt;
  }
  constrain(player);
  if (move.x || move.y) player.angle = Math.atan2(move.y, move.x);
  if (run.phase === 'entry') {
    run.phaseTime -= dt;
    if (run.phaseTime <= 0) startWave(run);
    return;
  }
  run.stats.time += dt;
  if (run.survival) updateSurvival(run);
  updateEnemies(run, dt);
  updateShots(run, dt);
  if (player.hp === 0) {
    cancelShield(run);
    run.phase = 'lost';
  } else if (!run.survival && (run.enemies.every(enemy => enemy.hp === 0) ||
      (run.wave === 2 && run.enemies.some(enemy => enemy.kind === 'boss' && enemy.hp === 0)))) {
    endWave(run, random);
  }
}
