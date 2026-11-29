// main.js — Crumbleworks' conductor: builds the toolbar, owns the world,
// runs the fixed-step loop, and turns input into building, throwing,
// blasting, driving and catapult fire. It also exposes window.__crumble,
// the hook the screenshot script drives to stage real gameplay scenes.

import { World } from './engine.js';
import { PARTS, partById } from './parts.js';
import { buildYard, buildTowerScene, buildRoverScene } from './scenes.js';
import { Renderer } from './render.js';
import { Input } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const bannerEl = document.getElementById('banner');
const scoreEl = document.getElementById('score-line');
const hintEl = document.getElementById('part-blurb');

let W = window.innerWidth;
let H = window.innerHeight;
let groundY = H - 58;

const world = new World();
const renderer = new Renderer();
world.onImpact = (a, b, strength, x, y) => {
  renderer.dust(x, y, strength);
  for (const body of [a, b]) {
    if (body.tag === 'bomb' && body.custom.fuse < 0 && strength > 360) {
      body.custom.fuse = 0.4; // a hard knock lights the fuse
    }
  }
};

const SCENES = {
  yard: { name: 'The Yard', build: buildYard },
  tower: { name: 'Star Tower', build: buildTowerScene },
  rover: { name: 'Rover Proving Ground', build: buildRoverScene },
};

const state = {
  scene: 'yard',
  refs: null,
  tool: 'move',
  partId: 'crate',
  spawnAngle: 0,
  paused: false,
  gravityMode: 0, // 0 earth, 1 moon, 2 zero
  score: 0,
  starsDown: 0,
  shots: 0,
  bannerTimer: 0,
  dragTarget: null,
  ghostBody: null,
  ghostKey: '',
  autoDrive: 0,
  time: 0,
};

function showBanner(text, seconds) {
  bannerEl.textContent = text;
  bannerEl.classList.add('show');
  state.bannerTimer = seconds || 2.4;
}

function clearWorld() {
  world.bodies.length = 0;
  world.constraints.length = 0;
  renderer.trails.clear();
}

function loadScene(name) {
  clearWorld();
  state.scene = name;
  state.refs = SCENES[name].build(world, W, groundY);
  document.getElementById('scene-name').textContent = SCENES[name].name;
  document.querySelectorAll('[data-scene]').forEach((el) => {
    el.classList.toggle('active', el.dataset.scene === name);
  });
  updateScore();
}

function updateScore() {
  scoreEl.textContent =
    `Score ${state.score} · Stars toppled ${state.starsDown} · Catapult shots ${state.shots} · Parts in yard ${world.bodies.length}`;
}

function bodyAt(x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const body = world.bodies[i];
    if (body.kind === 'circle') {
      if (Math.hypot(body.x - x, body.y - y) <= body.radius + 3) return body;
    } else {
      const local = body.localPoint(x, y);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of body.verts) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
      if (local.x >= minX - 2 && local.x <= maxX + 2 && local.y >= minY - 2 && local.y <= maxY + 2) return body;
    }
  }
  return null;
}

function spawnPart(id, x, y, angle) {
  const part = partById(id);
  const body = part.make(x, y, angle || 0);
  world.add(body);
  renderer.dust(x, y, 60);
  updateScore();
  return body;
}

function explodeBomb(bomb) {
  world.remove(bomb);
  renderer.explosion(bomb.x, bomb.y);
  world.explode(bomb.x, bomb.y, 240, 620);
  state.score += 2;
}

function fireCatapult() {
  const catapult = state.refs && state.refs.catapult;
  if (!catapult) return;
  if (catapult.fire()) {
    state.shots += 1;
    showBanner('🔥 Away she goes!', 1.4);
    document.getElementById('fire-btn').textContent = '↻ Reload catapult';
  } else {
    reloadCatapult();
  }
  updateScore();
}

function reloadCatapult() {
  const catapult = state.refs && state.refs.catapult;
  if (!catapult || !catapult.reload) return;
  catapult.reload();
  showBanner('Catapult reloaded — the star awaits.', 1.6);
  document.getElementById('fire-btn').textContent = '🔥 FIRE the catapult (Space)';
}

// --- toolbar ---------------------------------------------------------------

const partsEl = document.getElementById('parts');
for (const part of PARTS) {
  const button = document.createElement('button');
  button.className = 'part-btn';
  button.dataset.part = part.id;
  button.innerHTML = `<span class="part-icon">${part.icon}</span><span class="part-name">${part.name}</span><span class="part-key">${part.key}</span>`;
  button.title = part.blurb;
  button.addEventListener('click', () => selectPart(part.id));
  partsEl.appendChild(button);
}

