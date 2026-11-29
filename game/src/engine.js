// engine.js — a small 2D rigid-body physics engine written for Crumbleworks.
// Bodies are convex polygons or circles. Contacts are found with the
// separating-axis test, resolved with sequential impulses, friction and a
// little restitution, and stacks are calmed by contact persistence + sleep.
// Point constraints act as axles, pins and ropes between bodies.

export class Body {
  constructor(options) {
    this.id = options.id;
    this.kind = options.kind; // 'poly' or 'circle'
    this.x = options.x;
    this.y = options.y;
    this.angle = options.angle || 0;
    this.vx = 0;
    this.vy = 0;
    this.spin = 0; // angular velocity, rad/s
    this.verts = options.verts || null; // local-space vertices for polygons
    this.radius = options.radius || 0;
    this.isStatic = !!options.isStatic;
    this.density = options.density || 1;
    this.friction = options.friction !== undefined ? options.friction : 0.6;
    this.restitution = options.restitution !== undefined ? options.restitution : 0.05;
    this.gravityScale = options.gravityScale !== undefined ? options.gravityScale : 1;
    this.drag = options.drag || 0;
    this.material = options.material || 'wood';
    this.tag = options.tag || '';
    this.label = options.label || '';
    this.sleeping = false;
    this.sleepTimer = 0;
    this.touchingGround = false;
    this.impact = 0; // strongest contact impulse this step, for effects
    this.custom = options.custom || null; // game-specific payload (bomb fuse, star home...)
    this.computeMass();
  }

  computeMass() {
    if (this.isStatic) {
      this.mass = Infinity;
      this.invMass = 0;
      this.inertia = Infinity;
      this.invInertia = 0;
      return;
    }
    let area;
    if (this.kind === 'circle') {
      area = Math.PI * this.radius * this.radius;
      this.inertia = 0.5 * area * this.radius * this.radius * this.density * 0.01;
    } else {
      // Shoelace area + polygon inertia about the centroid (verts are centred).
      let a = 0;
      let num = 0;
      const v = this.verts;
      for (let i = 0; i < v.length; i++) {
        const p = v[i];
        const q = v[(i + 1) % v.length];
        const cross = p.x * q.y - q.x * p.y;
        a += cross;
        num += cross * (p.x * q.x + p.x * p.x + q.x * q.x + p.y * q.y + p.y * p.y + q.y * q.y);
      }
      area = Math.abs(a) * 0.5;
      this.inertia = Math.max(1, (this.density * 0.01 / 12) * Math.abs(num) * 0.5);
    }
    this.mass = Math.max(0.2, area * this.density * 0.01);
    this.invMass = 1 / this.mass;
    this.invInertia = 1 / this.inertia;
  }

  worldVerts() {
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    return this.verts.map((p) => ({
      x: this.x + p.x * cos - p.y * sin,
      y: this.y + p.x * sin + p.y * cos,
    }));
  }

  localPoint(wx, wy) {
    const cos = Math.cos(-this.angle);
    const sin = Math.sin(-this.angle);
    const dx = wx - this.x;
    const dy = wy - this.y;
    return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
  }

  toWorld(p) {
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    return { x: this.x + p.x * cos - p.y * sin, y: this.y + p.x * sin + p.y * cos };
  }

  velocityAt(wx, wy) {
    const rx = wx - this.x;
    const ry = wy - this.y;
    return { x: this.vx - this.spin * ry, y: this.vy + this.spin * rx };
  }

  applyImpulse(jx, jy, wx, wy) {
    if (this.isStatic) return;
    this.wake();
    this.vx += jx * this.invMass;
    this.vy += jy * this.invMass;
    const rx = wx - this.x;
    const ry = wy - this.y;
    this.spin += (rx * jy - ry * jx) * this.invInertia;
  }

