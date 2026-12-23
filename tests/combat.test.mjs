import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceStage, cancelShield, capacity, createRun, enterBoss, equip, release, step, targetFor } from '../src/combat.mjs';

const dt = 1 / 120;
const startFight = run => {
  while (run.phase === 'entry') step(run, dt);
};
function incoming(run, kind) {
  const { x, y } = run.player;
  run.shots.push({ x: x - 7, y, vx: 100, vy: 0, kind, friendly: false });
}

test('full shield passes excess bullets and rift bullets cannot be stolen', () => {
  const run = createRun('hard');
  startFight(run);
  run.player.shield = true;
  for (let i = 0; i < 6; i++) incoming(run, 'spread');
  step(run, dt);
  assert.equal(run.charge.length, 6);
  assert.equal(run.player.hp, 6);
  incoming(run, 'pierce');
  step(run, dt);
  assert.equal(run.charge.length, 6);
  assert.equal(run.player.hp, 5);
  run.player.invulnerable = 0;
  run.charge = [];
  incoming(run, 'rift');
  step(run, dt);
  assert.equal(run.charge.length, 0);
  assert.equal(run.player.hp, 4);
});

test('cancel and targetless release preserve stored bullets', () => {
  const run = createRun('normal');
  startFight(run);
  run.charge.push('pierce');
  run.player.shield = true;
  cancelShield(run);
  assert.equal(run.player.shield, false);
  assert.equal(run.charge.length, 1);
  run.enemies = [];
  assert.equal(release(run), false);
  assert.equal(run.charge.length, 1);
  assert.equal(run.stats.shots, 0);
});

test('core respects extra cell capacity and resolves before the lens', () => {
  const run = createRun('normal');
  startFight(run);
  run.offers = ['lens', 'core', 'cell'];
  assert.equal(equip(run, 'lens'), true);
  assert.equal(equip(run, 'cell'), true);
  assert.equal(equip(run, 'core'), false);
  assert.equal(equip(run, 'core', 1), true);
  run.charge = Array(6).fill('pierce');
  assert.equal(release(run), true);
  assert.equal(run.shots.length, 1);
  assert.equal(run.shots[0].kind, 'core');
  assert.equal(run.charge.length, 0);
  assert.equal(equip(run, 'cell', 0), true);
  assert.equal(capacity(run), 8);
  run.shots = [];
  run.charge = Array(6).fill('pierce');
  release(run);
  assert.ok(run.shots.every(shot => shot.kind === 'pierce'));
});

test('difficulties alter wave overlap and introduce visibly telegraphed rift shots', () => {
  for (const mode of ['easy', 'normal', 'hard']) {
    const run = createRun(mode);
    startFight(run);
    let overlapping = false;
    let telegraph = false;
    let riftShot = false;
    for (let i = 0; i < 120 * 7; i++) {
      step(run, dt);
      const charging = run.enemies.filter(enemy => enemy.windup > 0);
      overlapping ||= charging.length > 1;
      telegraph ||= charging.some(enemy => enemy.pending === 'rift');
      riftShot ||= run.shots.some(shot => shot.kind === 'rift');
    }
    assert.equal(overlapping, mode !== 'easy', mode);
    assert.equal(telegraph && riftShot, mode === 'hard', mode);
  }
});

test('a defeated drone winding up does not block the next easy attack', () => {
  const run = createRun('easy');
  startFight(run);
  run.enemies[0].windup = 0.3;
  run.enemies[0].hp = 0;
  run.enemies[1].timer = 0;
  step(run, dt);
  assert.ok(run.enemies[1].windup > 0);
});

test('two waves reach a frozen reward and the boss can be cleared', () => {
  const run = createRun('normal');
  const completed = new Set();
  for (let i = 0; i < 120 * 105 && !['stageClear', 'lost'].includes(run.phase); i++) {
    let movement;
    completed.add(run.wave + ':' + run.phase);
    if (run.phase === 'reward') {
      const worldTime = run.time;
      step(run, 1);
      assert.equal(run.time, worldTime);
      assert.equal(run.offers.length, 3);
      enterBoss(run);
    }
    if (run.phase === 'fight') {
      if (run.charge.length >= 2) release(run);
      run.player.shield = true;
      const target = targetFor(run);
      if (target) {
        const x = target.x - run.player.x;
        const y = target.y - run.player.y;
        const distance = Math.hypot(x, y);
        if (distance > 100) movement = { x: x / distance, y: y / distance };
      }
    }
    step(run, dt, movement, () => 0);
  }
  assert.deepEqual([...completed], ['0:entry', '0:fight', '1:entry', '1:fight', '1:reward', '2:entry', '2:fight']);
  assert.equal(run.phase, 'stageClear');
  assert.ok(run.stats.shots > 0 && run.stats.captured > 0);
});


test('the station result continues to the factory with gear and cumulative stats', () => {
  const run = createRun('hard');
  run.items.push('cell');
  run.charge.push('spread', 'pierce');
  run.player.hp = 2;
  run.stats.captured = 18;
  assert.equal(advanceStage(run), false);
  run.phase = 'stageClear';
  assert.equal(advanceStage(run), true);
  assert.equal(advanceStage(run), false);
  assert.equal(run.stage, 1);
  assert.equal(run.mode, 'hard');
  assert.equal(run.player.hp, 6);
  assert.equal(run.charge.length, 0);
  assert.equal(capacity(run), 8);
  assert.equal(run.stats.captured, 18);
  run.offers = ['core'];
  assert.equal(equip(run, 'core'), true);
  assert.deepEqual(run.items, ['cell', 'core']);
});

test('factory conveyors push the pilot only during combat and inside the belt', () => {
  const run = createRun('normal');
  run.phase = 'stageClear';
  advanceStage(run);
  Object.assign(run.player, { x: 180, y: 350 });
  step(run, dt);
  assert.equal(run.player.x, 180);
  startFight(run);
  step(run, dt);
  assert.ok(run.player.x > 180);
  run.player.y = 420;
  const previousX = run.player.x;
  step(run, dt);
  assert.equal(run.player.x, previousX);
});

test('the gate blocks spread but takes piercing shots and periodically exposes its core', () => {
  const run = createRun('normal');
  run.phase = 'stageClear';
  advanceStage(run);
  run.phase = 'reward';
  enterBoss(run);
  startFight(run);
  const [gate] = run.enemies;
  run.player.y = gate.y + 61;
  run.charge = ['spread'];
  release(run);
  for (let i = 0; i < 30; i++) step(run, dt);
  assert.equal(gate.hp, gate.maxHp);
  run.charge = ['pierce'];
  release(run);
  for (let i = 0; i < 30; i++) step(run, dt);
  assert.equal(gate.hp, gate.maxHp - 3);
  while (gate.guarded) step(run, dt);
  run.charge = ['spread'];
  release(run);
  for (let i = 0; i < 30; i++) step(run, dt);
  assert.ok(gate.hp < gate.maxHp - 3);
});