function selectPart(id) {
  state.partId = id;
  state.tool = 'spawn';
  hintEl.textContent = partById(id).blurb;
  refreshToolButtons();
}

function setTool(tool) {
  state.tool = tool;
  refreshToolButtons();
}

function refreshToolButtons() {
  document.querySelectorAll('[data-tool]').forEach((el) => {
    el.classList.toggle('active', el.dataset.tool === state.tool);
  });
  document.querySelectorAll('[data-part]').forEach((el) => {
    el.classList.toggle('active', state.tool === 'spawn' && el.dataset.part === state.partId);
  });
}

document.querySelectorAll('[data-tool]').forEach((el) => {
  el.addEventListener('click', () => setTool(el.dataset.tool));
});
document.querySelectorAll('[data-scene]').forEach((el) => {
  el.addEventListener('click', () => loadScene(el.dataset.scene));
});
document.getElementById('fire-btn').addEventListener('click', fireCatapult);
document.getElementById('gravity-btn').addEventListener('click', cycleGravity);
document.getElementById('pause-btn').addEventListener('click', togglePause);
document.getElementById('reset-btn').addEventListener('click', () => {
  loadScene(state.scene);
  showBanner('Fresh yard, fresh mistakes.', 1.6);
});

function cycleGravity() {
  state.gravityMode = (state.gravityMode + 1) % 3;
  const modes = [
    { g: 1500, label: '🌍 Gravity: Earth' },
    { g: 420, label: '🌙 Gravity: Moon' },
    { g: 0, label: '🛰️ Gravity: Zero' },
  ];
  world.gravity = modes[state.gravityMode].g;
  document.getElementById('gravity-btn').textContent = modes[state.gravityMode].label;
  for (const body of world.bodies) body.wake();
  showBanner(modes[state.gravityMode].label, 1.4);
}

function togglePause() {
  state.paused = !state.paused;
  document.getElementById('pause-btn').textContent = state.paused ? '▶ Resume' : '⏸ Pause';
  if (state.paused) showBanner('Paused — the yard holds its breath.', 1.2);
}

// --- input -----------------------------------------------------------------

const input = new Input(canvas, {
  getTool: () => state.tool,
  bodyAt,
  onGrab() {},
  onDrag(body, tx, ty) {
    state.dragTarget = { body, x: tx, y: ty };
  },
  onRelease(body, vx, vy) {
    state.dragTarget = null;
    body.vx = vx;
    body.vy = vy;
  },
  onSpawn: (x, y, angle) => spawnPart(state.partId, x, y, angle),
  onBlast: (x, y) => {
    const body = bodyAt(x, y);
    if (body && body.tag === 'bomb') {
      body.custom.fuse = 0.7;
      showBanner('Fuse lit… stand back!', 1.1);
    } else {
      renderer.explosion(x, y);
      world.explode(x, y, 170, 430);
    }
  },
  onErase: (x, y) => {
    const body = bodyAt(x, y);
    if (body && !body.isStatic) {
      world.remove(body);
      renderer.dust(x, y, 120);
      updateScore();
    }
  },
  onRotate: (angle) => {
    state.spawnAngle = angle;
  },
  onKey: (code) => {
    if (code === 'Space') fireCatapult();
    else if (code === 'KeyG') cycleGravity();
    else if (code === 'KeyP') togglePause();
    else if (code === 'KeyV') setTool('move');
    else if (code === 'KeyX') setTool('blast');
    else if (code === 'KeyE') setTool('erase');
    else if (code === 'KeyR') input.rotateGhost(1);
    else if (code === 'KeyF') fireCatapult();
    else {
      const part = PARTS.find((p) => `Digit${p.key}` === code);
      if (part) selectPart(part.id);
    }
  },
});

// --- per-frame updates -----------------------------------------------------

