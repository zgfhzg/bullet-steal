import { MAX_HP, ITEMS, MODES, advanceStage, cancelShield, capacity, createRun, enterBoss, equip, isFighting, release, step } from './combat.mjs';
import { STAGES, stageFor } from './stages.mjs';
import { renderer } from './display.mjs';

const $ = selector => document.querySelector(selector);
const pageRoot = document.documentElement;
const arena = $('#arena');
const machine = $('.machine');
const overlay = $('#overlay');
const panel = $('#panel');
const helpDialog = $('#helpDialog');
const moveZone = $('#moveZone');
const shieldButton = $('#shield');
const stick = $('#stick');
const pauseButton = $('#pause');
const input = $('#input');
const hud = $('#hud');
const health = $('#health');
const ammo = $('#ammo');
const ammoSlots = $('#ammoSlots');
const wave = $('#wave');
const brief = $('#brief');
const bossHud = $('#bossHud');
const bossFill = $('#bossFill');
const bossName = $('#bossName');
const bossStatus = $('#bossStatus');
const runLabel = $('#runLabel');
const equipped = $('#equipped');
const render = renderer(arena);
const menu = panel.innerHTML;
const keys = new Set();
const directions = new Map([
  ['KeyA', [-1, 0]], ['ArrowLeft', [-1, 0]], ['KeyD', [1, 0]], ['ArrowRight', [1, 0]],
  ['KeyW', [0, -1]], ['ArrowUp', [0, -1]], ['KeyS', [0, 1]], ['ArrowDown', [0, 1]]
]);

let mode = 'normal';
let gameType = 'campaign';
let startStage = 0;
const progressKey = 'bullet-steal-unlocked';
const recordKey = 'bullet-steal-best-';
const helpSeenKey = 'bullet-steal-help-seen';
let checkpoint;
let run = null;
let paused = false;
let movement = null;
let shieldPointer = null;
let keyboardShield = false;
let previousTime = 0;
let accumulator = 0;
let previousPhase = '';
let hudKey = '';
let audio;
let warnedRift = new Set();

for (let i = 0; i < MAX_HP; i++) health.append(document.createElement('i'));
panel.tabIndex = -1;

function readNumber(key) {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  } catch { return 0; }
}

function writeNumber(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { /* play remains available */ }
}

function duration(seconds) {
  const total = Math.floor(seconds);
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}

function refreshMenu() {
  const campaign = gameType === 'campaign';
  panel.querySelector('input[name=gameType][value=' + gameType + ']').checked = true;
  panel.querySelector('input[name=difficulty][value=' + mode + ']').checked = true;
  $('#modeDetail').textContent = MODES[mode].detail;
  $('#gameTypeDetail').textContent = campaign
    ? STAGES.length + '개 구역을 클리어해 다음 스테이지를 해금하세요.'
    : '20초마다 강화 · ' + MODES[mode].label + ' 최고 기록 ' + duration(readNumber(recordKey + mode));
  $('#stagePicker').hidden = !campaign;
  const select = $('#stageSelect');
  select.replaceChildren(...STAGES.map((stage, index) => {
    const unlocked = index <= readNumber(progressKey);
    const option = new Option((index + 1) + '. ' + stage.name + (unlocked ? '' : ' · 잠김'), index);
    option.disabled = !unlocked;
    return option;
  }));
  select.value = String(startStage);
}

function loadRun(next) {
  clearInput();
  run = next;
  checkpoint = structuredClone(run);
  paused = false;
  accumulator = 0;
  previousPhase = '';
  hudKey = '';
  warnedRift = new Set();
  if (window.AudioContext) {
    audio ??= new AudioContext();
    audio.resume().catch(() => {});
  }
  pauseButton.hidden = false;
  hud.hidden = false;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  phaseChanged();
  updateHud();
}

function begin() {
  loadRun(createRun(mode, gameType, gameType === 'campaign' ? startStage : 0));
}

function retry() {
  loadRun(structuredClone(checkpoint));
}

function showMenu() {
  clearInput();
  pageRoot.classList.remove('playing');
  run = null;
  paused = false;
  syncStage();
  panel.innerHTML = menu;
  overlay.hidden = false;
  input.hidden = true;
  brief.hidden = true;
  pauseButton.hidden = true;
  hud.hidden = true;
  refreshMenu();
  $('#start').focus({ preventScroll: true });
}

