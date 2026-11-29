// parts.js — the spawnable building parts of Crumbleworks and their factory
// functions. Every part is a plain physics body from engine.js; the catalog
// drives the toolbar, the number-key shortcuts and the ghost preview.

import { makeBody, boxVerts } from './engine.js';

function boxPart(w, h, material, density, extra) {
  return (x, y, angle) => makeBody({
    kind: 'poly',
    verts: boxVerts(w, h),
    x,
    y,
    angle: angle || 0,
    material,
    density,
    friction: 0.75,
    restitution: 0.04,
    ...(extra || {}),
  });
}

function circlePart(r, material, density, extra) {
  return (x, y) => makeBody({
    kind: 'circle',
    radius: r,
    x,
    y,
    material,
    density,
    friction: 0.55,
    restitution: 0.12,
    ...(extra || {}),
  });
}

export const PARTS = [
  {
    id: 'crate',
    name: 'Crate',
    key: '1',
    icon: '▦',
    make: boxPart(36, 36, 'wood', 1.0),
    blurb: 'The honest building block. Stacks, topples, burns nothing.',
  },
  {
    id: 'plank',
    name: 'Plank',
    key: '2',
    icon: '▬',
    make: boxPart(118, 14, 'wood', 0.9),
    blurb: 'Bridges gaps and makes roofs, ramps and seesaws.',
  },
  {
    id: 'beam',
    name: 'Beam',
    key: '3',
    icon: '━',
    make: boxPart(178, 18, 'timber', 1.15),
    blurb: 'A long heavy timber. The spine of any serious tower.',
  },
  {
    id: 'post',
    name: 'Post',
    key: '4',
    icon: '▮',
    make: boxPart(16, 96, 'timber', 1.1),
    blurb: 'Stands tall, falls dramatically.',
  },
  {
    id: 'ball',
    name: 'Ball',
    key: '5',
    icon: '●',
    make: circlePart(15, 'rubber', 0.8, { restitution: 0.55, friction: 0.4 }),
    blurb: 'Bouncy rubber. Ammunition, wrecking crew and toy in one.',
  },
  {
    id: 'boulder',
    name: 'Boulder',
    key: '6',
    icon: '⬤',
    make: circlePart(25, 'stone', 2.6, { restitution: 0.08, friction: 0.8 }),
    blurb: 'Very heavy. Drops through weak roofs and bad ideas.',
  },
  {
    id: 'wedge',
    name: 'Wedge',
    key: '7',
    icon: '◢',
    make: (x, y, angle) => makeBody({
      kind: 'poly',
      verts: [
        { x: -34, y: 22 },
        { x: 34, y: 22 },
        { x: 34, y: -22 },
      ],
      x,
      y,
      angle: angle || 0,
      material: 'metal',
      density: 1.5,
      friction: 0.35,
      restitution: 0.05,
    }),
    blurb: 'A steel ramp. Roll things up it, or launch them off it.',
  },
  {
    id: 'wheel',
    name: 'Wheel',
    key: '8',
    icon: '◎',
    make: circlePart(20, 'wheel', 0.9, { restitution: 0.15, friction: 0.95 }),
    blurb: 'Grippy and round. Carts start here.',
  },
  {
    id: 'balloon',
    name: 'Balloon',
    key: '9',
    icon: '🎈',
    make: circlePart(18, 'balloon', 0.25, {
      gravityScale: -0.62,
      drag: 0.7,
      restitution: 0.3,
      friction: 0.3,
    }),
    blurb: 'Floats up and nudges whatever it bumps into. Mostly harmless.',
  },
  {
    id: 'bomb',
    name: 'Bomb',
    key: '0',
    icon: '💣',
    make: (x, y) => {
      const body = makeBody({
        kind: 'circle',
        radius: 16,
        x,
        y,
        material: 'bomb',
        density: 1.6,
        friction: 0.6,
        restitution: 0.2,
      });
      body.tag = 'bomb';
      body.custom = { fuse: -1 }; // fuse < 0 means unlit
      return body;
    },
    blurb: 'Light it with the Blast tool, or drop it hard. Clears any argument.',
  },
];

export function partById(id) {
  return PARTS.find((p) => p.id === id) || PARTS[0];
}

// The golden star block: every scene hides one on a perch, and the whole
// yard cheers when a contraption knocks it off.
export function makeStar(x, y) {
  const body = makeBody({
    kind: 'poly',
    verts: boxVerts(34, 34),
    x,
    y,
    material: 'star',
    density: 0.9,
    friction: 0.7,
    restitution: 0.1,
  });
  body.tag = 'star';
  body.custom = { homeX: x, homeY: y, homeAngle: 0, toppled: false };
  return body;
}

// Static scenery helpers: ground, walls, ramps and pedestals that never move.
export function makeStaticBox(x, y, w, h, material, angle) {
  return makeBody({
    kind: 'poly',
    verts: boxVerts(w, h),
    x,
    y,
    angle: angle || 0,
    material: material || 'ground',
    isStatic: true,
    friction: 0.95,
    restitution: 0.02,
  });
}
