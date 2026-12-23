import { AMMO, FIELD, capacity, targetFor } from './combat.mjs';
import { stageFor } from './stages.mjs';

const SPRITE_CELL = 160;
const CAST = {
  pilot: { index: 0, size: 40 },
  spread: { index: 1, size: 41 },
  pierce: { index: 2, size: 41 },
  boss: { index: 3, size: 82 },
  gate: { index: 4, size: 79 }
};
const actors = new Image();
actors.src = new URL('../assets/actors.webp', import.meta.url).href;

function sprite(ctx, name, x, y, { scale = 1, flip = false, tilt = 0 } = {}) {
  if (!actors.complete || !actors.naturalWidth) return;
  const { index, size } = CAST[name];
  const half = size * scale / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(actors, index * SPRITE_CELL, 0, SPRITE_CELL, SPRITE_CELL,
    -half, -half, half * 2, half * 2);
  ctx.restore();
}

function ring(ctx, x, y, radius, color, width = 1) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function shadow(ctx, x, y, width) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.38);
  const fade = ctx.createRadialGradient(0, 0, width * 0.25, 0, 0, width);
  fade.addColorStop(0, '#080412ae');
  fade.addColorStop(1, '#08041200');
  ctx.fillStyle = fade;
  ctx.fillRect(-width, -width, width * 2, width * 2);
  ctx.restore();
}

