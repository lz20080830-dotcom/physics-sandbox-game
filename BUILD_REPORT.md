# BUILD REPORT — CRUMBLEWORKS (make.fun: best-physics-sandbox-game-20261129-0300)

Built in this session on 2026-11-29 (after the 11:00 CST opening). Nothing has
been submitted and no GitHub repo was created or pushed — hand-in verification
only. Submission (repo or source bundle + transcripts bundle) is a main-session
job.

## The game

**CRUMBLEWORKS** — an original 2D physics sandbox yard, written from scratch
in plain JS with its own rigid-body engine (no libraries anywhere in `game/`).

- **Engine** (`game/src/engine.js`): convex polygons + circles, SAT collision
  (poly-poly with 2 contact points, circle-poly, circle-circle), sequential
  impulses with friction/restitution, a true 2D point-constraint pin solver
  (Box2D-style revolute joint with the full 2×2 effective-mass matrix; ropes
  use the 1D taut-only form), radial explosions, and a sleep system
  (4 substeps × 20 contact iterations per 1/60 s step).
- **Sandbox elements**: a spawn toolbar of 10 parts, gravity (stacking,
  collision, collapsible structures), a working counterweight **catapult**
  that throws, a drivable **rover**, bombs with fuses, balloons, and a golden
  star block on each tower — knocking it off its perch scores +100 and raises
  the "STAR DOWN!" banner (the visible result of the player's construction).
- **Scenes**: The Yard (crate/plank tower + star, catapult, wedge, rover),
  Star Tower (tall tower with a bomb at its foot), Rover Proving Ground
  (crate steps, ramp, wedge, star pedestal, plus a second catapult).

### Controls (keyboard + mouse, desktop Chrome)

- **Drag** any part to move or throw it; **right-click** erases.
- **1–0** pick a part (Crate, Plank, Beam, Post, Ball, Boulder, Wedge, Wheel,
  Balloon, Bomb), then click the yard to spawn it; **R / mouse wheel** rotates
  the ghost preview.
- Tools: **Move (V)**, **Blast (X)** (lights bomb fuses; a hard drop also
  lights them), **Spawn**, **Erase (E)**.
- **Space** fires the catapult (and reloads it for the next shot).
- **A / D or ← / →** drive the rover.
- Toolbar buttons: scene switch (Yard / Tower / Rover), gravity cycle
  (Earth 1500 → Moon 420 → Zero), pause, reset.

## Files (entry root: `~/workspace/makefun/physics/entry/`)

| File | Bytes |
|---|---|
| LICENSE (MIT, from starter) | 1,095 |
| main.ts (starter hand-in mechanism, header comment rewritten) | 9,907 |
| serve.ts (starter dev server, unchanged) | 2,612 |
| shots.json (4 staged shots; collapse query fixed to `?scene=tower&shot=collapse`) | 241 |
| vendor/makefun-game.ts (exactly as shipped) | 56,282 |
| game/index.html | 5,569 |
| game/src/engine.js | 23,054 |
| game/src/parts.js | 4,293 |
| game/src/scenes.js | 14,792 |
| game/src/render.js | 16,963 |
| game/src/input.js | 3,533 |
| game/src/main.js | 13,435 |
| screenshots/1-cover.jpg | 82,796 |
| screenshots/2-collapse.jpg | 92,245 |
| screenshots/3-launch.jpg | 84,074 |
| screenshots/4-rover.jpg | 78,147 |

Gate numbers: `game/` = 7 files, 81,639 bytes total (caps: ≤993 entries,
≤48 MiB); index.html 5,569 bytes (cap 1 MiB); **no `http://` or `https://`
string anywhere in `game/`** (verified by grep); every script reference
resolves inside `game/`.

## Screenshots — how they were produced

Real renders of the actual game, not mock-ups:

- Tooling: `serve.ts` serving `game/` on http://localhost:8901, driven by
  puppeteer-core 23 with chrome-headless-shell **158.0.8127.88** (downloaded
  from the Chrome-for-Testing bucket), viewport **1280×800**, JPEG quality 82.
  Zero page errors and zero console errors across the pass.
- Staging uses the game's own URL parameters (`?scene=`, `?shot=`), which
  script real gameplay: the catapult auto-fires, the tower bomb's fuse is lit,
  the rover auto-drives.
  - `1-cover.jpg` — `?shot=cover`, captured 2250 ms after load: the catapult
    ball is impacting the tower's top right beside the golden star, "Away she
    goes!" banner up, full toolbar visible. (Cover = first filename.)
  - `2-collapse.jpg` — `?scene=tower&shot=collapse`, 1800 ms: the bomb has
    blown the Star Tower into a mid-collapse heap, banner reads "STAR DOWN!
    +100", score pill shows Score 100 · Stars toppled 1.
  - `3-launch.jpg` — `?shot=launch`, 1080 ms: the ball mid-flight with its
    motion trail, arm fully swung, dust at the bucket.
  - `4-rover.jpg` — `?scene=rover&shot=rover`, 2600 ms: the rover tipping
    mid-climb on the crate steps, dust at its wheels, star pedestal ahead.
- All four files are 1280×800 and 78–92 KB (cap: ≤256 KiB each, long side
  ≤1280, short side ≥480). Each was read back and visually verified.

## Tests and checks (all run 2026-11-29, this session)

Engine/scene tests in Node, importing the game's real modules:

- **Rest stability**: yard scene stepped 8 s — the star moved 1 px from home
  (330,557 → 329,557), angle −0.01 rad; the full tower stays frozen asleep.
- **Catapult (isolated)**: arm swings to −0.73 rad and stops against its post;
  the heavy ammo (density 2.2) leaves the bucket at ≈551 px/s
  (v = (−435, −337), ~38° elevation).
- **Catapult (yard, the scoring shot)**: star topples **1.08 s** after firing;
  star ends at (298, 561) and the ball lands on the tower top at (330, 562).
- **Reload**: fire → reload (arm re-settles at angle −0.017, fresh ball in the
  bucket) → fire again; the second shot knocks the star to (233, 610).
- **Bomb**: tower-scene bomb lit with a 0.45 s fuse and exploded — the star
  moved 89 px, (546, 471) → (538, 559); the tower came down.
- **Rover**: under main.js's exact drive model (wheel spin 9, chassis/wheel
  vx blend toward 300), the rover drove **336 px in 3 s** and climbed the
  crate steps (chassis y 691 → 661, pitched 0.82 rad mid-climb).
