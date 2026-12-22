// The Embassy house, as a front-on line drawing.
//
// Everything is measured in "girl heights": the girl is 1 tall, the house is
// about 5.5 tall and 4.9 wide. x = 0 is the middle of the front door and
// y = 0 is the pavement, with y going up.
//
// The drawing is a list of pen strokes (lines) and a list of colour shapes
// (fills). intro.js draws the strokes a bit at a time so the house appears to
// sketch itself, then fades the fills in.

window.EmbassyHouse = (() => {
  const strokes = [];   // { pts: [[x, y], ...], phase: "outline" | "detail" }
  const fills = [];     // { pts: [[x, y], ...], color: "wall" | "trim" | ... }

  const line = (pts, phase = "outline") => strokes.push({ pts, phase });
  const fill = (pts, color) => fills.push({ pts, color });
  const box = (x1, y1, x2, y2) => [[x1, y1], [x1, y2], [x2, y2], [x2, y1], [x1, y1]];
  const arc = (cx, cy, r, from, to, steps = 20) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = from + (to - from) * (i / steps);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  };

  // Sizes that other parts of the site need to know about.
  const PORCH = 1.0;                     // height of the top of the stairs
  const DOOR = { halfW: 0.36, bottom: PORCH, top: 2.15 };
  const STAIR = { bottomHalfW: 0.95, topHalfW: 0.7, steps: 9 };

  // ---- Colour shapes, back to front -------------------------------------
  fill([[-2.45, 4.5], [-2.1, 5.0], [2.1, 5.0], [2.45, 4.5]], "roof");
  fill(box(1.4, 5.0, 1.7, 5.45), "base");
  fill([[-0.8, 4.5], [0, 5.35], [0.8, 4.5]], "wall");
  fill(box(-2.3, PORCH, 2.3, 4.3), "wall");
  fill(box(-2.3, 0, 2.3, PORCH), "base");
  fill(box(-2.45, 4.3, 2.45, 4.5), "trim");
  fill(box(-1.05, 2.55, 1.05, 2.78), "trim");
  fill(box(-0.92, PORCH, -0.78, 2.55), "trim");
  fill(box(0.78, PORCH, 0.92, 2.55), "trim");
  fill(box(1.0, 0, 2.1, 0.8), "roof");                       // garage door
  fill(arc(0, 4.82, 0.17, 0, Math.PI * 2, 28), "glass");
  fill([[-DOOR.halfW, DOOR.top], ...arc(0, DOOR.top, DOOR.halfW, Math.PI, 0), [DOOR.halfW, DOOR.top]], "glass");
  fill(box(-DOOR.halfW, DOOR.bottom, DOOR.halfW, DOOR.top), "door");
  fill([[-STAIR.bottomHalfW, 0], [-STAIR.topHalfW, PORCH], [STAIR.topHalfW, PORCH], [STAIR.bottomHalfW, 0]], "stone");

  // ---- Windows -----------------------------------------------------------
  function win(x1, y1, x2, y2, cols, rows) {
    fill(box(x1, y1, x2, y2), "glass");
    line(box(x1, y1, x2, y2));
    for (let i = 1; i < cols; i++) {
      const x = x1 + (x2 - x1) * (i / cols);
      line([[x, y1], [x, y2]], "detail");
    }
    for (let j = 1; j < rows; j++) {
      const y = y1 + (y2 - y1) * (j / rows);
      line([[x1, y], [x2, y]], "detail");
    }
    line([[x1 - 0.06, y1 - 0.04], [x2 + 0.06, y1 - 0.04]], "detail");   // sill
    line([[x1 - 0.04, y2 + 0.05], [x2 + 0.04, y2 + 0.05]], "detail");   // header
  }
  for (const side of [-1, 1]) {
    const a = side < 0 ? -2.05 : 1.05;
    win(a, 1.35, a + 1.0, 2.45, 3, 2);      // ground-floor bay
    win(a, 3.15, a + 1.0, 4.0, 3, 2);       // upstairs bay
  }
  win(-0.4, 3.05, 0.4, 3.95, 2, 3);          // window over the porch
  win(-1.9, 0.3, -1.2, 0.75, 2, 1);          // small basement window

  // ---- Main outline ------------------------------------------------------
  line([[-2.3, 0], [-2.3, 4.3]]);
  line([[2.3, 0], [2.3, 4.3]]);
  line([[-2.3, PORCH], [-STAIR.topHalfW - 0.25, PORCH]]);
  line([[STAIR.topHalfW + 0.25, PORCH], [2.3, PORCH]]);
  line(box(1.0, 0, 2.1, 0.8));                                // garage
  for (let i = 1; i < 5; i++) line([[1.0, i * 0.16], [2.1, i * 0.16]], "detail");

  // Stairs, narrowing as they climb.
  line([[-STAIR.bottomHalfW, 0], [-STAIR.topHalfW, PORCH]]);
  line([[STAIR.bottomHalfW, 0], [STAIR.topHalfW, PORCH]]);
  for (let i = 1; i <= STAIR.steps; i++) {
    const u = i / STAIR.steps;
    const w = STAIR.bottomHalfW + (STAIR.topHalfW - STAIR.bottomHalfW) * u;
    line([[-w, PORCH * u], [w, PORCH * u]]);
  }
  for (const s of [-1, 1]) {                                   // handrails
    line([[s * 1.02, 0], [s * 1.02, 0.62]], "detail");
    line([[s * 1.02, 0.62], [s * 0.74, 1.6]], "detail");
    line([[s * 0.74, PORCH], [s * 0.74, 1.6]], "detail");
    line(arc(s * 1.02, 0.67, 0.05, 0, Math.PI * 2, 12), "detail");
  }

  // Porch: two columns, a beam across them, a little balcony on top.
  for (const s of [-1, 1]) {
    line(box(s * 0.78, PORCH, s * 0.92, 2.55));
    line([[s * 0.74, 1.08], [s * 0.96, 1.08]], "detail");
    line([[s * 0.74, 2.47], [s * 0.96, 2.47]], "detail");
  }
  line(box(-1.05, 2.55, 1.05, 2.78));
  line([[-1.0, 3.04], [1.0, 3.04]]);
  for (let x = -1.0; x <= 1.001; x += 0.1) line([[x, 2.78], [x, 3.04]], "detail");

  // Front door with an arched window over it.
  line(box(-DOOR.halfW, DOOR.bottom, DOOR.halfW, DOOR.top));
  line(arc(0, DOOR.top, DOOR.halfW, Math.PI, 0));
  line([[0, DOOR.bottom], [0, DOOR.top]], "detail");
  for (const s of [-1, 1]) {
    line(box(s * 0.07, 1.12, s * 0.29, 1.55), "detail");
    line(box(s * 0.07, 1.65, s * 0.29, 2.05), "detail");
    line(arc(s * 0.045, 1.6, 0.012, 0, Math.PI * 2, 8), "detail");
  }
  for (const a of [Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75]) {
    line([[0, DOOR.top], [Math.cos(a) * DOOR.halfW, DOOR.top + Math.sin(a) * DOOR.halfW]], "detail");
  }

  // Cornice, roof, gable and chimney.
  line(box(-2.45, 4.3, 2.45, 4.5));
  for (let x = -2.38; x <= 2.381; x += 0.14) line([[x, 4.3], [x, 4.37]], "detail");
  line([[-2.45, 4.5], [-2.1, 5.0], [-0.33, 5.0]]);
  line([[2.45, 4.5], [2.1, 5.0], [0.33, 5.0]]);
  line([[-0.8, 4.5], [0, 5.35], [0.8, 4.5]]);
  line(arc(0, 4.82, 0.17, 0, Math.PI * 2, 28));
  line([[-0.17, 4.82], [0.17, 4.82]], "detail");
  line([[0, 4.65], [0, 4.99]], "detail");
  line(box(1.4, 5.0, 1.7, 5.45));
  line([[1.36, 5.45], [1.74, 5.45]], "detail");

  // ---- Work out drawing order: each stroke starts from the ground up -----
  const HEIGHT = 5.45;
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
    // Deterministic wobble so neighbouring strokes don't all start at once.
    const wobble = (Math.sin(s.pts[0][0] * 12.9898 + lowest * 78.233) * 43758.5453) % 1;
    s.start = Math.min(0.7, (lowest / HEIGHT) * 0.68 + Math.abs(wobble) * 0.06);
    // Draw each stroke upwards, as if it were growing out of the floor.
    if (s.pts[0][1] > s.pts[s.pts.length - 1][1]) {
      s.pts.reverse();
      s.cum = s.cum.map(c => len - c).reverse();
    }
  }

  return { strokes, fills, HEIGHT, HALF_WIDTH: 2.45, PORCH, DOOR, STAIR };
})();