function showPanel(title, detail, { stageLabel = stageFor(run).name } = {}) {
  panel.replaceChildren();
  const tag = document.createElement('span');
  tag.className = 'stage-label';
  tag.textContent = stageLabel;
  const heading = document.createElement('h2');
  heading.id = 'panelTitle';
  heading.textContent = title;
  const message = document.createElement('p');
  message.textContent = detail;
  panel.append(tag, heading, message);
  overlay.hidden = false;
  panel.focus({ preventScroll: true });
}

function button(label, action, className = 'primary', parent = panel) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  control.className = className;
  control.addEventListener('click', action);
  parent.append(control);
  return control;
}

function enterBossWith(item, slot) {
  if (item && !equip(run, item, slot)) return;
  enterBoss(run);
  phaseChanged();
  updateHud();
}

function showReplacement(id) {
  showPanel('교체할 장비', ITEMS[id].label + '을 장착할 슬롯을 고르세요.');
  run.items.forEach((item, slot) => {
    button(ITEMS[item].label + ' 교체', () => enterBossWith(id, slot), 'secondary');
  });
  button('뒤로', showReward, 'secondary');
}

function showReward() {
  const stage = stageFor(run);
  showPanel('아이템 선택', stage.bossName + '을 상대할 장비를 고르세요. 장착 ' + run.items.length + '/2');
  const list = document.createElement('div');
  list.className = 'item-list';
  panel.append(list);
  for (const id of run.offers) {
    const item = ITEMS[id];
    const choice = button('', () => {
      if (run.items.length === 2) showReplacement(id);
      else enterBossWith(id);
    }, 'item-choice', list);
    const icon = document.createElement('i');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = item.icon;
    const copy = document.createElement('span');
    const label = document.createElement('strong');
    label.textContent = item.label;
    const detail = document.createElement('small');
    detail.textContent = item.detail;
    copy.append(label, detail);
    choice.append(icon, copy);
  }
  button(run.items.length ? '현재 장비 유지' : '장비 없이 계속', () => enterBossWith(), 'secondary');
}

function syncStage() {
  const stage = run ? stageFor(run) : STAGES[0];
  machine.dataset.stage = stage.id;
  machine.dataset.theme = stage.theme;
  machine.setAttribute('aria-label', stage.name);
  arena.setAttribute('aria-label', stage.name + ' 전투 화면');
}

function nextStage() {
  if (!advanceStage(run)) return;
  checkpoint = structuredClone(run);
  previousPhase = '';
  accumulator = 0;
  warnedRift.clear();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  phaseChanged();
  updateHud();
}

function showResult(phase) {
  if (run.survival) {
    const time = Math.floor(run.stats.time);
    const key = recordKey + run.mode;
    const previous = readNumber(key);
    if (time > previous) writeNumber(key, time);
    showPanel('생존 종료', '생존 ' + duration(time) + ' · 최고 ' + duration(Math.max(previous, time)) +
      ' · 위협 ' + run.survival.tier + '단계', { stageLabel: MODES[run.mode].label + ' · 무한 모드' });
    button('다시 생존하기', retry);
  } else {
    const stage = stageFor(run);
    const following = phase === 'stageClear' ? STAGES[run.stage + 1] : null;
    if (following && run.stage + 1 > readNumber(progressKey)) writeNumber(progressKey, run.stage + 1);
    const stats = '훔친 탄 ' + run.stats.captured + '발 · 발사 ' + run.stats.shots + '회 · 전투 ' + duration(run.stats.time);
    const title = phase === 'lost' ? '전투 종료' : phase === 'won' ? '전 스테이지 클리어' : stage.clearTitle;
    showPanel(title, stats, { stageLabel: (run.stage + 1) + '/' + STAGES.length + ' · ' + stage.name });
    if (following) button(following.name + '으로 이동', nextStage);
    else button(phase === 'lost' ? '이 스테이지 재도전' : '첫 스테이지 다시 시작', phase === 'lost' ? retry : () => {
      startStage = 0;
      begin();
    });
  }
  button('모드 선택', showMenu, 'secondary');
}

function pause() {
  if (!run || paused || (run.phase !== 'fight' && run.phase !== 'entry')) return;
  paused = true;
  pageRoot.classList.remove('playing');
  clearInput();
  input.hidden = true;
  brief.hidden = true;
  pauseButton.hidden = true;
  showPanel('일시정지', '전투가 멈췄어요.');
  button('계속하기', resume);
  button('모드 선택', showMenu, 'secondary');
}