  wake(full) {
    // The light form only clears the flag: the contact solver prods
    // every resting body with a small gravity-cancelling impulse each
    // substep, and if that reset the timer no stack would ever fall
    // asleep. A FULL wake (explosion, grab, catapult firing) also
    // resets the timer — otherwise a body that slept earlier re-sleeps
    // the instant its speed dips, even in the middle of a throw.
    this.sleeping = false;
    if (full) this.sleepTimer = 0;
  }
}

let nextBodyId = 1;
export function makeBody(options) {
  options.id = nextBodyId++;
  return new Body(options);
}

export function boxVerts(w, h) {
  const x = w / 2;
  const y = h / 2;
  return [
    { x: -x, y: -y },
    { x: x, y: -y },
    { x: x, y: y },
    { x: -x, y: y },
  ];
}

export function regularVerts(radius, sides) {
  const verts = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
    verts.push({ x: Math.cos(a) * radius, y: Math.sin(a) * radius });
  }
  return verts;
}

// --- collision helpers -----------------------------------------------------

function polyAxes(verts) {
  const axes = [];
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    const len = Math.hypot(ex, ey) || 1;
    axes.push({ x: -ey / len, y: ex / len });
  }
  return axes;
}

function projectVerts(verts, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of verts) {
    const d = p.x * axis.x + p.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function pointInPoly(px, py, verts) {
  // Convex polygons only: the point is inside when it is on the inner side
  // of every edge (verts are wound counter-clockwise in local space, but the
  // world transform may flip them, so test both signs consistently).
  let sign = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const cross = (q.x - p.x) * (py - p.y) - (q.y - p.y) * (px - p.x);
    if (cross !== 0) {
      if (sign === 0) sign = Math.sign(cross);
      else if (Math.sign(cross) !== sign) return false;
    }
  }
  return true;
}

