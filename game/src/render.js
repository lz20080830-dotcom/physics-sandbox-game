// render.js — all of Crumbleworks' drawing: the yard, the sky, every
// material's texture, impact dust, explosion flashes and motion trails.
// Nothing here touches the physics; it only reads body positions.

export class Renderer {
  constructor() {
    this.particles = [];
    this.trails = new Map(); // body id -> [{x, y, life}]
    this.shake = 0;
    this.flash = 0;
  }

  dust(x, y, strength) {
    const count = Math.min(10, 2 + Math.floor(strength / 60));
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 90,
        vy: -Math.random() * 90 - 20,
        life: 0.5 + Math.random() * 0.4,
        age: 0,
        size: 3 + Math.random() * 6,
        color: '210, 180, 130',
      });
    }
  }

  explosion(x, y) {
    this.shake = Math.min(16, this.shake + 13);
    this.flash = 0.9;
    for (let i = 0; i < 42; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 520;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 120,
        life: 0.45 + Math.random() * 0.6,
        age: 0,
        size: 3 + Math.random() * 8,
        color: Math.random() < 0.55 ? '255, 160, 60' : '120, 110, 105',
      });
    }
  }

  update(dt) {
    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 500 * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    this.shake *= Math.pow(0.001, dt);
    if (this.shake < 0.05) this.shake = 0;
    this.flash = Math.max(0, this.flash - dt * 2.4);
  }

  draw(ctx, world, view) {
    const W = view.width;
    const H = view.height;
    const groundY = view.groundY;
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    this.drawBackdrop(ctx, W, H, groundY);
    // Motion trails for anything moving fast (the flying ball, debris).
    for (const body of world.bodies) {
      if (body.isStatic) continue;
      const speed = Math.hypot(body.vx, body.vy);
      let trail = this.trails.get(body.id);
      if (speed > 420) {
        if (!trail) {
          trail = [];
          this.trails.set(body.id, trail);
        }
        trail.push({ x: body.x, y: body.y });
        if (trail.length > 14) trail.shift();
        ctx.strokeStyle = body.material === 'rubber' ? 'rgba(255,120,100,0.55)' : 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        trail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      } else if (trail) {
        trail.shift();
        if (trail.length === 0) this.trails.delete(body.id);
      }
    }
    for (const body of world.bodies) this.drawBody(ctx, body, view.time);
    // Particles on top of the world.
    for (const p of this.particles) {
      const fade = 1 - p.age / p.life;
      ctx.fillStyle = `rgba(${p.color},${(fade * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 190, 90, ${(this.flash * 0.22).toFixed(3)})`;
      ctx.fillRect(-20, -20, W + 40, H + 40);
    }
    ctx.restore();
    if (view.ghost) this.drawGhost(ctx, view.ghost);
    if (view.dragLine) {
      ctx.strokeStyle = 'rgba(255, 235, 170, 0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(view.dragLine.x1, view.dragLine.y1);
      ctx.lineTo(view.dragLine.x2, view.dragLine.y2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  drawBackdrop(ctx, W, H, groundY) {
    const sky = ctx.createLinearGradient(0, 0, 0, groundY);
    sky.addColorStop(0, '#7ec3e8');
    sky.addColorStop(0.7, '#bfe3f2');
    sky.addColorStop(1, '#e8f3e2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Sun and clouds.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(W - 130, 84, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 77, 0.3)';
    ctx.beginPath();
    ctx.arc(W - 130, 84, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const [cx, cy, s] of [[220, 70, 1], [560, 44, 0.7], [900, 96, 1.2], [1180, 52, 0.8]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 22 * s, 0, Math.PI * 2);
      ctx.arc(cx + 24 * s, cy + 4 * s, 17 * s, 0, Math.PI * 2);
      ctx.arc(cx - 25 * s, cy + 5 * s, 15 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills and a builder's crane silhouette.
    ctx.fillStyle = '#9dc98f';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.quadraticCurveTo(W * 0.25, groundY - 130, W * 0.5, groundY);
    ctx.quadraticCurveTo(W * 0.75, groundY - 110, W, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 100, 110, 0.55)';
    ctx.lineWidth = 6;
    const craneX = W * 0.82;
    ctx.beginPath();
    ctx.moveTo(craneX, groundY - 10);
    ctx.lineTo(craneX, groundY - 240);
    ctx.lineTo(craneX - 170, groundY - 240);
    ctx.moveTo(craneX, groundY - 240);
    ctx.lineTo(craneX + 60, groundY - 240);
    ctx.moveTo(craneX - 120, groundY - 240);
    ctx.lineTo(craneX - 120, groundY - 196);
    ctx.stroke();
    ctx.fillStyle = 'rgba(90, 100, 110, 0.55)';
    ctx.fillRect(craneX - 134, groundY - 196, 28, 20);
    // Ground: grass strip over packed dirt with speckles.
    ctx.fillStyle = '#7a5c33';
    ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = '#58a34c';
    ctx.fillRect(0, groundY, W, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    for (let x = 12; x < W; x += 46) {
      ctx.fillRect(x, groundY + 22 + ((x * 7) % 13), 9, 4);
    }
  }

  drawGhost(ctx, ghost) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle || 0);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#2b6cb0';
    ctx.lineWidth = 2;
    if (ghost.radius) {
      ctx.beginPath();
      ctx.arc(0, 0, ghost.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (ghost.verts) {
      ctx.beginPath();
      ghost.verts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawBody(ctx, body, time) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    // Soft shadow on the ground is faked with a dark underlay offset.
    ctx.shadowColor = 'rgba(30, 40, 20, 0.25)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 4;
    switch (body.material) {
      case 'wood': this.drawWoodBox(ctx, body, '#bd843c', '#8a5a24'); break;
      case 'timber': this.drawWoodBox(ctx, body, '#96682c', '#6e4a1c'); break;
      case 'stone': this.drawStone(ctx, body); break;
      case 'rubber': this.drawBall(ctx, body, '#e0483e', '#b02a22'); break;
      case 'metal': this.drawMetal(ctx, body); break;
      case 'wheel': this.drawWheel(ctx, body); break;
      case 'balloon': this.drawBalloon(ctx, body, time); break;
      case 'bomb': this.drawBomb(ctx, body, time); break;
      case 'star': this.drawStarBlock(ctx, body); break;
      case 'catapult':
        if (body.tag === 'bucket-lip') this.drawWoodBox(ctx, body, '#8a5a24', '#6e4a1c');
        else this.drawCatapultArm(ctx, body);
        break;
      case 'ground': this.drawGroundSlab(ctx, body); break;
      default: this.drawWoodBox(ctx, body, '#bd843c', '#8a5a24');
    }
    ctx.restore();
    if (body.sleeping) {
      ctx.fillStyle = 'rgba(40, 60, 90, 0.65)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('z', body.x + 12, body.y - 14);
    }
  }

  boxPath(ctx, body) {
    ctx.beginPath();
    body.verts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
  }

  drawWoodBox(ctx, body, fill, edge) {
    this.boxPath(ctx, body);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Grain lines along the long axis + corner nails.
    const w = Math.max(...body.verts.map((p) => p.x)) * 2;
    const h = Math.max(...body.verts.map((p) => p.y)) * 2;
    ctx.strokeStyle = 'rgba(90, 55, 15, 0.35)';
    ctx.lineWidth = 1.4;
    const horizontal = w >= h;
    const lines = Math.max(1, Math.floor(Math.min(w, h) / 13));
    for (let i = 1; i <= lines; i++) {
      const t = (i / (lines + 1) - 0.5) * Math.min(w, h);
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(-w / 2 + 4, t);
        ctx.lineTo(w / 2 - 4, t);
      } else {
        ctx.moveTo(t, -h / 2 + 4);
        ctx.lineTo(t, h / 2 - 4);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(60, 38, 10, 0.7)';
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sx * (w / 2 - 6), sy * (h / 2 - 6), 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Crate cross-brace on square crates.
    if (Math.abs(w - h) < 6 && w > 26) {
      ctx.strokeStyle = 'rgba(90, 55, 15, 0.4)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 3, -h / 2 + 3);
      ctx.lineTo(w / 2 - 3, h / 2 - 3);
      ctx.moveTo(w / 2 - 3, -h / 2 + 3);
      ctx.lineTo(-w / 2 + 3, h / 2 - 3);
      ctx.stroke();
    }
  }

  drawStone(ctx, body) {
    ctx.beginPath();
    ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#8d9299';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#5f646b';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(-body.radius * 0.3, -body.radius * 0.35, body.radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,42,46,0.35)';
    for (const [sx, sy] of [[0.4, 0.3], [-0.1, 0.55], [0.62, -0.28]]) {
      ctx.beginPath();
      ctx.arc(body.radius * sx, body.radius * sy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBall(ctx, body, fill, edge) {
    ctx.beginPath();
    ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, body.radius * 0.62, 0.4, 2.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(-body.radius * 0.35, -body.radius * 0.4, body.radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  drawMetal(ctx, body) {
    if (body.kind === 'circle') {
      this.drawBall(ctx, body, '#7f8c99', '#4d5866');
      return;
    }
    this.boxPath(ctx, body);
    const grad = ctx.createLinearGradient(0, -20, 0, 20);
    grad.addColorStop(0, '#aeb9c4');
    grad.addColorStop(0.5, '#828f9d');
    grad.addColorStop(1, '#67727f');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#454f5a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    const w = Math.max(...body.verts.map((p) => p.x)) * 2;
    const h = Math.max(...body.verts.map((p) => p.y)) * 2;
    ctx.fillStyle = 'rgba(40, 48, 58, 0.8)';
    const rivets = Math.max(2, Math.floor(w / 34));
    for (let i = 0; i < rivets; i++) {
      const x = -w / 2 + 8 + (i * (w - 16)) / Math.max(1, rivets - 1);
      for (const sy of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(x, sy * (h / 2 - 5), 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (body.tag === 'rover') {
      // A little cab and flag so the rover reads as a vehicle.
      ctx.fillStyle = '#3f6d8e';
      ctx.fillRect(-6, -26, 34, 17);
      ctx.strokeStyle = '#2c4d66';
      ctx.strokeRect(-6, -26, 34, 17);
      ctx.fillStyle = '#bfe6ff';
      ctx.fillRect(-1, -23, 12, 11);
      ctx.strokeStyle = '#5a4632';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-34, -10);
      ctx.lineTo(-34, -38);
      ctx.stroke();
      ctx.fillStyle = '#e0483e';
      ctx.beginPath();
      ctx.moveTo(-34, -38);
      ctx.lineTo(-16, -32);
      ctx.lineTo(-34, -26);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawWheel(ctx, body) {
    ctx.beginPath();
    ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#33383e';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#191d21';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#c8ccd2';
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * body.radius * 0.78, -Math.sin(a) * body.radius * 0.78);
      ctx.lineTo(Math.cos(a) * body.radius * 0.78, Math.sin(a) * body.radius * 0.78);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, body.radius * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#e8b13c';
    ctx.fill();
  }

  drawBalloon(ctx, body, time) {
    const hue = ['#ef6aa5', '#f28c4b', '#5db3e8'][(body.id % 3 + 3) % 3];
    ctx.beginPath();
    ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
    ctx.fillStyle = hue;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(120, 40, 60, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(-body.radius * 0.35, -body.radius * 0.4, body.radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
    // A wiggly string hanging below.
    ctx.strokeStyle = 'rgba(60, 50, 40, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, body.radius);
    for (let i = 1; i <= 4; i++) {
      ctx.lineTo(Math.sin(time * 3 + i * 1.4 + body.id) * 4, body.radius + i * 7);
    }
    ctx.stroke();
  }

  drawBomb(ctx, body, time) {
    ctx.beginPath();
    ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#26262b';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#0c0c0f';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(-5, -6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c33';
    ctx.fillRect(-body.radius, -3, body.radius * 2, 6);
    // Fuse and, when lit, a sputtering spark.
    ctx.strokeStyle = '#8a6b3a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(4, -body.radius + 2);
    ctx.quadraticCurveTo(10, -body.radius - 8, 16, -body.radius - 6);
    ctx.stroke();
    if (body.custom && body.custom.fuse >= 0) {
      const flicker = 3 + Math.random() * 4;
      ctx.fillStyle = '#ffcf4d';
      ctx.beginPath();
      ctx.arc(16, -body.radius - 6, flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff8c2e';
      ctx.beginPath();
      ctx.arc(16, -body.radius - 6, flicker * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawStarBlock(ctx, body) {
    this.boxPath(ctx, body);
    ctx.fillStyle = '#f2b93b';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#a87416';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // The star itself.
    ctx.beginPath();
    const R = 11;
    const r = 4.6;
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? R : r;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#fff3c4';
    ctx.fill();
    ctx.strokeStyle = '#a87416';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  drawCatapultArm(ctx, body) {
    this.drawWoodBox(ctx, body, '#a06a2c', '#6e4a1c');
    // The bucket's back wall is a separate welded body (tag bucket-lip)
    // drawn as a plain block; the arm itself just carries the bolt.
    const f = body.custom && body.custom.facing ? body.custom.facing : 1;
    // Pivot bolt.
    ctx.beginPath();
    ctx.arc(-16 * f, 0, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#454f5a';
    ctx.fill();
    ctx.strokeStyle = '#22282f';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  drawGroundSlab(ctx, body) {
    // Static scenery (ramps, pedestals, the catapult base) in packed earth
    // or timber tones; the big ground slab itself is drawn by the backdrop.
    const w = Math.max(...body.verts.map((p) => p.x)) * 2;
    const h = Math.max(...body.verts.map((p) => p.y)) * 2;
    if (w > 600) return; // the world ground: backdrop already painted it
    this.boxPath(ctx, body);
    ctx.fillStyle = body.material === 'timber' ? '#96682c' : '#8a6b42';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(60, 42, 18, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    void h;
  }
}