- **Pendulum sanity**: a bar pinned at one end swings to vertical (1.54 rad)
  and settles — pins transmit gravity torque correctly.

Hand-in test (the starter's `main.ts` mechanism):

- `MAKEFUN_OUTPUT_DIR=/tmp/physics-out1 node main.ts` and again into
  `/tmp/physics-out2`: both runs clean; output contains `game/` (7 files),
  `screenshots/` (4 JPGs) and `dossier.json`; **the two dossier.json files
  are byte-identical**, 535,050 bytes (cap 1.5 MiB); buildDossier reported
  no refusals.

Kit CLI check (`node cli/makefun.mjs check --kit <kit> --repo entry
--worktree`):

- **4 passed**: `competition_open`, `snapshot` (16 files, 489,038 bytes,
  within caps), `license_osi` (MIT), `entrypoint` (main.ts, node22).
- **1 failed**: `transcripts_present` — no `--transcripts` bundle was
  supplied; bundling this session's transcripts is part of the submission
  step (main session), not something this build session can pre-run.
- 15 skipped (transcript-gate rows with no bundle to read, prerequisites,
  strategy note, secret scan) and 5 deferred to submission time
  (`repo_public`, `repo_owner`, `repo_created_after_open`, `commit_in_repo`,
  `duplicate_snapshot` — all GitHub-side, for the main session to satisfy).
- There is **no local grade** for this competition (the CLI and RULES.txt
  both say grading is the server's), so no grade verdict exists to record.

## Notable engineering history (from this build session)

The catapult took most of the debugging; the fixes are documented in code
comments where they live:

1. Sleep never engaged because `wake()` reset the sleep timer and the solver
   prods resting bodies every substep → wake split into light/full forms.
2. A circle whose centre crosses a polygon's face got an inverted contact
   normal and wedged inside (the ammo ball sank into the arm) → inside-case
   normal flipped to point at the nearest edge.
3. A rigid pin whose anchors were placed apart (latch anchored at the
   ground; rover axles 15 px off the wheel centres) dragged bodies into
   each other → all pin anchors now coincide exactly at rest.
4. The 1D pin velocity solve leaked a spinning assembly's energy until the
   arm stalled at −0.43 rad every time → replaced with the 2D revolute
   solve; pins also got their own under-relaxed pass after contacts.
5. The counterweight's swept arc grazed the pivot post at −0.40 rad → the
   post was offset toward the bucket side; its later thud against the post
   is now the arm's designed stop, which sets the throwing angle.
6. A pinned ammo ball braked the swing → the ball is carried by contact in
   a bucket with a welded back lip, and released by the arm's deceleration.