function resume() {
  paused = false;
  previousPhase = '';
  accumulator = 0;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  phaseChanged();
}

function phaseChanged() {
  const phase = run.phase;
  if (phase === previousPhase) return;
  previousPhase = phase;
  syncStage();
  const playing = phase === 'entry' || phase === 'fight';
  pageRoot.classList.toggle('playing', playing);
  pauseButton.hidden = !playing;
  input.hidden = !playing;
  brief.hidden = phase !== 'entry';
  overlay.hidden = playing;
  if (phase === 'entry') {
    const stage = stageFor(run);
    brief.textContent = run.survival ? '가능한 한 오래 살아남으세요' : run.wave === 2
      ? '보스 · ' + stage.bossName
      : '웨이브 ' + (run.wave + 1) + ' · ' + stage.briefs[run.wave];
  }
  if (!playing) {
    clearInput();
    if (phase === 'reward') showReward();
    else showResult(phase);
  }
}

function updateHud() {
  const player = run.player;
  const boss = run.enemies.find(enemy => enemy.kind === 'boss' && enemy.hp > 0);
  const full = run.charge.length === capacity(run);
  const time = run.survival ? duration(run.stats.time) : '';
  const key = [time, run.survival?.tier, run.stage, run.wave, run.phase, player.hp, player.shield, run.charge, run.items, boss?.hp, boss?.guarded].join(':');
  if (key === hudKey) return;
  hudKey = key;
  [...health.children].forEach((pip, index) => pip.classList.toggle('empty', index >= player.hp));
  health.setAttribute('aria-label', '체력 ' + player.hp + ' / ' + MAX_HP);
  ammo.textContent = run.charge.length + '/' + capacity(run);
  ammo.classList.toggle('full', full);
  ammoSlots.replaceChildren(...Array.from({ length: capacity(run) }, (_, index) => {
    const slot = document.createElement('i');
    slot.className = run.charge[index] || '';
    return slot;
  }));
  runLabel.textContent = run.survival
    ? '위협 ' + run.survival.tier + '단계'
    : (run.stage + 1) + '/' + STAGES.length + ' · ' + stageFor(run).name;
  wave.textContent = run.survival ? time : run.wave === 2 ? '보스' : '웨이브 ' + (run.wave + 1) + ' / 2';
  shieldButton.classList.toggle('active', player.shield);
  shieldButton.classList.toggle('full', full);
  shieldButton.querySelector('span').textContent = player.shield ? '떼면 발사' : '흡수';
  shieldButton.setAttribute('aria-pressed', player.shield);
  equipped.hidden = !run.items.length;
  equipped.textContent = run.items.map(id => ITEMS[id].icon + ' ' + ITEMS[id].label).join(' · ');
  bossHud.hidden = !boss;
  if (boss) {
    const stage = stageFor(run);
    bossName.textContent = stage.bossName;
    bossStatus.hidden = !stage.guard;
    if (!bossStatus.hidden) bossStatus.textContent = boss.guarded ? '방패 닫힘 · 관통탄 유효' : '핵 노출';
    bossFill.style.width = (boss.hp / boss.maxHp * 100) + '%';
  }
}

function clearInput() {
  movement = null;
  shieldPointer = null;
  keyboardShield = false;
  keys.clear();
  if (run) cancelShield(run);
  stick.classList.remove('active');
  stick.style.removeProperty('left');
  stick.style.removeProperty('top');
  stick.style.removeProperty('bottom');
  stick.firstElementChild.style.removeProperty('transform');
}

function setShield() {
  if (run && !paused && isFighting(run)) run.player.shield = shieldPointer !== null || keyboardShield;
}

function dropShield(shouldFire) {
  if (!run || shieldPointer !== null || keyboardShield) return;
  if (shouldFire) release(run);
  else cancelShield(run);
}

function soundRifts() {
  const pending = new Set(run.enemies.filter(enemy => enemy.hp > 0 && enemy.windup > 0 &&
    enemy.pending === 'rift').map(enemy => enemy.id));
  if (audio?.state === 'running' && [...pending].some(id => !warnedRift.has(id))) {
    const now = audio.currentTime;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(540, now);
    tone.frequency.exponentialRampToValueAtTime(275, now + 0.19);
    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    tone.connect(gain).connect(audio.destination);
    tone.start(now);
    tone.stop(now + 0.23);
  }
  warnedRift = pending;
}