function update(dt) {
  state.time += dt;
  const refs = state.refs;
  if (state.bannerTimer > 0) {
    state.bannerTimer -= dt;
    if (state.bannerTimer <= 0) bannerEl.classList.remove('show');
  }
  // Catapult: release the ball once the arm is steep, every frame.
  if (refs && refs.catapult) refs.catapult.releaseBallIfSteep();
  // Bombs: burn fuses, chain by heat of nearby blasts handled in explode().
  for (const body of [...world.bodies]) {
    if (body.tag === 'bomb' && body.custom.fuse >= 0) {
      body.custom.fuse -= dt;
      if (body.custom.fuse <= 0) explodeBomb(body);
    }
    // Balloons that drift out of the top of the yard pop quietly.
    if (body.material === 'balloon' && body.y < -80) {
      world.remove(body);
      updateScore();
    }
    // Anything flung far below the yard is swept up.
    if (!body.isStatic && body.y > H + 300) {
      world.remove(body);
      updateScore();
    }
  }
  // The star: toppled when it leaves its perch or tips hard.
  if (refs && refs.star && !refs.star.custom.toppled) {
    const star = refs.star;
    const moved = Math.hypot(star.x - star.custom.homeX, star.y - star.custom.homeY);
    if (moved > 52 || Math.abs(star.angle) > 0.55) {
      star.custom.toppled = true;
      state.starsDown += 1;
      state.score += 100;
      showBanner('⭐ STAR DOWN! +100 — a triumph of engineering!', 3);
      renderer.explosion(star.x, star.y - 10);
      updateScore();
    }
  }
  // Rover throttle: A/D keys, arrow keys, or the screenshot auto-drive.
  if (refs && refs.rover) {
    let throttle = state.autoDrive;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) throttle = 1;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) throttle = -1;
    const rover = refs.rover;
    rover.throttle = throttle;
    if (throttle !== 0) {
      for (const wheel of rover.wheels) {
        wheel.wake();
        wheel.spin = throttle * 9;
        // The chassis leans on wheel grip: blend toward the drive speed
        // when a wheel is near the ground.
        if (wheel.y > groundY - 60) {
          rover.chassis.wake();
          rover.chassis.vx += (throttle * 300 - rover.chassis.vx) * Math.min(1, dt * 5);
          wheel.vx += (throttle * 300 - wheel.vx) * Math.min(1, dt * 5);
        }
      }
    }
  }
  // Mouse drag: a stiff spring toward the pointer, so parts can be placed
  // precisely or hurled.
  if (state.dragTarget) {
    const { body, x, y } = state.dragTarget;
    const blend = 1 - Math.exp(-20 * dt);
    body.vx += ((x - body.x) * 16 - body.vx) * blend;
    body.vy += ((y - body.y) * 16 - body.vy) * blend;
    body.spin *= Math.pow(0.001, dt);
  }
  renderer.update(dt);
}

// --- the loop ----------------------------------------------------------------

let lastTime = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (dt > 0.06) dt = 0.06;
  if (!state.paused) {
    accumulator += dt;
    const stepSize = 1 / 60;
    while (accumulator >= stepSize) {
      world.step(stepSize);
      update(stepSize);
      accumulator -= stepSize;
    }
  }
  const view = {
    width: W,
    height: H,
    groundY,
    time: state.time,
    ghost: null,
    dragLine: null,
  };
  if (state.tool === 'spawn') {
    const part = partById(state.partId);
    const key = `${part.id}:${state.spawnAngle}`;
    if (state.ghostKey !== key) {
      state.ghostKey = key;
      state.ghostBody = part.make(-9999, -9999, state.spawnAngle);
    }
    const ghost = state.ghostBody;
    view.ghost = {
      x: input.mouse.x,
      y: input.mouse.y,
      angle: state.spawnAngle,
      radius: ghost.kind === 'circle' ? ghost.radius : 0,
      verts: ghost.kind === 'poly' ? ghost.verts : null,
    };
  }
  if (state.dragTarget) {
    view.dragLine = {
      x1: state.dragTarget.body.x,
      y1: state.dragTarget.body.y,
      x2: input.mouse.x,
      y2: input.mouse.y,
    };
  }
  ctx.clearRect(0, 0, W, H);
  renderer.draw(ctx, world, view);
}

function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  groundY = H - 58;
  canvas.width = W;
  canvas.height = H;
}
window.addEventListener('resize', resize);
resize();

// --- staged scenes for screenshots (real gameplay, scripted timing) ---------

const params = new URLSearchParams(window.location.search);
const startScene = params.get('scene') || 'yard';
loadScene(SCENES[startScene] ? startScene : 'yard');
selectPart('crate');
setTool('move');

const shot = params.get('shot');
if (shot === 'cover' || shot === 'launch') {
  setTimeout(() => fireCatapult(), shot === 'cover' ? 1000 : 600);
}
if (shot === 'collapse') {
  setTimeout(() => {
    if (state.refs && state.refs.bomb) state.refs.bomb.custom.fuse = 0.45;
  }, 700);
}
if (shot === 'rover' || params.get('drive') === '1') {
  state.autoDrive = 1;
}

window.__crumble = {
  world,
  renderer,
  state,
  loadScene,
  fireCatapult,
  reloadCatapult,
  spawnPart,
  explodeAt: (x, y) => {
    renderer.explosion(x, y);
    world.explode(x, y, 220, 560);
  },
  setAutoDrive: (v) => {
    state.autoDrive = v;
  },
  step: (seconds) => {
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) {
      world.step(1 / 60);
      update(1 / 60);
    }
  },
};

requestAnimationFrame(frame);
updateScore();
