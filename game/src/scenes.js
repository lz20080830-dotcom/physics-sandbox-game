// scenes.js — the pre-built set pieces of Crumbleworks: a working catapult,
// a drivable scrap rover, and the scene layouts that fill the yard so a
// first-time player (and the screenshots) see a living sandbox at once.

import { makeBody, boxVerts } from './engine.js';
import { partById, makeStar, makeStaticBox } from './parts.js';

export function addBounds(world, W, groundY) {
  const ground = makeStaticBox(W / 2, groundY + 22, W + 400, 44, 'ground');
  ground.tag = 'ground';
  world.add(ground);
  world.add(makeStaticBox(-24, groundY - 300, 48, 900, 'ground'));
  world.add(makeStaticBox(W + 24, groundY - 300, 48, 900, 'ground'));
  return ground;
}

// A catapult that really works: a pinned arm with a stone counterweight,
// held down by a latch pin. Fire it and the latch goes, the arm swings up
// into the stopper post, and the ball (pinned in the bucket until the arm
// is steep) is let go to fly.
// The catapult's ammunition: the spawnable rubber ball's heavier twin.
// A plain ball (density 0.8) arrives at a tower with too little momentum
// to trouble it; at density 2.2 the same throw knocks crates loose.
export function makeAmmo(x, y) {
  const body = makeBody({
    kind: 'circle',
    radius: 15,
    x,
    y,
    material: 'rubber',
    density: 2.2,
    friction: 0.4,
    restitution: 0.55,
  });
  body.tag = 'ammo';
  return body;
}

// The catapult's counterweight: a stone ball, but lead-filled — much
// denser than the spawnable boulder part, because its gravity torque
// about the pivot is what powers the throw.
export function makeCounterweight(x, y) {
  const body = makeBody({
    kind: 'circle',
    radius: 25,
    x,
    y,
    material: 'stone',
    density: 5.0,
    friction: 0.9,
    restitution: 0.05,
  });
  body.tag = 'counterweight';
  return body;
}

