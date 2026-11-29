// input.js — mouse and keyboard for Crumbleworks. It translates raw
// pointer events into game verbs (grab, drag, throw, spawn, blast, erase)
// and keeps the held-key set the drive and shortcut logic reads.

export class Input {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks;
    this.mouse = { x: 0, y: 0, down: false };
    this.keys = new Set();
    this.dragBody = null;
    this.dragOffset = { x: 0, y: 0 };
    this.dragHistory = [];
    this.spawnAngle = 0;

    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.spawnAngle += Math.sign(e.deltaY) * (Math.PI / 12);
      this.hooks.onRotate(this.spawnAngle);
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.hooks.onKey(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  position(e) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  onDown(e) {
    const p = this.position(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.down = true;
    const tool = this.hooks.getTool();
    if (e.button === 2) {
      this.hooks.onErase(p.x, p.y);
      return;
    }
    if (tool === 'spawn') {
      this.hooks.onSpawn(p.x, p.y, this.spawnAngle);
    } else if (tool === 'blast') {
      this.hooks.onBlast(p.x, p.y);
    } else if (tool === 'erase') {
      this.hooks.onErase(p.x, p.y);
    } else {
      const body = this.hooks.bodyAt(p.x, p.y);
      if (body && !body.isStatic) {
        this.dragBody = body;
        body.wake();
        this.dragOffset = { x: body.x - p.x, y: body.y - p.y };
        this.dragHistory = [{ x: p.x, y: p.y, t: performance.now() }];
        this.hooks.onGrab(body, p.x, p.y);
      }
    }
  }

  onMove(e) {
    const p = this.position(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    if (this.dragBody) {
      this.dragHistory.push({ x: p.x, y: p.y, t: performance.now() });
      if (this.dragHistory.length > 8) this.dragHistory.shift();
      this.hooks.onDrag(this.dragBody, p.x + this.dragOffset.x, p.y + this.dragOffset.y);
    }
  }

  onUp() {
    this.mouse.down = false;
    if (this.dragBody) {
      // A throw: fling the body with the pointer's recent velocity.
      const now = performance.now();
      const recent = this.dragHistory.filter((h) => now - h.t < 90);
      let vx = 0;
      let vy = 0;
      if (recent.length >= 2) {
        const first = recent[0];
        const last = recent[recent.length - 1];
        const dt = Math.max(16, last.t - first.t) / 1000;
        vx = (last.x - first.x) / dt;
        vy = (last.y - first.y) / dt;
        const speed = Math.hypot(vx, vy);
        const maxSpeed = 1500;
        if (speed > maxSpeed) {
          vx = (vx / speed) * maxSpeed;
          vy = (vy / speed) * maxSpeed;
        }
      }
      this.hooks.onRelease(this.dragBody, vx, vy);
      this.dragBody = null;
    }
  }

  rotateGhost(direction) {
    this.spawnAngle += direction * (Math.PI / 12);
    this.hooks.onRotate(this.spawnAngle);
  }
}