function collidePolyPoly(a, b) {
  const va = a.worldVerts();
  const vb = b.worldVerts();
  let bestAxis = null;
  let bestOverlap = Infinity;
  for (const axis of [...polyAxes(va), ...polyAxes(vb)]) {
    const pa = projectVerts(va, axis);
    const pb = projectVerts(vb, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Orient the normal from a to b.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (bestAxis.x * dx + bestAxis.y * dy < 0) {
    bestAxis = { x: -bestAxis.x, y: -bestAxis.y };
  }
  // Contact points: vertices of either polygon inside the other.
  const points = [];
  for (const p of va) if (pointInPoly(p.x, p.y, vb)) points.push(p);
  for (const p of vb) if (pointInPoly(p.x, p.y, va)) points.push(p);
  if (points.length === 0) {
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  if (points.length > 2) {
    // Keep the two most separated points for a stable contact patch.
    let far = [points[0], points[1]];
    let farD = -1;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const d = (points[i].x - points[j].x) ** 2 + (points[i].y - points[j].y) ** 2;
        if (d > farD) {
          farD = d;
          far = [points[i], points[j]];
        }
      }
    }
    points.length = 0;
    points.push(far[0], far[1]);
  }
  return points.map((p) => ({ x: p.x, y: p.y, nx: bestAxis.x, ny: bestAxis.y, depth: bestOverlap }));
}

function collideCirclePoly(circle, poly, flip) {
  const verts = poly.worldVerts();
  const local = poly.localPoint(circle.x, circle.y);
  // Closest point on the polygon to the circle centre, in local space.
  let closest = null;
  let closestD2 = Infinity;
  const lv = poly.verts;
  for (let i = 0; i < lv.length; i++) {
    const p = lv[i];
    const q = lv[(i + 1) % lv.length];
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    const len2 = ex * ex + ey * ey || 1;
    let t = ((local.x - p.x) * ex + (local.y - p.y) * ey) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = p.x + ex * t;
    const cy = p.y + ey * t;
    const d2 = (local.x - cx) ** 2 + (local.y - cy) ** 2;
    if (d2 < closestD2) {
      closestD2 = d2;
      closest = { x: cx, y: cy };
    }
  }
  const inside = pointInPoly(circle.x, circle.y, verts);
  const dist = Math.sqrt(closestD2);
  const worldClosest = poly.toWorld(closest);
  if (!inside && dist > circle.radius) return null;
  let nx;
  let ny;
  let depth;
  if (inside) {
    // Centre inside the polygon: the way out is TOWARD the nearest edge
    // point (from the centre to that point), and the centre must travel
    // the distance to the edge plus its own radius to be fully clear.
    // (Using centre-minus-edge here points deeper in and wedges the
    // circle into the polygon with a useless contact.)
    nx = worldClosest.x - circle.x;
    ny = worldClosest.y - circle.y;
    const l = Math.hypot(nx, ny);
    if (l < 0.0001) {
      // Centre exactly on an edge: fall back to centre-to-centre.
      nx = circle.x - poly.x;
      ny = circle.y - poly.y;
      const l2 = Math.hypot(nx, ny) || 1;
      nx /= l2;
      ny /= l2;
    } else {
      nx /= l;
      ny /= l;
    }
    depth = circle.radius + dist;
  } else {
    nx = (circle.x - worldClosest.x) / dist;
    ny = (circle.y - worldClosest.y) / dist;
    depth = circle.radius - dist;
  }
  // Normal should point from poly to circle; flip when argument order swaps.
  const sign = flip ? -1 : 1;
  return [{
    x: worldClosest.x,
    y: worldClosest.y,
    nx: nx * sign,
    ny: ny * sign,
    depth,
  }];
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const depth = a.radius + b.radius - dist;
  if (depth <= 0) return null;
  const nx = dist > 0.0001 ? dx / dist : 1;
  const ny = dist > 0.0001 ? dy / dist : 0;
  return [{
    x: a.x + nx * (a.radius - depth / 2),
    y: a.y + ny * (a.radius - depth / 2),
    nx,
    ny,
    depth,
  }];
}

export function collideBodies(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') return collideCircleCircle(a, b);
  if (a.kind === 'poly' && b.kind === 'poly') return collidePolyPoly(a, b);
  if (a.kind === 'circle' && b.kind === 'poly') {
    const contacts = collideCirclePoly(a, b, false);
    if (!contacts) return null;
    // collideCirclePoly returns the normal pointing from poly to circle;
    // contacts need the normal from a (circle) to b (poly): reverse it.
    return contacts.map((c) => ({ ...c, nx: -c.nx, ny: -c.ny }));
  }
  // a is poly, b is circle: normal from poly to circle is already a -> b.
  return collideCirclePoly(b, a, false);
}

// --- the world -------------------------------------------------------------

export class World {
  constructor() {
    this.bodies = [];
    this.constraints = []; // {a, b, localA, localB, maxLength|null}
    this.gravity = 1500; // px/s^2, pointing down
    this.time = 0;
    this.onImpact = null; // (bodyA, bodyB, strength, x, y) => void
  }

  add(body) {
    this.bodies.push(body);
    return body;
  }

  remove(body) {
    this.bodies = this.bodies.filter((b) => b !== body);
    this.constraints = this.constraints.filter((c) => c.a !== body && c.b !== body);
  }

  pin(a, b, localA, localB, maxLength) {
    const constraint = { a, b, localA, localB, maxLength: maxLength || 0 };
    this.constraints.push(constraint);
    return constraint;
  }

  unpin(constraint) {
    this.constraints = this.constraints.filter((c) => c !== constraint);
  }

  explode(x, y, radius, power) {
    for (const body of this.bodies) {
      if (body.isStatic) continue;
      const dx = body.x - x;
      const dy = body.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius) continue;
      const fall = 1 - dist / radius;
      const strength = power * fall;
      const nx = dist > 1 ? dx / dist : 0;
      const ny = dist > 1 ? dy / dist : -1;
      body.wake(true);
      body.vx += nx * strength;
      body.vy += ny * strength - 160 * fall;
      body.spin += (Math.random() - 0.5) * 9 * fall;
    }
  }

  step(dt) {
    // Four substeps: resting stacks need the contact solver to converge
    // tightly every frame, or a small leftover spin walks them apart.
    // Once a stack has settled it falls asleep and costs nothing.
    const substeps = 4;
    const h = dt / substeps;
    for (let s = 0; s < substeps; s++) this.substep(h);
    this.time += dt;
  }

  substep(h) {
    // Integrate forces and positions.
    for (const body of this.bodies) {
      body.impact = 0;
      if (body.isStatic || body.sleeping) continue;
      body.vy += this.gravity * body.gravityScale * h;
      if (body.drag > 0) {
        const damp = Math.max(0, 1 - body.drag * h);
        body.vx *= damp;
        body.vy *= damp;
        body.spin *= Math.max(0, 1 - body.drag * 0.6 * h);
      }
      body.x += body.vx * h;
      body.y += body.vy * h;
      body.angle += body.spin * h;
    }

    // Find contacts.
    const contacts = [];
    const bodies = this.bodies;
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        if (a.isStatic && b.isStatic) continue;
        if (a.sleeping && b.sleeping) continue;
        // Cheap bounding-circle rejection.
        const ra = a.kind === 'circle' ? a.radius : a.boundingRadius || (a.boundingRadius = Math.max(...a.verts.map((p) => Math.hypot(p.x, p.y))));
        const rb = b.kind === 'circle' ? b.radius : b.boundingRadius || (b.boundingRadius = Math.max(...b.verts.map((p) => Math.hypot(p.x, p.y))));
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
        const hits = collideBodies(a, b);
        if (!hits) continue;
        if (a.sleeping || b.sleeping) {
          const other = a.sleeping ? b : a;
          if (Math.abs(other.vx) + Math.abs(other.vy) > 30) {
            a.wake();
            b.wake();
          }
        }
        for (const hit of hits) contacts.push({ a, b, ...hit });
      }
    }

    // Solve contacts: several relaxation passes of impulses + correction.
    // Twenty passes bring a resting corner contact's leftover spin down
    // to nearly nothing; with fewer, tall stacks slowly screw themselves
    // apart before they can fall asleep. Constraint VELOCITY is solved in
    // the same passes, but constraint POSITIONS are corrected only once,
    // afterwards: correcting inside every pass makes pin joints oscillate
    // and bleed all their spin within a step.
    const iterations = 20;
    for (let it = 0; it < iterations; it++) {
      for (const c of contacts) this.solveContact(c, it === 0);
    }
    // Pins get their own passes AFTER contacts, under-relaxed: several
    // pins on one body (a catapult arm carries three) solved at full
    // strength in the same loop as contacts oscillate — each pin's
    // impulse wrecks the next pin's velocities, the corrections grow
    // instead of shrinking, and a throw can die in one substep. Half
    // strength converges where full strength diverges.
    for (let it = 0; it < 12; it++) {
      for (const c of this.constraints) this.solveConstraintVelocity(c);
    }
    for (const c of this.constraints) this.correctConstraintPosition(c);
    // Positional correction to bleed off penetration.
    for (const c of contacts) {
      const totalInv = c.a.invMass + c.b.invMass;
      if (totalInv === 0) continue;
      const percent = 0.55;
      const slop = 0.6;
      const mag = (Math.max(c.depth - slop, 0) / totalInv) * percent;
      if (!c.a.isStatic && !c.a.sleeping) {
        c.a.x -= c.nx * mag * c.a.invMass;
        c.a.y -= c.ny * mag * c.a.invMass;
      }
      if (!c.b.isStatic && !c.b.sleeping) {
        c.b.x += c.nx * mag * c.b.invMass;
        c.b.y += c.ny * mag * c.b.invMass;
      }
    }

    // Sleep bookkeeping: slow bodies with a mostly-vertical contact drift
    // off. The timer decays instead of resetting, because a body resting
    // exactly at the contact slop flickers in and out of contact between
    // substeps and would never accumulate a full reset-based timer.
    for (const body of this.bodies) {
      if (body.isStatic || body.sleeping) continue;
      const speed2 = body.vx * body.vx + body.vy * body.vy;
      const resting = contacts.some((c) => (c.a === body || c.b === body) && Math.abs(c.ny) > 0.4);
      if (speed2 < 26 * 26 && Math.abs(body.spin) < 0.25 && resting) {
        body.sleepTimer += h;
        if (body.sleepTimer > 0.45) {
          body.sleeping = true;
          body.vx = 0;
          body.vy = 0;
          body.spin = 0;
        }
      } else {
        body.sleepTimer = Math.max(0, body.sleepTimer - h * 2);
      }
    }
  }

  solveContact(c, firstPass) {
    const a = c.a;
    const b = c.b;
    const va = a.velocityAt(c.x, c.y);
    const vb = b.velocityAt(c.x, c.y);
    const rvx = vb.x - va.x;
    const rvy = vb.y - va.y;
    const velAlongNormal = rvx * c.nx + rvy * c.ny;
    const ra = { x: c.x - a.x, y: c.y - a.y };
    const rb = { x: c.x - b.x, y: c.y - b.y };
    const raCrossN = ra.x * c.ny - ra.y * c.nx;
    const rbCrossN = rb.x * c.ny - rb.y * c.nx;
    const massNormal = a.invMass + b.invMass + a.invInertia * raCrossN * raCrossN + b.invInertia * rbCrossN * rbCrossN;
    if (massNormal === 0) return;
    if (velAlongNormal < 0) {
      const restitution = Math.abs(velAlongNormal) > 90 ? Math.max(a.restitution, b.restitution) : 0;
      let jimp = (-(1 + restitution) * velAlongNormal) / massNormal;
      jimp /= 1; // per-contact share; multiple contacts split naturally over iterations
      const jx = jimp * c.nx;
      const jy = jimp * c.ny;
      if (!a.isStatic && !a.sleeping) a.applyImpulse(-jx, -jy, c.x, c.y);
      if (!b.isStatic && !b.sleeping) b.applyImpulse(jx, jy, c.x, c.y);
      if (firstPass) {
        const strength = Math.abs(jimp) * (a.mass === Infinity ? b.mass : Math.min(a.mass, b.mass === Infinity ? a.mass : b.mass));
        a.impact = Math.max(a.impact, Math.abs(velAlongNormal));
        b.impact = Math.max(b.impact, Math.abs(velAlongNormal));
        if (this.onImpact && Math.abs(velAlongNormal) > 130) {
          this.onImpact(a, b, Math.abs(velAlongNormal), c.x, c.y);
        }
        void strength;
      }
      // Friction, from the post-impulse relative velocity.
      const va2 = a.velocityAt(c.x, c.y);
      const vb2 = b.velocityAt(c.x, c.y);
      let tx = vb2.x - va2.x;
      let ty = vb2.y - va2.y;
      const vn = tx * c.nx + ty * c.ny;
      tx -= vn * c.nx;
      ty -= vn * c.ny;
      const tLen = Math.hypot(tx, ty);
      if (tLen > 0.001) {
        tx /= tLen;
        ty /= tLen;
        const raCrossT = ra.x * ty - ra.y * tx;
        const rbCrossT = rb.x * ty - rb.y * tx;
        const massTangent = a.invMass + b.invMass + a.invInertia * raCrossT * raCrossT + b.invInertia * rbCrossT * rbCrossT;
        let jt = (-(vb2.x - va2.x) * tx - (vb2.y - va2.y) * ty) / massTangent;
        const mu = Math.sqrt(a.friction * b.friction);
        const maxFriction = Math.abs(jimp) * mu;
        jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
        if (!a.isStatic && !a.sleeping) a.applyImpulse(-jt * tx, -jt * ty, c.x, c.y);
        if (!b.isStatic && !b.sleeping) b.applyImpulse(jt * tx, jt * ty, c.x, c.y);
      }
    }
  }

  // The velocity half of a pin: a true 2D point constraint (the Box2D
  // revolute-joint solve). An earlier 1D version cancelled only the
  // velocity component along the anchors' separation line; the
  // uncancelled radial component let a spinning assembly's energy leak
  // away through the positional correction until a catapult arm stalled
  // mid-swing at the same angle every time. Solving both axes with the
  // full 2x2 effective-mass matrix keeps pinned rotation honest.
  // Ropes (maxLength > 0) still use the 1D form, only when taut.
  solveConstraintVelocity(c) {
    const pa = c.a.toWorld(c.localA);
    const pb = c.b.toWorld(c.localB);
    let dx = pb.x - pa.x;
    let dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    if (c.maxLength > 0) {
      if (dist <= c.maxLength || dist < 0.0001) return; // a rope only pulls taut
      dx /= dist;
      dy /= dist;
      const va = c.a.velocityAt(pa.x, pa.y);
      const vb = c.b.velocityAt(pb.x, pb.y);
      const rel = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
      if (rel === 0) return;
      const raCross = (pa.x - c.a.x) * dy - (pa.y - c.a.y) * dx;
      const rbCross = (pb.x - c.b.x) * dy - (pb.y - c.b.y) * dx;
      const k = c.a.invMass + c.b.invMass
        + c.a.invInertia * raCross * raCross
        + c.b.invInertia * rbCross * rbCross;
      if (k === 0) return;
      const impulse = -rel / k;
      if (!c.a.isStatic) c.a.applyImpulse(-impulse * dx, -impulse * dy, pa.x, pa.y);
      if (!c.b.isStatic) c.b.applyImpulse(impulse * dx, impulse * dy, pb.x, pb.y);
      return;
    }
    const va = c.a.velocityAt(pa.x, pa.y);
    const vb = c.b.velocityAt(pb.x, pb.y);
    const relX = vb.x - va.x;
    const relY = vb.y - va.y;
    if (relX === 0 && relY === 0) return;
    const rax = pa.x - c.a.x;
    const ray = pa.y - c.a.y;
    const rbx = pb.x - c.b.x;
    const rby = pb.y - c.b.y;
    const ima = c.a.invMass;
    const imb = c.b.invMass;
    const iia = c.a.invInertia;
    const iib = c.b.invInertia;
    const k11 = ima + imb + iia * ray * ray + iib * rby * rby;
    const k22 = ima + imb + iia * rax * rax + iib * rbx * rbx;
    const k12 = -(iia * rax * ray + iib * rbx * rby);
    const det = k11 * k22 - k12 * k12;
    if (Math.abs(det) < 1e-12) return;
    // lambda = -K^-1 * rel, the impulse that zeroes the relative
    // velocity of the two anchor points in both axes at once.
    const lx = (-relX * k22 + relY * k12) / det;
    const ly = (relX * k12 - relY * k11) / det;
    if (!c.a.isStatic) c.a.applyImpulse(-lx, -ly, pa.x, pa.y);
    if (!c.b.isStatic) c.b.applyImpulse(lx, ly, pb.x, pb.y);
  }

  // The position half, run once per substep: pull the anchors together
  // (or back to rope length), split by inverse mass.
  correctConstraintPosition(c) {
    const pa = c.a.toWorld(c.localA);
    const pb = c.b.toWorld(c.localB);
    let dx = pb.x - pa.x;
    let dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.0001) return;
    if (c.maxLength > 0 && dist <= c.maxLength) return;
    dx /= dist;
    dy /= dist;
    const error = c.maxLength > 0 ? dist - c.maxLength : dist;
    const totalInv = c.a.invMass + c.b.invMass;
    if (totalInv === 0) return;
    const corr = (error / totalInv) * 0.7;
    if (!c.a.isStatic) {
      c.a.x += dx * corr * c.a.invMass;
      c.a.y += dy * corr * c.a.invMass;
      c.a.wake();
    }
    if (!c.b.isStatic) {
      c.b.x -= dx * corr * c.b.invMass;
      c.b.y -= dy * corr * c.b.invMass;
      c.b.wake();
    }
  }
}