export function buildCatapult(world, cx, groundY, facing) {
  // Facing +1 (the default): the bucket sits on the +x side of the pivot
  // and the arm swings it up and over, throwing LEFT toward the towers
  // (scenes place their towers left of the catapult). Facing -1 mirrors
  // the whole machine and throws right.
  const f = facing === undefined ? 1 : facing;
  const base = makeStaticBox(cx, groundY - 9, 168, 18, 'timber');
  world.add(base);
  // Geometry matters here: every pinned part must start clear of the arm's
  // body, or the contact solver wedges it into the arm and the throw dies.
  // The ball rests exactly on the arm's top face; the counterweight hangs
  // below the short end, clear of both arm and base, and its swing down
  // onto the base is what stops the arm after the throw.
  const pivotTopY = groundY - 18 - 88;
  // The post is narrow and its top stops below the arm's underside: a
  // wide post directly under the pivot grinds the arm to a halt the
  // moment it starts to swing. The pin itself floats at the arm's axis,
  // like an axle held by an A-frame.
  const postTopY = pivotTopY + 16;
  // The post stands offset toward the bucket side of the pivot: centred
  // under the pivot it sits exactly in the counterweight's swept arc,
  // and the swinging boulder grazes its face at -0.4 rad and dies.
  const post = makeStaticBox(
    cx + 12 * f,
    (postTopY + (groundY - 18)) / 2,
    12,
    groundY - 18 - postTopY,
    'timber',
  );
  world.add(post);
  const postAnchor = { x: -16 * f, y: pivotTopY - (postTopY + (groundY - 18)) / 2 };

  const arm = makeBody({
    kind: 'poly',
    verts: boxVerts(196, 12),
    x: cx + 12 * f,
    y: pivotTopY,
    material: 'catapult',
    density: 1.1,
    friction: 0.7,
    restitution: 0.05,
  });
  arm.tag = 'catapult-arm';
  world.add(arm);
  // The pivot sits toward the counterweight end: with it at the arm's
  // centre the machine is nearly torque-balanced and the throw stalls;
  // offsetting it gives the heavy end real leverage over the load.
  world.pin(arm, post, { x: -16 * f, y: 0 }, postAnchor, 0);

  // The counterweight: a lead-filled boulder pinned under the short
  // end, far denser than a spawnable boulder so its gravity torque
  // drives the throw. Its drop is sized so it clears the base until
  // just after the ball releases — then it thuds down and stops the arm.
  const weightPos = arm.toWorld({ x: -64 * f, y: 33 });
  const weight = makeCounterweight(weightPos.x, weightPos.y);
  world.add(weight);
  // Two pins weld the counterweight to the arm (centre + top point):
  // a single centre pin lets the pair flex and fight at swing speed,
  // while two pins between the same two bodies act as one rigid joint.
  world.pin(arm, weight, { x: -64 * f, y: 33 }, { x: 0, y: 0 }, 0);
  world.pin(arm, weight, { x: -64 * f, y: 20 }, { x: 0, y: -13 }, 0);

  // The ammunition rests in the bucket by contact alone — no pin. A
  // pinned ball braked the swing (three coupled pins on one arm are
  // more than the solver can feed at speed); carried by the bucket and
  // released by the arm's own deceleration, it throws cleanly.
  const ballPos = arm.toWorld({ x: 84 * f, y: -21 });
  const ball = makeAmmo(ballPos.x, ballPos.y);
  world.add(ball);
  const ballPin = null;

  // The bucket's back wall: a small lip welded to the arm's end with
  // two pins. Without it the ball slides out of the flat bucket a
  // third of the way through the swing; the lip keeps it seated until
  // the arm stops dead, which is what sets the throwing angle.
  const lipPos = arm.toWorld({ x: 105 * f, y: -16 });
  const lip = makeBody({
    kind: 'poly',
    verts: boxVerts(10, 16),
    x: lipPos.x,
    y: lipPos.y,
    material: 'catapult',
    density: 1.1,
    friction: 0.7,
    restitution: 0.05,
  });
  lip.tag = 'bucket-lip';
  world.add(lip);
  world.pin(arm, lip, { x: 97 * f, y: -20 }, { x: -8 * f, y: -4 }, 0);
  world.pin(arm, lip, { x: 97 * f, y: -12 }, { x: -8 * f, y: 4 }, 0);

  // The latch: a prop post under the bucket end, pinned to the arm. A
  // rigid pin's anchors must coincide at rest — an earlier version
  // anchored it at the ground and the pin dragged the whole arm down.
  const latchPoint = arm.toWorld({ x: 84 * f, y: 6 });
  const anchor = makeStaticBox(
    latchPoint.x,
    (latchPoint.y + groundY) / 2,
    10,
    groundY - latchPoint.y,
    'metal',
  );
  world.add(anchor);
  const latch = world.pin(
    arm,
    anchor,
    { x: 84 * f, y: 6 },
    { x: 0, y: -(groundY - latchPoint.y) / 2 },
    0,
  );

  const catapult = {
    arm,
    ball,
    lip,
    weight,
    ballPin,
    latch,
    post,
    postAnchor,
    anchor,
    cx,
    groundY,
    facing: f,
    fired: false,
    fire() {
      if (this.fired) return false;
      this.fired = true;
      world.unpin(this.latch);
      // Start the whole machine rotating as one rigid body about the
      // pivot: arm, ball and counterweight all get the velocity that
      // rotation implies. Setting only the arm's spin leaves the pins
      // and the ball's resting contact to brake the throw within a
      // substep; consistent velocities leave them nothing to fight.
      const pivot = this.arm.toWorld({ x: -16 * this.facing, y: 0 });
      const omega = -6.9 * this.facing;
      for (const body of [this.arm, this.ball, this.weight]) {
        body.wake(true);
        body.vx = -omega * (body.y - pivot.y);
        body.vy = omega * (body.x - pivot.x);
        body.spin = omega;
      }
      return true;
    },
    releaseBallIfSteep() {
      // No-op since the contact-carried bucket: the ball needs no
      // release call. Kept so the game loop's per-step hook stays
      // harmless if a scene variant ever re-pins its ammunition.
    },
    // Rebuild the moving parts on the same base so the player can shoot
    // again: the old arm, weight and ball are swept away and fresh ones
    // are pinned to the original post and latch anchor.
    reload() {
      world.remove(this.arm);
      world.remove(this.ball);
      world.remove(this.lip);
      world.remove(this.weight);
      const f = this.facing;
      const pivotY = this.groundY - 18 - 88;
      const newArm = makeBody({
        kind: 'poly',
        verts: boxVerts(196, 12),
        x: this.cx + 12 * f,
        y: pivotY,
        material: 'catapult',
        density: 1.1,
        friction: 0.7,
        restitution: 0.05,
      });
      newArm.tag = 'catapult-arm';
      world.add(newArm);
      world.pin(newArm, this.post, { x: -16 * f, y: 0 }, this.postAnchor, 0);
      const newWeightPos = newArm.toWorld({ x: -64 * f, y: 33 });
      const newWeight = makeCounterweight(newWeightPos.x, newWeightPos.y);
      world.add(newWeight);
      world.pin(newArm, newWeight, { x: -64 * f, y: 33 }, { x: 0, y: 0 }, 0);
      world.pin(newArm, newWeight, { x: -64 * f, y: 20 }, { x: 0, y: -13 }, 0);
      const newBallPos = newArm.toWorld({ x: 84 * f, y: -21 });
      const newBall = makeAmmo(newBallPos.x, newBallPos.y);
      world.add(newBall);
      const newLipPos = newArm.toWorld({ x: 105 * f, y: -16 });
      const newLip = makeBody({
        kind: 'poly',
        verts: boxVerts(10, 16),
        x: newLipPos.x,
        y: newLipPos.y,
        material: 'catapult',
        density: 1.1,
        friction: 0.7,
        restitution: 0.05,
      });
      newLip.tag = 'bucket-lip';
      world.add(newLip);
      world.pin(newArm, newLip, { x: 97 * f, y: -20 }, { x: -8 * f, y: -4 }, 0);
      world.pin(newArm, newLip, { x: 97 * f, y: -12 }, { x: -8 * f, y: 4 }, 0);
      this.arm = newArm;
      this.weight = newWeight;
      this.ball = newBall;
      this.lip = newLip;
      this.ballPin = null;
      const newLatchPoint = newArm.toWorld({ x: 84 * f, y: 6 });
      this.latch = world.pin(
        newArm,
        this.anchor,
        { x: 84 * f, y: 6 },
        { x: 0, y: newLatchPoint.y - this.anchor.y },
        0,
      );
      this.fired = false;
      newArm.custom = { catapult: this, facing: f };
    },
  };
  arm.custom = { catapult, facing: f };
  return catapult;
}