function moveVector() {
  const held = [...keys].map(key => directions.get(key));
  const x = held.reduce((sum, vector) => sum + vector[0], movement?.x ?? 0);
  const y = held.reduce((sum, vector) => sum + vector[1], movement?.y ?? 0);
  return { x, y };
}

panel.addEventListener('change', event => {
  if (event.target.id === 'stageSelect') {
    startStage = Number(event.target.value);
    return;
  }
  if (event.target.name === 'difficulty') mode = event.target.value;
  else if (event.target.name === 'gameType') gameType = event.target.value;
  else return;
  refreshMenu();
});
panel.addEventListener('click', event => {
  if (event.target.closest('#start')) begin();
  if (event.target.closest('#guideOpen')) helpDialog.showModal();
});
helpDialog.addEventListener('close', () => {
  writeNumber(helpSeenKey, 1);
  $('#guideOpen')?.focus({ preventScroll: true });
});
pauseButton.addEventListener('click', pause);

moveZone.addEventListener('pointerdown', event => {
  if (movement || event.button !== 0) return;
  event.preventDefault();
  moveZone.setPointerCapture(event.pointerId);
  const rect = machine.getBoundingClientRect();
  const x = Math.max(38, event.clientX - rect.left);
  const y = Math.min(rect.height - 38, Math.max(38, event.clientY - rect.top));
  movement = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: 0, y: 0 };
  stick.classList.add('active');
  stick.style.left = x + 'px';
  stick.style.top = y + 'px';
  stick.style.bottom = 'auto';
});
moveZone.addEventListener('pointermove', event => {
  if (movement?.id !== event.pointerId) return;
  const dx = event.clientX - movement.startX;
  const dy = event.clientY - movement.startY;
  const magnitude = Math.max(30, Math.hypot(dx, dy));
  const deadZone = Math.hypot(dx, dy) < 4;
  movement.x = deadZone ? 0 : dx / magnitude;
  movement.y = deadZone ? 0 : dy / magnitude;
  stick.firstElementChild.style.transform = 'translate(' + movement.x * 20 + 'px,' + movement.y * 20 + 'px)';
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  moveZone.addEventListener(type, event => {
    if (movement?.id !== event.pointerId) return;
    movement = null;
    stick.classList.remove('active');
    stick.style.removeProperty('left');
    stick.style.removeProperty('top');
    stick.style.removeProperty('bottom');
    stick.firstElementChild.style.removeProperty('transform');
  });
}

shieldButton.addEventListener('pointerdown', event => {
  if (shieldPointer !== null || event.button !== 0) return;
  event.preventDefault();
  shieldButton.setPointerCapture(event.pointerId);
  shieldPointer = event.pointerId;
  setShield();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  shieldButton.addEventListener(type, event => {
    if (shieldPointer !== event.pointerId) return;
    shieldPointer = null;
    dropShield(type === 'pointerup');
  });
}
// Safari dispatches native gesture events in addition to gameplay pointer events.
for (const type of ['selectstart', 'dragstart', 'contextmenu', 'dblclick', 'gesturestart', 'gesturechange']) {
  document.addEventListener(type, event => {
    if (pageRoot.classList.contains('playing')) event.preventDefault();
  }, { capture: true, passive: false });
}

window.addEventListener('keydown', event => {
  if (event.code === 'Escape') {
    if (paused) resume();
    else pause();
    return;
  }
  if (!run || paused || input.hidden) return;
  if (directions.has(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  } else if (event.code === 'Space' && event.target !== pauseButton) {
    event.preventDefault();
    if (!event.repeat) {
      keyboardShield = true;
      setShield();
    }
  }
});
window.addEventListener('keyup', event => {
  keys.delete(event.code);
  if (event.code === 'Space' && keyboardShield) {
    event.preventDefault();
    keyboardShield = false;
    dropShield(true);
  }
});
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

function frame(now) {
  const delta = previousTime ? Math.min(0.08, (now - previousTime) / 1000) : 0;
  previousTime = now;
  if (run && !paused) {
    accumulator += delta;
    const move = moveVector();
    const tick = 1 / 120;
    while (accumulator >= tick) {
      setShield();
      step(run, tick, move);
      accumulator -= tick;
    }
    phaseChanged();
    updateHud();
    soundRifts();
  }
  render(run, run ? run.time : now / 1000);
  requestAnimationFrame(frame);
}
refreshMenu();
if (!readNumber(helpSeenKey)) helpDialog.showModal();
requestAnimationFrame(frame);