function actor(ctx, enemy, player, time) {
  const large = enemy.kind === 'boss';
  const color = AMMO[enemy.pending || (large ? 'pierce' : enemy.kind)].color;
  shadow(ctx, enemy.x, enemy.y + (large ? 28 : 14), large ? 28 : 15);
  const bob = Math.sin(time * (large ? 3.3 : 4.7) + enemy.id);
  sprite(ctx, enemy.factoryGate ? 'gate' : enemy.kind, enemy.x, enemy.y + bob * 2.4,
    { tilt: bob * (large ? 0.025 : 0.065) });
  if (enemy.guarded) {
    const radius = enemy.radius + 5;
    ring(ctx, enemy.x, enemy.y, radius, '#ffbc755d');
    ctx.save();
    ctx.shadowColor = '#ff974d';
    ctx.shadowBlur = 9;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ffd491';
    ctx.lineWidth = 3;
    for (const angle of [0, Math.PI]) {
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, radius, angle - 0.7, angle + 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (enemy.windup > 0) {
    const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    const length = enemy.pending === 'rift' ? 60 : 34;
    ctx.save();
    ctx.globalAlpha = enemy.pending === 'rift' ? 0.9 : 0.5;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(enemy.x, enemy.y);
    ctx.lineTo(enemy.x + Math.cos(angle) * length, enemy.y + Math.sin(angle) * length);
    ctx.stroke();
    ring(ctx, enemy.x, enemy.y, enemy.radius + 4, color);
    ctx.restore();
  }
  if (enemy.flash > 0) ring(ctx, enemy.x, enemy.y, enemy.radius, '#e7fff8', 2);
  if (!large) {
    ctx.fillStyle = '#160821';
    ctx.fillRect(enemy.x - 12, enemy.y + 18, 24, 3);
    ctx.fillStyle = color;
    ctx.fillRect(enemy.x - 12, enemy.y + 18, Math.ceil(24 * enemy.hp / enemy.maxHp), 2);
  }
}

function round(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function shotSprite(ctx, shot) {
  const color = shot.friendly ? '#6ffdf3' : AMMO[shot.kind].color;
  ctx.save();
  ctx.translate(shot.x, shot.y);
  ctx.rotate(shot.angle);
  ctx.shadowBlur = shot.kind === 'core' ? 15 : 6;
  ctx.shadowColor = color;
  if (shot.kind === 'rift') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.lineTo(-3, -6);
    ctx.lineTo(6, 0);
    ctx.lineTo(2, 2);
    ctx.lineTo(-2, 6);
    ctx.lineTo(-5, 3);
    ctx.stroke();
  } else if (shot.kind === 'spread' && !shot.friendly) {
    round(ctx, 0, 0, 3.5, color);
    round(ctx, 1, 0, 1.8, '#faffde');
  } else {
    const scale = shot.kind === 'core' ? 2 : 1;
    ctx.fillStyle = color;
    ctx.fillRect(-5 * scale, -2.2 * scale, 10 * scale, 4.4 * scale);
    ctx.fillStyle = '#f8fbff';
    ctx.fillRect(0, -1 * scale, 4 * scale, 2 * scale);
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = color;
    ctx.fillRect(-14 * scale, -1, 9 * scale, 2);
  }
  ctx.restore();
}

function targetMark(ctx, target) {
  const r = target.radius + 7;
  ctx.save();
  ctx.strokeStyle = '#91fff1';
  ctx.lineWidth = 1.5;
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(target.x + (r - 7) * x, target.y + r * y);
      ctx.lineTo(target.x + r * x, target.y + r * y);
      ctx.lineTo(target.x + r * x, target.y + (r - 7) * y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function shield(ctx, player, full, angle) {
  const { x, y } = player;
  const color = full ? '#ffc66f' : '#67fff0';
  ring(ctx, x, y, 29, full ? '#ffd48265' : '#65ffee70', 1);
  ctx.save();
  ctx.shadowBlur = 10;
  ctx.shadowColor = color;
  ctx.beginPath();
  ctx.arc(x, y, 29, angle - 0.94, angle + 0.94);
  ctx.arc(x, y, 22, angle + 1.05, angle - 1.05, true);
  ctx.closePath();
  ctx.fillStyle = full ? '#ffb77f60' : '#42dbf3a5';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function attract(ctx, time) {
  const guest = { x: 180, y: 452 };
  actor(ctx, { x: 180, y: 116, id: 1, kind: 'boss', hp: 34, maxHp: 34, radius: 32 }, guest, time);
  actor(ctx, { x: 70, y: 214, id: 2, kind: 'spread', hp: 6, maxHp: 6, radius: 17 }, guest, time);
  actor(ctx, { x: 292, y: 235, id: 3, kind: 'pierce', hp: 6, maxHp: 6, radius: 17 }, guest, time);
  for (let i = 0; i < 13; i++) {
    const side = i % 2 ? 1 : -1;
    const y = 167 + (i * 37 + time * 28) % 380;
    const x = 180 + side * (38 + (i * 29) % 120);
    shotSprite(ctx, { x, y, angle: side * 0.5 + 1.57, kind: i % 3 ? 'pierce' : 'spread' });
  }
  sprite(ctx, 'pilot', guest.x, guest.y + 87, { scale: 1.12 });
  shield(ctx, { x: guest.x, y: guest.y + 87 }, false, -1);
}

function conveyor(ctx, belt, time) {
  const { x, y, width, height, speed } = belt;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.fillStyle = '#351e2deb';
  ctx.fillRect(x, y, width, height);
  const offset = ((time * speed % 27) + 27) % 27;
  ctx.strokeStyle = '#ba775287';
  ctx.lineWidth = 2;
  for (let mark = x - 27 + offset; mark < x + width + 12; mark += 27) {
    const middle = y + height / 2;
    const tip = mark + Math.sign(speed) * 8;
    ctx.beginPath();
    ctx.moveTo(mark, middle - 7);
    ctx.lineTo(tip, middle);
    ctx.lineTo(mark, middle + 7);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#df9269b0';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, width, height);
}

export function renderer(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / FIELD.width, canvas.height / FIELD.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return function render(run, time) {
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    if (!run) {
      attract(ctx, time);
      return;
    }
    for (const belt of stageFor(run).belts[run.wave]) conveyor(ctx, belt, time);
    const player = run.player;
    const target = targetFor(run);
    for (const enemy of run.enemies) {
      if (enemy.hp > 0) actor(ctx, enemy, player, time);
    }
    if (target && run.phase === 'fight') targetMark(ctx, target);
    for (const shot of run.shots) shotSprite(ctx, shot);
    for (const fx of run.effects) {
      ctx.save();
      ctx.globalAlpha = fx.life / fx.duration;
      const progress = 1 - ctx.globalAlpha;
      ring(ctx, fx.x, fx.y, 4 + fx.size * progress, fx.color, 1.5);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = fx.color;
        const angle = i * 1.26 + fx.x;
        ctx.fillRect(fx.x + Math.cos(angle) * fx.size * progress, fx.y + Math.sin(angle) * fx.size * progress, 2, 2);
      }
      ctx.restore();
    }
    shadow(ctx, player.x, player.y + 12, 12);
    const facing = Math.cos(player.angle);
    ctx.save();
    if (player.invulnerable > 0) ctx.globalAlpha = 0.65 + 0.35 * Math.cos(player.invulnerable * 42);
    sprite(ctx, 'pilot', player.x, player.y + Math.sin(time * 5.5) * 1.25,
      { flip: facing < -0.2, tilt: facing * 0.045 });
    ctx.restore();
    if (player.shield) {
      const angle = target ? Math.atan2(target.y - player.y, target.x - player.x) : player.angle;
      shield(ctx, player, run.charge.length >= capacity(run), angle);
    }
  };
}