// The scrap rover: a chassis on two pinned wheel axles. It drives by
// leaning on its wheels' grip; main.js feeds it throttle from A / D.
export function buildRover(world, cx, groundY) {
  const chassis = makeBody({
    kind: 'poly',
    verts: boxVerts(98, 20),
    x: cx,
    y: groundY - 50,
    material: 'metal',
    density: 1.2,
    friction: 0.6,
    restitution: 0.05,
  });
  chassis.tag = 'rover';
  world.add(chassis);
  const wheelL = partById('wheel').make(cx - 33, groundY - 19);
  const wheelR = partById('wheel').make(cx + 33, groundY - 19);
  wheelL.tag = 'rover-wheel';
  wheelR.tag = 'rover-wheel';
  world.add(wheelL);
  world.add(wheelR);
  // Axle pins: the chassis-side anchor must sit exactly on the wheel's
  // centre (local y 31 from the raised chassis), or the pin drags the
  // wheels up into the chassis and the rover can never roll.
  world.pin(chassis, wheelL, { x: -33, y: 31 }, { x: 0, y: 0 }, 0);
  world.pin(chassis, wheelR, { x: 33, y: 31 }, { x: 0, y: 0 }, 0);
  // A crate of cargo strapped to the back, because every rover needs cargo.
  const cargo = partById('crate').make(cx - 18, groundY - 78);
  world.add(cargo);
  return { chassis, wheels: [wheelL, wheelR], cargo, throttle: 0 };
}

