// The Embassy house at 399, drawn from photos: a teal Victorian that fills a
// street corner, with a round tower on the corner itself, white trim, navy
// accents, a heavy bracketed cornice, a pale stone wall along the pavement,
// and the front steps cut through that wall up to a columned porch.
//
// It is seen from the pavement looking up, with the tower nearest to us and
// the two street fronts running away to the left and right.
//
// Measurements are in "figure heights": the woman is 1 tall. x = 0 is the
// corner of the building and y = 0 is the pavement, with y going up.
//
// The drawing is a list of pen strokes (lines) and colour shapes (fills), in
// two layers: the walls first, then the tower in front of them. Each shape
// has a role (teal wall, white trim, navy accent, glass, door, shade) that
// intro.js uses to light the finished house. intro.js draws
// the strokes a bit at a time so the house sketches itself, then lets the
// colour in.

window.EmbassyHouse = (() => {
  const strokes = [];   // { pts, phase: "outline" | "detail", layer }
  const fills = [];     // { pts, color: "teal" | "navy" | "white", layer }
  let layer = 0;

  const line = (pts, phase = "outline") => strokes.push({ pts, phase, layer });
  const fill = (pts, color) => fills.push({ pts, color, layer });
  const box = (x1, y1, x2, y2) => [[x1, y1], [x1, y2], [x2, y2], [x2, y1], [x1, y1]];
  const circle = (cx, cy, r, steps = 16) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  };

  // A street front running away from the corner. `u` is how far along the
  // wall you are; the further along, the smaller and nearer the ground line
  // everything gets, which is what makes it look like it recedes.
  function front(side, spread, shrink) {
    const P = (u, y) => {
      const f = 1 / (1 + shrink * u);
      return [side * spread * u * f, y * f];
    };
    const map = pts => pts.map(p => P(p[0], p[1]));
    return {
      P,
      size: u => 1 / (1 + shrink * u),
      line: (pts, phase) => line(map(pts), phase),
      fill: (pts, color) => { fill(map(pts), color); fills[fills.length - 1].face = side < 0 ? "left" : "right"; }
    };
  }

  const PORCH = 1.2;            // top of the stone wall and of the steps
  const EAVES = 6.0;            // where the wall meets the cornice
  const TOP = 6.4;

  function win(F, u1, y1, u2, y2, opts = {}) {
    const f = 0.07;
    F.fill(box(u1 - f, y1 - f, u2 + f, y2 + f), "white");
    F.fill(box(u1, y1, u2, y2), "glass");
    F.line(box(u1 - f, y1 - f, u2 + f, y2 + f));
    F.line(box(u1, y1, u2, y2), "detail");
    F.line([[u1, (y1 + y2) / 2], [u2, (y1 + y2) / 2]], "detail");       // sash
    if (opts.hood) {                                     // a shelf on two brackets
      F.fill(box(u1 - 0.2, y2 + 0.17, u2 + 0.2, y2 + 0.27), "white");
      F.line(box(u1 - 0.2, y2 + 0.17, u2 + 0.2, y2 + 0.27));
      for (const u of [u1 - 0.16, u2 + 0.07]) {
        F.fill(box(u, y2 - 0.1, u + 0.09, y2 + 0.17), "navy");
        F.line(box(u, y2 - 0.1, u + 0.09, y2 + 0.17), "detail");
      }
    }
    if (opts.balcony) {                                  // little balustrade below
      const b1 = y1 - f - 0.27, b2 = y1 - f;
      F.fill(box(u1 - 0.14, b1, u2 + 0.14, b2), "white");
      F.line(box(u1 - 0.14, b1, u2 + 0.14, b2));
      for (let u = u1 - 0.05; u <= u2 + 0.051; u += 0.1) {
        F.fill(box(u - 0.022, b1 + 0.04, u + 0.022, b2 - 0.04), "navy");
      }
    }
    if (opts.bars) {
      for (let u = u1 + 0.09; u < u2 - 0.01; u += 0.09) F.line([[u, y1], [u, y2]], "detail");
    }
  }

  // What both street fronts share: wall, belt, cornice, stonework, fence.
  function wall(F, len, gap) {
    F.fill(box(0, PORCH, len, EAVES), "teal");
    F.fill(box(0, 5.2, len, 5.74), "shade");            // shadow under the cornice
    F.fill(box(0, 2.5, len, 2.88), "shade");            // and under the belt
    F.fill(box(0, 0, len, PORCH), "white");
    F.line([[len, 0], [len, EAVES]]);
    F.line([[0, PORCH], [len, PORCH]]);

    // Belt between the ground floor and the main floor.
    F.fill(box(0, 2.88, len, 2.97), "navy");
    F.fill(box(0, 2.97, len + 0.05, 3.07), "white");
    F.line([[0, 2.88], [len, 2.88]], "detail");
    F.line(box(0, 2.97, len + 0.05, 3.07));

    // A frieze of small white teeth on navy, under a thin white moulding.
    F.fill(box(0, 5.6, len, 5.7), "navy");
    F.fill(box(0, 5.7, len + 0.03, 5.745), "white");
    for (let u = 0.86; u <= len - 0.06; u += 0.1) F.fill(box(u, 5.62, u + 0.05, 5.7), "white");

    // Cornice: a navy band with white brackets, under a white shelf.
    F.fill(box(0, 5.74, len, EAVES), "navy");
    F.fill(box(0, EAVES, len + 0.18, 6.3), "white");
    F.fill(box(0, 6.3, len + 0.24, TOP), "white");
    F.line([[0, 5.74], [len, 5.74]], "detail");
    F.line(box(0, EAVES, len + 0.18, 6.3));
    F.line(box(0, 6.3, len + 0.24, TOP));
    for (let u = 0.9; u <= len - 0.1; u += 0.3) {
      F.fill(box(u, 5.78, u + 0.12, EAVES), "white");
      F.line(box(u, 5.78, u + 0.12, EAVES), "detail");
    }

    // Stone blocks, staggered like brickwork, and the iron fence on top.
    const runs = gap ? [[0, gap[0]], [gap[1], len]] : [[0, len]];
    for (const [a, b] of runs) {
      for (let row = 1; row <= 3; row++) F.line([[a, row * 0.3], [b, row * 0.3]], "detail");
      for (let row = 0; row < 4; row++) {
        const off = row % 2 ? 0.3 : 0.6;
        for (let u = a + off; u < b - 0.05; u += 0.6) {
          F.line([[u, row * 0.3], [u, row * 0.3 + 0.3]], "detail");
        }
        // Each block is its own shape, so the wall reads as masonry once lit.
        for (let u = a + off - 0.6; u < b - 0.02; u += 0.6) {
          const u1 = Math.max(a, u), u2 = Math.min(b, u + 0.6);
          if (u2 - u1 > 0.06) F.fill(box(u1 + 0.014, row * 0.3 + 0.014, u2 - 0.014, row * 0.3 + 0.286), "block");
        }
      }
      F.line([[a + 0.1, 1.5], [b - 0.1, 1.5]], "detail");
      for (let u = a + 0.1; u <= b - 0.099; u += 0.16) F.line([[u, PORCH], [u, 1.58]], "detail");
    }
  }

  // The iron railing on top of the stone wall, as solid bars so it stays
  // visible once the house is lit. Drawn after the windows it stands in front of.
  function railing(F, runs) {
    for (const [a, b] of runs) {
      F.fill(box(a + 0.08, 1.5, b - 0.08, 1.53), "navy");
      F.fill(box(a + 0.08, 1.24, b - 0.08, 1.262), "navy");
      for (let u = a + 0.1; u <= b - 0.099; u += 0.16) {
        F.fill(box(u - 0.011, PORCH, u + 0.011, 1.6), "navy");
      }
    }
  }

  // ---- Left street front: the one with the steps and the porch -----------------
  const L = front(-1, 1.35, 0.22);
  const LEFT_LEN = 4.0;
  const ENTRY = 2.2;                                    // middle of the steps and door
  const STAIR = { bottomHalf: 0.55, topHalf: 0.45, steps: 10 };
  const DOOR = { u1: ENTRY - 0.3, u2: ENTRY + 0.3, bottom: PORCH, top: 2.42 };

  wall(L, LEFT_LEN, [ENTRY - 1.15, ENTRY + 1.15]);
  win(L, 0.3, 1.62, 0.85, 2.5, { bars: true });
  win(L, 3.42, 1.62, 3.86, 2.5, { bars: true });
  win(L, ENTRY - 0.4, 3.45, ENTRY + 0.4, 4.4, { hood: true, balcony: true });
  win(L, 3.2, 3.45, 3.7, 4.35);
  win(L, 1.05, 3.45, 1.45, 4.35);
  win(L, 3.2, 4.85, 3.7, 5.5);
  win(L, 1.05, 4.85, 1.45, 5.5);
  railing(L, [[0, ENTRY - 1.15], [ENTRY + 1.15, LEFT_LEN]]);

  // The small square window with a round medallion in it.
  L.fill(box(ENTRY - 0.34, 4.9, ENTRY + 0.34, 5.56), "white");
  L.fill(box(ENTRY - 0.24, 5.0, ENTRY + 0.24, 5.46), "navy");
  L.fill(circle(ENTRY, 5.23, 0.17, 24), "glass");
  L.line(box(ENTRY - 0.34, 4.9, ENTRY + 0.34, 5.56));
  L.line(box(ENTRY - 0.24, 5.0, ENTRY + 0.24, 5.46), "detail");
  L.line(circle(ENTRY, 5.23, 0.17, 24), "detail");
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    L.line([[ENTRY + Math.cos(a) * 0.17, 5.23 + Math.sin(a) * 0.17],
            [ENTRY - Math.cos(a) * 0.17, 5.23 - Math.sin(a) * 0.17]], "detail");
  }

  // Door, with a window over it.
  L.fill(box(ENTRY - 0.72, PORCH, ENTRY + 0.72, 2.62), "shade");     // the porch is in shadow
  L.fill(box(DOOR.u1, DOOR.bottom, DOOR.u2, DOOR.top), "door");
  L.line(box(DOOR.u1, DOOR.bottom, DOOR.u2, DOOR.top));
  L.line([[DOOR.u1, 2.16], [DOOR.u2, 2.16]], "detail");
  L.line([[ENTRY, DOOR.bottom], [ENTRY, 2.16]], "detail");
  for (const s of [-1, 1]) {
    L.line(box(ENTRY + s * 0.06, 1.32, ENTRY + s * 0.24, 1.68), "detail");
    L.line(box(ENTRY + s * 0.06, 1.76, ENTRY + s * 0.24, 2.08), "detail");
  }

  // Stone piers either side of the steps, each with a capping slab.
  for (const s of [-1, 1]) {
    const a = ENTRY + s * STAIR.bottomHalf, b = ENTRY + s * 1.15;
    const u1 = Math.min(a, b), u2 = Math.max(a, b);
    L.fill(box(u1, 0, u2, 1.42), "white");
    L.fill(box(u1 - 0.05, 1.42, u2 + 0.05, 1.52), "white");
    L.line(box(u1, 0, u2, 1.42));
    L.line(box(u1 - 0.05, 1.42, u2 + 0.05, 1.52));
    for (let row = 1; row <= 4; row++) L.line([[u1, row * 0.3], [u2, row * 0.3]], "detail");
    L.line([[(u1 + u2) / 2, 0], [(u1 + u2) / 2, 0.3]], "detail");
    L.line([[(u1 + u2) / 2, 0.6], [(u1 + u2) / 2, 0.9]], "detail");

    // A pair of fluted porch columns standing on each pier, white with navy tops.
    for (const off of [0.7, 0.96]) {
      const c1 = ENTRY + s * off - 0.07, c2 = c1 + 0.14;
      L.fill(box(c1 - 0.03, 1.52, c2 + 0.03, 1.6), "white");           // base
      L.fill(box(c1, 1.52, c2, 2.62), "white");
      L.line(box(c1, 1.52, c2, 2.62));
      L.fill(box(c1 + 0.095, 1.6, c2, 2.48), "shade");                 // its shaded side
      L.fill(box(c1 - 0.03, 2.48, c2 + 0.03, 2.62), "navy");
      L.line(box(c1 - 0.03, 2.48, c2 + 0.03, 2.62), "detail");
      for (const d of [0.047, 0.093]) L.line([[c1 + d, 1.56], [c1 + d, 2.48]], "detail");
    }
  }
  // The lantern hanging in the porch.
  L.line([[ENTRY - 0.47, 2.62], [ENTRY - 0.47, 2.5]], "detail");
  L.fill([[ENTRY - 0.47, 2.5], [ENTRY - 0.53, 2.4], [ENTRY - 0.47, 2.27], [ENTRY - 0.41, 2.4], [ENTRY - 0.47, 2.5]], "white");
  L.fill(box(ENTRY - 1.12, 2.62, ENTRY + 1.12, 2.88), "white");
  L.fill(box(ENTRY - 1.12, 2.62, ENTRY + 1.12, 2.68), "navy");
  L.line(box(ENTRY - 1.12, 2.62, ENTRY + 1.12, 2.88));

  // Steps, narrowing as they climb.
  L.fill([[ENTRY - STAIR.bottomHalf, 0], [ENTRY - STAIR.topHalf, PORCH],
          [ENTRY + STAIR.topHalf, PORCH], [ENTRY + STAIR.bottomHalf, 0]], "white");
  L.line([[ENTRY - STAIR.bottomHalf, 0], [ENTRY - STAIR.topHalf, PORCH]]);
  L.line([[ENTRY + STAIR.bottomHalf, 0], [ENTRY + STAIR.topHalf, PORCH]]);
  for (let i = 1; i <= STAIR.steps; i++) {
    const t = i / STAIR.steps;
    const w = STAIR.bottomHalf + (STAIR.topHalf - STAIR.bottomHalf) * t;
    L.line([[ENTRY - w, PORCH * t], [ENTRY + w, PORCH * t]]);
  }
  for (const s of [-1, 1]) {                             // iron handrails
    L.line([[ENTRY + s * 0.5, 0.02], [ENTRY + s * 0.5, 0.62]], "detail");
    L.line([[ENTRY + s * 0.5, 0.62], [ENTRY + s * 0.41, 1.8]], "detail");
    L.line([[ENTRY + s * 0.41, PORCH], [ENTRY + s * 0.41, 1.8]], "detail");
  }

  // ---- Right street front: the long side ---------------------------------------
  const R = front(1, 1.16, 0.34);
  const RIGHT_LEN = 5.2;
  wall(R, RIGHT_LEN, null);
  for (const u of [0.45, 1.95, 3.45]) win(R, u, 1.62, u + 0.7, 2.5, { bars: true });
  for (const u of [1.5, 3.3]) {
    win(R, u, 3.45, u + 0.7, 4.4, { hood: true });
    win(R, u, 4.85, u + 0.7, 5.5);
  }
  railing(R, [[0, RIGHT_LEN]]);
  for (const u of [2.55, 4.6]) {                         // tall white pilasters
    R.fill(box(u, 3.07, u + 0.16, 5.74), "white");
    R.line(box(u, 3.07, u + 0.16, 5.74));
    R.fill(box(u - 0.03, 5.56, u + 0.19, 5.74), "navy");
    R.line([[u + 0.08, 3.12], [u + 0.08, 5.56]], "detail");
  }

  // The corner itself, below the tower.
  line([[0, 0], [0, 2.84]]);

  // ---- The round corner tower, in front of both walls ---------------------------
  layer = 1;
  const RAD = 0.8, SAG = 0.1;
  // Bands around a round tower dip in the middle when you look up at them.
  const sag = (x, half) => SAG * (1 - Math.pow(x / half, 2));
  const curve = (half, y, steps = 18) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const x = -half + (2 * half * i) / steps;
      pts.push([x, y - sag(x, half)]);
    }
    return pts;
  };
  const ring = (half, y1, y2, color, phase = "outline") => {
    fill([...curve(half, y1), ...curve(half, y2).reverse()], color);
    line(curve(half, y1), phase);
    line(curve(half, y2), phase);
    line([[-half, y1], [-half, y2]], phase);
    line([[half, y1], [half, y2]], phase);
  };
  const pane = (x1, y1, x2, y2) => {
    const pts = [[x1, y1 - sag(x1, RAD)], [x1, y2 - sag(x1, RAD)], [x2, y2 - sag(x2, RAD)], [x2, y1 - sag(x2, RAD)]];
    pts.push(pts[0]);
    return pts;
  };

  ring(RAD, 2.95, EAVES, "teal");                         // the drum of the tower
  for (const s of [-1, 1]) {                              // scroll brackets underneath
    fill(box(s * 0.42 - 0.08, 2.5, s * 0.42 + 0.08, 2.86), "navy");
    line(box(s * 0.42 - 0.08, 2.5, s * 0.42 + 0.08, 2.86), "detail");
  }
  ring(RAD, 2.84, 2.95, "navy", "detail");
  ring(RAD + 0.08, 2.95, 3.12, "white");

  function towerFloor(y1, y2) {
    // Three tall windows with white columns between them.
    fill(pane(-RAD + 0.04, y1 - 0.08, RAD - 0.04, y2 + 0.08), "white");
    for (const [a, b] of [[-RAD + 0.08, -0.46], [-0.32, 0.32], [0.46, RAD - 0.08]]) {
      fill(pane(a, y1, b, y2), "glass");
      line(pane(a, y1, b, y2));
      const mid = y1 + (y2 - y1) * 0.55;
      line([[a, mid - sag(a, RAD)], [b, mid - sag(b, RAD)]], "detail");
    }
    for (const x of [-0.46, 0.32]) {
      line(pane(x, y1 - 0.08, x + 0.14, y2 + 0.08), "detail");
      fill(pane(x - 0.02, y2 - 0.06, x + 0.16, y2 + 0.08), "navy");     // capital
      for (const d of [0.047, 0.093]) {
        line([[x + d, y1 - sag(x + d, RAD)], [x + d, y2 - 0.08 - sag(x + d, RAD)]], "detail");
      }
    }
  }
  towerFloor(3.42, 4.3);
  ring(RAD + 0.03, 4.4, 4.5, "navy", "detail");            // navy stripe between the floors
  ring(RAD + 0.1, 4.5, 4.66, "white");
  fill(circle(0, 4.76 - SAG, 0.055, 12), "navy");         // the little crest
  towerFloor(4.85, 5.62);

  // The crown: navy band with white brackets, under a wide white shelf.
  ring(RAD + 0.04, 5.78, EAVES, "navy", "detail");
  for (let x = -0.72; x <= 0.721; x += 0.24) {
    const p = pane(x - 0.05, 5.8, x + 0.05, EAVES);
    fill(p, "white");
    line(p, "detail");
  }
  ring(RAD + 0.2, EAVES, 6.32, "white");
  ring(RAD + 0.27, 6.32, 6.46, "white");

  // ---- Work out drawing order: each stroke starts from the ground up -----------
  const HEIGHT = 6.46;
  for (const s of strokes) {
    let len = 0;
    const cum = [0];
    for (let i = 1; i < s.pts.length; i++) {
      len += Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]);
      cum.push(len);
    }
    s.len = len;
    s.cum = cum;
    const lowest = Math.min(...s.pts.map(p => p[1]));
    // A small, repeatable wobble so neighbouring strokes don't all start at once.
    const wobble = Math.abs((Math.sin(s.pts[0][0] * 12.9898 + lowest * 78.233) * 43758.5453) % 1);
    s.start = Math.min(0.7, (lowest / HEIGHT) * 0.68 + wobble * 0.06);
    // Draw each stroke upwards, as if it were growing out of the floor.
    if (s.pts[0][1] > s.pts[s.pts.length - 1][1]) {
      s.pts.reverse();
      s.cum = s.cum.map(c => len - c).reverse();
    }
  }

  // Note where each shape sits, so it can be lit properly later.
  for (const f of fills) {
    if (f.layer === 1) f.face = "tower";
    const xs = f.pts.map(p => p[0]), ys = f.pts.map(p => p[1]);
    f.box = { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) };
    // A steady number between 0 and 1 for each shape, used to stagger the lights.
    f.order = Math.abs((Math.sin(f.box.x1 * 37.7 + f.box.y1 * 91.3) * 43758.5453) % 1);
  }

  // Where the story happens: the foot of the steps, the top of them, the door.
  const at = (u, y) => { const p = L.P(u, y); return { x: p[0], y: p[1], size: L.size(u) }; };
  const doorQuad = [L.P(DOOR.u1, DOOR.bottom), L.P(DOOR.u1, DOOR.top), L.P(DOOR.u2, DOOR.top), L.P(DOOR.u2, DOOR.bottom)];
  const doorMid = L.P(ENTRY, (DOOR.bottom + DOOR.top) / 2);

  return {
    strokes, fills, HEIGHT, PORCH, TOWER: RAD,
    LAYERS: 2,
    LEFT: L.P(LEFT_LEN + 0.24, 0)[0],
    RIGHT: R.P(RIGHT_LEN + 0.24, 0)[0],
    leftAt: (u, y) => L.P(u, y),      // a point on the left street front, for things added later
    ENTRY,
    foot: at(ENTRY, 0),
    porch: at(ENTRY, PORCH),
    door: {
      quad: doorQuad,
      x: doorMid[0], y: doorMid[1],
      w: Math.abs(doorQuad[3][0] - doorQuad[0][0]),
      h: doorQuad[1][1] - doorQuad[0][1]
    }
  };
})();