function stackCrate(world, x, y) {
  const crate = partById('crate').make(x, y);
  world.add(crate);
  return crate;
}

// The full yard: tower with the star on the left, catapult in the middle,
// rover and ramp on the right. This is the cover scene.
export function buildYard(world, W, groundY) {
  addBounds(world, W, groundY);
  const refs = {};

  // Tower: two crate columns, plank floors, the star on top.
  const tx = 330;
  stackCrate(world, tx - 40, groundY - 18);
  stackCrate(world, tx + 40, groundY - 18);
  stackCrate(world, tx - 40, groundY - 54);
  stackCrate(world, tx + 40, groundY - 54);
  const floor1 = partById('plank').make(tx, groundY - 79);
  world.add(floor1);
  stackCrate(world, tx - 40, groundY - 104);
  stackCrate(world, tx + 40, groundY - 104);
  stackCrate(world, tx - 40, groundY - 140);
  stackCrate(world, tx + 40, groundY - 140);
  const floor2 = partById('plank').make(tx, groundY - 165);
  world.add(floor2);
  refs.star = makeStar(tx, groundY - 190);
  world.add(refs.star);
  // A boulder resting by the tower's far shoulder, for menace. (It
  // used to sit on the near side, where it intercepted every catapult
  // shot before the shot could reach the tower.)
  world.add(partById('boulder').make(tx - 92, groundY - 25));

  refs.catapult = buildCatapult(world, Math.round(W * 0.5), groundY);

  // Right side: a wedge ramp, loose parts, and the rover ready to roll.
  const wedge = partById('wedge').make(W - 330, groundY - 22);
  world.add(wedge);
  world.add(partById('ball').make(W - 430, groundY - 90));
  world.add(partById('balloon').make(W - 210, groundY - 120));
  refs.rover = buildRover(world, W - 190, groundY);
  return refs;
}

// A taller, shakier tower with a bomb at its foot — built to be knocked
// down in the collapse screenshot.
export function buildTowerScene(world, W, groundY) {
  addBounds(world, W, groundY);
  const refs = {};
  const tx = Math.round(W * 0.44);
  const levels = 5;
  for (let i = 0; i < levels; i++) {
    const yBase = groundY - 18 - i * 86;
    stackCrate(world, tx - 42, yBase);
    stackCrate(world, tx + 42, yBase);
    stackCrate(world, tx - 42, yBase - 36);
    stackCrate(world, tx + 42, yBase - 36);
    const plank = partById('plank').make(tx, yBase - 61);
    world.add(plank);
  }
  refs.star = makeStar(tx, groundY - 18 - levels * 86 - 25);
  world.add(refs.star);
  const bomb = partById('bomb').make(tx + 96, groundY - 16);
  world.add(bomb);
  refs.bomb = bomb;
  refs.catapult = buildCatapult(world, Math.round(W * 0.78), groundY);
  world.add(partById('ball').make(tx - 190, groundY - 15));
  world.add(partById('boulder').make(tx - 250, groundY - 25));
  return refs;
}

// The rover's proving ground: a plank ramp over crates, a wedge, and the
// star waiting on a pedestal at the far end.
export function buildRoverScene(world, W, groundY) {
  addBounds(world, W, groundY);
  const refs = {};
  refs.rover = buildRover(world, 300, groundY);
  // Ramp: crates as steps, then a long plank sloping down.
  stackCrate(world, 520, groundY - 18);
  stackCrate(world, 520, groundY - 54);
  const ramp = partById('beam').make(640, groundY - 84, 0.32);
  world.add(ramp);
  const wedge = partById('wedge').make(830, groundY - 22);
  world.add(wedge);
  stackCrate(world, 950, groundY - 18);
  stackCrate(world, 950, groundY - 54);
  stackCrate(world, 950, groundY - 90);
  const pedestal = partById('plank').make(950, groundY - 115);
  world.add(pedestal);
  refs.star = makeStar(950, groundY - 140);
  world.add(refs.star);
  refs.catapult = buildCatapult(world, Math.round(W * 0.86), groundY);
  return refs;
}
