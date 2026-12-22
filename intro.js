// The opening of the Embassy site, told as one continuous line drawing:
//
//   title     white page, EMBASSY and the tagline in the bottom-left corner.
//             The word unravels like a thread and the thread draws a woman.
//             The tagline is pulled down into a line that becomes the floor.
//   walk      she walks, the floor runs ahead of her, and the same line starts
//             to draw the house.
//   look      she stops and looks up. The camera pulls back, the drawing is
//             finished, details appear, and colour comes in.
//   approach  she walks to the foot of the steps as the camera moves in.
//   climb     we follow behind her up the steps. The door opens.
//   enter     she steps into the light, and so do we.
//   inside    the black room where the house tour film plays.

(() => {
  const cfg = window.EMBASSY;
  const house = window.EmbassyHouse;
  const drawGirl = window.drawGirl;

  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const INK = "#111";

  // ---- small helpers -------------------------------------------------------
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const span = (t, from, to) => clamp((t - from) / (to - from));
  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeIn = t => t * t * t;

  // ---- the letters of the big word, each as a single pen stroke --------------
  // Drawn in a box 1 tall, with y going up from the line the letters sit on.
  const bowl = (cx, cy, r, from, to, steps = 14) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = ((from + (to - from) * (i / steps)) * Math.PI) / 180;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  };
  const GLYPHS = {
    E: { w: 0.6, pts: [[0.6, 1], [0, 1], [0, 0.52], [0.48, 0.52], [0, 0.52], [0, 0], [0.6, 0]] },
    M: { w: 0.9, pts: [[0, 0], [0, 1], [0.45, 0.28], [0.9, 1], [0.9, 0]] },
    B: { w: 0.64, pts: [[0, 0], [0, 1], [0.36, 1], ...bowl(0.36, 0.76, 0.24, 90, -90), [0, 0.52], [0.38, 0.52], ...bowl(0.38, 0.26, 0.26, 90, -90), [0, 0]] },
    A: { w: 0.82, pts: [[0, 0], [0.41, 1], [0.82, 0], [0.68, 0.34], [0.14, 0.34]] },
    S: { w: 0.6, pts: [...bowl(0.3, 0.745, 0.255, 25, 270, 18), ...bowl(0.3, 0.255, 0.255, 90, -155, 18)] },
    Y: { w: 0.78, pts: [[0, 1], [0.39, 0.46], [0.78, 1], [0.39, 0.46], [0.39, 0]] },
    " ": { w: 0.4, pts: [] }
  };
  const TRACK = 0.24;                       // space between letters

  // ---- everything that depends on the size of the window --------------------
  let W, H, dpr, G;            // G = the woman's height in pixels
  let L;                       // layout: where things sit in the world
  let tag;                     // the tagline, as a small picture
  let thread;                  // one long path: the letters, then her outline

  // ---- the story's moving parts --------------------------------------------
  let stage, T, st;            // current stage, total time, time in this stage
  let girl, cam, camFrom;
  let outlineP, detailP, colourP, doorP;
  let raf = 0, last = 0;

  function makeText(str, px) {
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    const font = `400 ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    g.font = font;
    const widths = [...str].map(ch => g.measureText(ch).width + px * 0.06);
    const w = widths.reduce((a, b) => a + b, 0);
    c.width = Math.ceil(w * dpr) + 2;
    c.height = Math.ceil(px * 1.4 * dpr) + 2;
    g.scale(dpr, dpr);
    g.font = font;
    g.fillStyle = INK;
    let x = 0;
    [...str].forEach((ch, i) => { g.fillText(ch, x, px); x += widths[i]; });
    return { canvas: c, w, h: px * 1.4, baseline: px };
  }

  // Walk around the edge of a shape and return that edge as a list of points.
  // `paint` draws the shape in solid black on a blank canvas of w by h pixels.
  function outlineOf(paint, w, h) {
    const S = 2;                                       // work at double size
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * S); c.height = Math.ceil(h * S);
    const g = c.getContext("2d");
    g.scale(S, S);
    paint(g);
    const cw = c.width, ch = c.height;
    const data = g.getImageData(0, 0, cw, ch).data;
    const on = (x, y) => x >= 0 && y >= 0 && x < cw && y < ch && data[(y * cw + x) * 4 + 3] > 128;

    // Start at the lowest point: the sole of a foot.
    let sx = -1, sy = -1;
    for (let y = ch - 1; y >= 0 && sx < 0; y--) {
      for (let x = 0; x < cw; x++) if (on(x, y)) { sx = x; sy = y; break; }
    }
    if (sx < 0) return [];
    // Eight neighbours, going clockwise as seen on screen, starting east.
    const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const edge = [[sx, sy]];
    let x = sx, y = sy, from = 2;                      // below the start is empty
    for (let guard = 0; guard < 40000; guard++) {
      let moved = false;
      for (let i = 0; i < 8; i++) {
        const d = (from + i) % 8;
        if (on(x + dirs[d][0], y + dirs[d][1])) {
          x += dirs[d][0]; y += dirs[d][1];
          from = (d + 5) % 8;
          moved = true;
          break;
        }
      }
      if (!moved || (x === sx && y === sy)) break;
      edge.push([x, y]);
    }
    // Thin the points out and smooth away the pixel steps.
    const thin = edge.filter((_, i) => i % 3 === 0);
    const n = thin.length;
    const out = [];
    for (let i = 0; i < n; i++) {
      let ax = 0, ay = 0;
      for (let k = -2; k <= 2; k++) { const p = thin[(i + k + n) % n]; ax += p[0]; ay += p[1]; }
      out.push([ax / 5 / S, ay / 5 / S]);
    }
    out.push(out[0]);
    return out;
  }

  // A path that remembers how long it is, so part of it can be drawn.
  function makePath() {
    return { x: [], y: [], pen: [], cum: [], length: 0 };
  }
  function addPoint(p, x, y, pen) {
    const n = p.x.length;
    if (n && pen) p.length += Math.hypot(x - p.x[n - 1], y - p.y[n - 1]);
    p.x.push(x); p.y.push(y); p.pen.push(pen && n > 0); p.cum.push(p.length);
  }
  // Draw only the stretch of the path between distances a and b along it.
  function drawPart(p, a, b) {
    if (b <= a) return;
    ctx.beginPath();
    let down = false;
    for (let i = 1; i < p.x.length; i++) {
      if (!p.pen[i]) { down = false; continue; }
      const s0 = p.cum[i - 1], s1 = p.cum[i];
      if (s1 <= a || s0 >= b || s1 === s0) { down = false; continue; }
      const t0 = clamp((a - s0) / (s1 - s0)), t1 = clamp((b - s0) / (s1 - s0));
      const x0 = lerp(p.x[i - 1], p.x[i], t0), y0 = lerp(p.y[i - 1], p.y[i], t0);
      if (!down || t0 > 0) ctx.moveTo(x0, y0);
      ctx.lineTo(lerp(p.x[i - 1], p.x[i], t1), lerp(p.y[i - 1], p.y[i], t1));
      down = t1 >= 1;
    }
    ctx.stroke();
  }

  function setup() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    G = clamp(H * 0.2, 80, 240);

    const margin = Math.max(24, W * 0.06);

    // The tagline, shrunk if the window is too narrow for it.
    let tagPx = Math.max(11, G * 0.085);
    tag = makeText(cfg.tagline, tagPx);
    if (tag.w > W - margin * 2) {
      tagPx *= (W - margin * 2) / tag.w;
      tag = makeText(cfg.tagline, tagPx);
    }

    // The big word: how wide it is at a letter height of 1, then scaled to
    // leave room for the woman to appear beside it.
    const letters = [...cfg.name.toUpperCase()].filter(ch => GLYPHS[ch]);
    const unitW = letters.reduce((w, ch) => w + GLYPHS[ch].w + TRACK, -TRACK);
    const cap = Math.min(G * 0.32, (W - margin * 2 - G * 0.75) / unitW);
    const wordW = unitW * cap;

    // The world: x runs to the right, the floor is y = 0, up is negative.
    // At the start the camera is placed so world x equals screen x.
    const tagTop = -G * 0.1 - tag.baseline;
    const nameBase = tagTop - cap * 0.42;
    const girlX = margin + wordW + G * 0.48;
    const houseX = Math.max(W + G * (0.4 - house.LEFT), girlX + G * 8);
    const door = house.door;
    L = {
      margin, girlX, cap, nameBase,
      tag: { x: margin, y: tagTop },
      floorStart: margin,
      houseX,
      lookX: houseX + G * (house.LEFT - 0.9),
      footX: houseX + G * house.foot.x,
      walkSpeed: G * 1.15,
      wideScale: Math.min((H * 0.7) / (G * (house.HEIGHT + 0.2)), (W * 0.92) / (G * (house.RIGHT - house.LEFT + 1.9))),
      stairScale: Math.min(1.3, W / (G * 3)),
      doorScale: Math.min(H / (G * 2.4), W / (G * 1.5)),
      inScale: Math.max(H / (G * door.h), W / (G * door.w)) * 1.7
    };

    // The thread: every letter in turn, then a line across to her foot, then
    // all the way around her outline.
    thread = makePath();
    let x = margin;
    for (const ch of letters) {
      GLYPHS[ch].pts.forEach((p, i) => addPoint(thread, x + p[0] * cap, nameBase - p[1] * cap, i > 0));
      x += (GLYPHS[ch].w + TRACK) * cap;
    }
    thread.lettersEnd = thread.length;

    const gw = G * 0.8, gh = G * 1.1;
    const outline = outlineOf(g => drawGirl(g, gw / 2, gh - 2, G, { solid: true }), gw, gh)
      .map(p => [girlX - gw / 2 + p[0], -(gh - 2) + p[1]]);
    const n = thread.x.length;
    const fromX = thread.x[n - 1], fromY = thread.y[n - 1];
    const to = outline[0] || [girlX, 0];
    for (let i = 1; i <= 24; i++) {                    // a soft curve down to her foot
      const t = i / 24, k = 1 - t;
      const cx = lerp(fromX, to[0], 0.35), cy = to[1];
      addPoint(thread, k * k * fromX + 2 * k * t * cx + t * t * to[0], k * k * fromY + 2 * k * t * cy + t * t * to[1], true);
    }
    thread.bridgeEnd = thread.length;
    outline.forEach(p => addPoint(thread, p[0], p[1], true));
  }

  function reset() {
    stage = "title";
    T = 0; st = 0;
    girl = { x: L.girlX, y: 0, scale: 1, phase: 0, amp: 0, alpha: 0, view: "side", turn: 0 };
    cam = { x: W / 2, y: -H * 0.3, s: 1 };
    camFrom = { ...cam };
    outlineP = detailP = colourP = doorP = 0;
    document.body.classList.remove("inside");
    document.getElementById("inside").setAttribute("aria-hidden", "true");
  }

  function go(next) {
    stage = next;
    st = 0;
    camFrom = { ...cam };
  }

  // Camera positions. x/y is the world point at the centre of the screen.
  function camFollow() {
    // She starts wherever the word left her, and drifts to a third of the way across.
    const startAt = Math.max(L.girlX, W * 0.28);
    const anchor = lerp(startAt, W * 0.28, ease(span(st, 0, 3.5)));
    return { x: Math.max(W / 2, girl.x + W / 2 - anchor), y: -H * 0.3, s: 1 };
  }
  const camWide = () => ({ x: L.houseX + G * ((house.LEFT + house.RIGHT) / 2 - 0.6), y: (-H * 0.36) / L.wideScale, s: L.wideScale });
  const camStairs = () => ({ x: L.footX, y: -G * (house.porch.y + 0.25), s: L.stairScale });
  const camDoor = () => ({ x: L.houseX + G * house.door.x, y: -G * (house.door.y + 0.1), s: L.doorScale });
  const camIn = () => ({ x: L.houseX + G * house.door.x, y: -G * house.door.y, s: L.inScale });
  function camBlend(a, b, t) {
    cam.x = lerp(a.x, b.x, t);
    cam.y = lerp(a.y, b.y, t);
    cam.s = Math.exp(lerp(Math.log(a.s), Math.log(b.s), t));   // even-feeling zoom
  }

  // ---- move the story forward by dt seconds --------------------------------
  function update(dt) {
    T += dt;
    st += dt;
    const stride = dt * (7.6 / (G * 1.15));          // phase per pixel walked

    if (stage === "title") {
      girl.alpha = span(T, 4.0, 4.5);
      if (T >= 4.6) go("walk");
    }

    else if (stage === "walk") {
      const left = L.lookX - girl.x;
      const speed = L.walkSpeed * Math.min(span(st, 0, 0.6) + 0.05, clamp(left / (G * 0.5), 0.04, 1));
      girl.amp = clamp(speed / L.walkSpeed);
      girl.x = Math.min(L.lookX, girl.x + speed * dt);
      girl.phase += speed * stride;
      const c = camFollow();
      cam.x = c.x; cam.y = c.y; cam.s = 1;
      const done = (girl.x - L.girlX) / (L.lookX - L.girlX);
      outlineP = Math.max(outlineP, span(done, 0.15, 1) * 0.6);
      if (left < 0.5) { girl.amp = 0; go("look"); }
    }

    else if (stage === "look") {
      camBlend(camFrom, camWide(), ease(span(st, 0, 3.2)));
      outlineP = Math.max(outlineP, lerp(0.6, 1, span(st, 0, 2.4)));
      detailP = span(st, 1.8, 4.6);
      colourP = span(st, 3.4, 7.2);
      if (st >= 8.6) go("approach");
    }

    else if (stage === "approach") {
      const left = L.footX - girl.x;
      const speed = L.walkSpeed * Math.min(span(st, 0, 0.6) + 0.05, clamp(left / (G * 0.5), 0.04, 1));
      girl.amp = clamp(speed / L.walkSpeed);
      girl.x = Math.min(L.footX, girl.x + speed * dt);
      girl.phase += speed * stride;
      const done = clamp(1 - left / (L.footX - L.lookX));
      girl.scale = lerp(1, house.foot.size, ease(done));   // the steps are a little way off
      camBlend(camFrom, camStairs(), ease(done));
      girl.turn = span(done, 0.9, 1);               // she turns to face the door
      if (left < 0.5) { girl.turn = 1; girl.view = "back"; go("climb"); }
    }

    else if (stage === "climb") {
      const u = span(st, 0.2, 3.4);
      girl.amp = Math.min(1, st * 3) * (1 - span(u, 0.92, 1));
      girl.phase += dt * 7;
      girl.x = L.houseX + G * lerp(house.foot.x, house.porch.x, u);
      girl.y = -G * house.porch.y * u;
      girl.scale = lerp(house.foot.size, house.porch.size * 0.9, u);
      camBlend(camFrom, camDoor(), ease(span(st, 0, 3.6)));
      doorP = ease(span(u, 0.45, 1));
      if (st >= 3.8) go("enter");
    }

    else if (stage === "enter") {
      const u = span(st, 0, 2.8);
      girl.amp = 1 - span(u, 0.5, 0.7);
      girl.phase += dt * 7;
      girl.scale = house.porch.size * lerp(0.9, 0.72, easeOut(span(u, 0, 0.7)));
      girl.alpha = 1 - span(u, 0.35, 0.75);         // lost in the light
      camBlend(camFrom, camIn(), easeIn(u));
      if (u >= 1) enterHouse();
    }
  }

  // ---- drawing -------------------------------------------------------------
  function useCamera() {
    ctx.setTransform(dpr * cam.s, 0, 0, dpr * cam.s,
      dpr * (W / 2 - cam.x * cam.s), dpr * (H / 2 - cam.y * cam.s));
  }
  const penWidth = () => 1.5 / Math.pow(cam.s, 0.8);   // lines stay fine when zoomed

  function drawStroke(s, p) {
    if (p <= 0) return;
    const target = s.len * p;
    ctx.beginPath();
    ctx.moveTo(s.pts[0][0], s.pts[0][1]);
    for (let i = 1; i < s.pts.length; i++) {
      if (s.cum[i] <= target) { ctx.lineTo(s.pts[i][0], s.pts[i][1]); continue; }
      const f = (target - s.cum[i - 1]) / (s.cum[i] - s.cum[i - 1]);
      ctx.lineTo(lerp(s.pts[i - 1][0], s.pts[i][0], f), lerp(s.pts[i - 1][1], s.pts[i][1], f));
      break;
    }
    ctx.stroke();
  }

  // ---- lighting the house ---------------------------------------------------
  // Every colour is a blend of the same three: teal, navy and white.
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
  const TEAL = rgb(cfg.colors.teal), NAVY = rgb(cfg.colors.navy), WHITE = rgb(cfg.colors.white);

  function across(x1, x2, stops) {           // a blend running left to right
    const g = ctx.createLinearGradient(x1, 0, x2, 0);
    stops.forEach(([at, c, a]) => g.addColorStop(at, css(c, a === undefined ? 1 : a)));
    return g;
  }
  function upward(y1, y2, stops) {           // a blend running bottom to top
    const g = ctx.createLinearGradient(0, y1, 0, y2);
    stops.forEach(([at, c, a]) => g.addColorStop(at, css(c, a === undefined ? 1 : a)));
    return g;
  }

  // How one shape of the house looks once it is lit. The light comes from the
  // upper left: the left front is bright, the right front is in soft shade,
  // and the round tower turns from light to dark across its curve.
  function lit(f) {
    const b = f.box, R = house.TOWER;
    const stone = f.color === "white" && b.y2 <= house.PORCH + 0.4 && f.face !== "tower";
    if (f.color === "teal") {
      if (f.face === "tower") return across(-R, R, [[0, mix(TEAL, NAVY, 0.2)], [0.3, mix(TEAL, WHITE, 0.5)], [0.62, TEAL], [1, mix(TEAL, NAVY, 0.5)]]);
      if (f.face === "left") return across(b.x1, b.x2, [[0, mix(TEAL, WHITE, 0.42)], [1, mix(TEAL, WHITE, 0.1)]]);
      return across(b.x1, b.x2, [[0, mix(TEAL, NAVY, 0.28)], [1, mix(mix(TEAL, NAVY, 0.45), WHITE, 0.12)]]);
    }
    if (stone) {
      const dark = f.face === "right" ? 0.12 : 0;
      return upward(b.y1, b.y2, [[0, mix(WHITE, NAVY, 0.3 + dark)], [1, mix(WHITE, NAVY, 0.08 + dark)]]);
    }
    if (f.color === "white") {
      if (f.face === "tower") return across(-R - 0.3, R + 0.3, [[0, mix(WHITE, NAVY, 0.1)], [0.3, WHITE], [1, mix(WHITE, NAVY, 0.32)]]);
      if (f.face === "right") return css(mix(WHITE, NAVY, 0.2));
      return upward(b.y1, b.y2, [[0, mix(WHITE, TEAL, 0.14)], [1, WHITE]]);
    }
    if (f.color === "navy" || f.color === "door") {
      return css(f.face === "right" ? mix(NAVY, [0, 0, 0], 0.18) : mix(NAVY, TEAL, 0.15));
    }
    if (f.color === "glass") {
      // A window with the lights on: bright at the sill, sky-dark at the top.
      return upward(b.y1, b.y2, [[0, WHITE], [0.35, mix(WHITE, TEAL, 0.28)], [0.75, mix(TEAL, NAVY, 0.35)], [1, mix(NAVY, TEAL, 0.2)]]);
    }
    return upward(b.y1, b.y2, [[0, NAVY, 0], [1, NAVY, 0.4]]);     // shade under an overhang
  }

  let silhouette = null;                     // the whole house as one shape
  function houseShape() {
    if (silhouette) return silhouette;
    silhouette = new Path2D();
    for (const f of house.fills) {
      if (f.color === "shade") continue;
      f.pts.forEach((p, i) => (i ? silhouette.lineTo(p[0], p[1]) : silhouette.moveTo(p[0], p[1])));
      silhouette.closePath();
    }
    return silhouette;
  }

  function drawHouse() {
    if (outlineP <= 0) return;
    const r = colourP;                       // 0 = line drawing, 1 = fully lit
    ctx.save();
    ctx.translate(L.houseX, 0);
    ctx.scale(G, -G);                       // house units, with up as up
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // A soft halo of light in the air around the house.
    if (r > 0) {
      const halo = ctx.createRadialGradient(-0.4, 3.4, 0.5, -0.4, 3.4, 6.5);
      halo.addColorStop(0, css(mix(WHITE, TEAL, 0.45), 0.5 * r));
      halo.addColorStop(1, css(mix(WHITE, TEAL, 0.45), 0));
      ctx.fillStyle = halo;
      ctx.fillRect(-7, -1, 14, 11);
      ctx.fillStyle = "#fff";               // but nothing below the pavement
      ctx.fillRect(-7, -1, 14, 1);
    }

    const glow = 0.2 * G * cam.s * dpr;      // how far window light spreads
    for (let layer = 0; layer < house.LAYERS; layer++) {
      for (const f of house.fills) {
        if (f.layer !== layer) continue;
        if (f.color === "shade" && r <= 0) continue;
        ctx.beginPath();
        f.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        if (f.color !== "shade") {
          // Paper white first, so nearer parts hide the lines behind them.
          ctx.fillStyle = "#fff";
          ctx.fill();
        }
        if (r <= 0) continue;
        if (f.color === "glass") {
          // Windows start dark, then come on one by one and spill their light.
          const on = ease(span(r, 0.35 + f.order * 0.4, 0.65 + f.order * 0.4));
          ctx.globalAlpha = Math.min(1, r * 2);
          ctx.fillStyle = css(mix(NAVY, TEAL, 0.1));
          ctx.fill();
          if (on > 0) {
            ctx.globalAlpha = on;
            ctx.shadowColor = css(mix(WHITE, TEAL, 0.2), 0.9);
            ctx.shadowBlur = glow;
            ctx.fillStyle = lit(f);
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.shadowColor = "transparent";
          }
        } else {
          ctx.globalAlpha = f.color === "shade" ? r : Math.min(1, r * 1.6);
          ctx.fillStyle = lit(f);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      // The pen lines soften as the light comes up, but never quite vanish.
      ctx.strokeStyle = INK;
      for (const s of house.strokes) {
        if (s.layer !== layer) continue;
        const detail = s.phase === "detail";
        ctx.globalAlpha = lerp(1, detail ? 0.16 : 0.34, r);
        ctx.lineWidth = (penWidth() * (detail ? 0.6 : 1)) / G;
        drawStroke(s, span(detail ? detailP : outlineP, s.start, s.start + 0.3));
      }
      ctx.globalAlpha = 1;
    }

    // Light falling across the whole building, and a mist at its feet. Both
    // are kept inside the outline of the house, so only the house is lit.
    if (r > 0) {
      ctx.save();
      ctx.clip(houseShape());
      ctx.globalCompositeOperation = "screen";
      const sun = ctx.createLinearGradient(house.LEFT, house.HEIGHT, house.RIGHT * 0.4, 0.5);
      sun.addColorStop(0, css(WHITE, 0.6 * r));
      sun.addColorStop(0.5, css(WHITE, 0.14 * r));
      sun.addColorStop(1, css(WHITE, 0));
      ctx.fillStyle = sun;
      ctx.fillRect(-7, 0, 14, 8);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = upward(0, 2.2, [[0, WHITE, 0.5 * r], [1, WHITE, 0]]);
      ctx.fillRect(-7, 0, 14, 2.2);
      ctx.restore();
    }

    // The door opening onto white light.
    if (doorP > 0) {
      const q = house.door.quad;
      ctx.globalAlpha = doorP;
      ctx.shadowColor = css(WHITE, 0.95);
      ctx.shadowBlur = glow * 2.5;
      ctx.fillStyle = cfg.colors.white;
      ctx.beginPath();
      q.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // The tagline, and the floor it is pulled down into.
  function drawFloor() {
    const fade = span(T, 0.2, 1.1);
    const wipe = ease(span(T, 1.9, 3.4));               // 0 = all there, 1 = all gone
    const edge = L.tag.x + tag.w * wipe;
    const midY = L.tag.y + tag.baseline * 0.72;

    if (wipe < 1 && fade > 0) {
      const cut = Math.floor(tag.canvas.width * wipe);
      ctx.globalAlpha = fade;
      ctx.drawImage(tag.canvas, cut, 0, tag.canvas.width - cut, tag.canvas.height,
        L.tag.x + cut / dpr, L.tag.y, (tag.canvas.width - cut) / dpr, tag.canvas.height / dpr);
      ctx.globalAlpha = 1;
    }
    if (wipe <= 0) return;

    // Once the words are gone the floor runs on ahead, faster and faster.
    const tau = Math.max(0, T - 3.4);
    const end = edge + G * 0.1 + G * (0.5 * tau + 2.2 * tau * tau);
    const left = cam.x - W / 2 / cam.s - 10, right = cam.x + W / 2 / cam.s + 10;
    const a = Math.max(L.floorStart, left), b = Math.min(end, right);

    ctx.strokeStyle = INK;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = penWidth() * 1.15;
    ctx.beginPath();
    if (wipe < 1) {
      // The thread leaving the last letter and bending down to the ground.
      ctx.moveTo(edge, midY);
      ctx.bezierCurveTo(edge + G * 0.1, midY, edge + G * 0.1, 0, edge + G * 0.1, 0);
      ctx.lineTo(L.floorStart, 0);
    } else if (b > a) {
      ctx.moveTo(a, 0);
      ctx.lineTo(b, 0);
    }
    ctx.stroke();

    // Small stitches under the line, so you can feel the ground moving past.
    if (b <= a) return;
    const gap = G * 0.37;
    ctx.lineWidth = penWidth() * 0.8;
    ctx.beginPath();
    for (let k = Math.floor(a / gap); k * gap < b; k++) {
      const n = Math.abs(Math.sin(k * 91.7) * 43758.5453) % 1;
      const x = k * gap + n * gap;
      if (x < a || x > b || n < 0.45) continue;
      ctx.moveTo(x, G * 0.025);
      ctx.lineTo(x, G * (0.04 + n * 0.035));
    }
    ctx.stroke();
  }

  // The big word, and the thread it unravels into.
  function drawThread() {
    const alpha = span(T, 0.2, 1.1) * (1 - span(T, 4.2, 4.6));
    if (alpha <= 0) return;
    const bold = L.cap * 0.15;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = INK;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // First the heavy letters slim down to a thread...
    ctx.lineWidth = lerp(bold, penWidth() * 1.15, ease(span(T, 1.2, 1.9)));
    // ...then the far end runs off to draw her while the near end is used up.
    const head = lerp(thread.lettersEnd, thread.length, ease(span(T, 1.9, 4.0)));
    const tail = lerp(0, thread.bridgeEnd, ease(span(T, 2.1, 4.2)));
    drawPart(thread, tail, head);
    ctx.globalAlpha = 1;
  }

  function drawFrame() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    useCamera();
    drawHouse();
    drawFloor();
    drawThread();
    if (girl.alpha > 0) {
      const h = G * girl.scale;
      const o = { phase: girl.phase, amp: girl.amp };
      if (girl.turn > 0 && girl.turn < 1) {
        // Turning to face the door: squeeze the side view thin, then open the back view.
        ctx.save();
        ctx.translate(girl.x, 0);
        ctx.scale(Math.max(0.12, Math.abs(1 - girl.turn * 2)), 1);
        drawGirl(ctx, 0, girl.y, h, { ...o, view: girl.turn < 0.5 ? "side" : "back", alpha: girl.alpha });
        ctx.restore();
      } else {
        drawGirl(ctx, girl.x, girl.y, h, { ...o, view: girl.view, alpha: girl.alpha });
      }
    }
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    update(dt);
    if (stage !== "inside") {
      drawFrame();
      raf = requestAnimationFrame(tick);
    }
  }

  // ---- inside the house ------------------------------------------------------
  function enterHouse() {
    stage = "inside";
    cancelAnimationFrame(raf);
    const film = document.getElementById("film");
    if (!film.firstChild && (cfg.video || cfg.youtube)) {
      film.hidden = false;
      if (cfg.video) {
        const v = document.createElement("video");
        v.src = cfg.video;
        v.muted = true; v.loop = true; v.playsInline = true; v.controls = false;
        film.appendChild(v);
      } else {
        const f = document.createElement("iframe");
        f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(cfg.youtube)}?autoplay=1&mute=1&playsinline=1&rel=0`;
        f.allow = "autoplay; fullscreen; picture-in-picture";
        f.title = "Embassy house tour";
        film.appendChild(f);
      }
    }
    const v = film.querySelector("video");
    if (v) { v.currentTime = 0; v.play().catch(() => {}); }
    document.body.classList.add("inside");
    document.getElementById("inside").setAttribute("aria-hidden", "false");
    document.getElementById("inside").scrollTop = 0;
  }

  function start() {
    cancelAnimationFrame(raf);
    const v = document.querySelector("#film video");
    if (v) v.pause();
    setup();
    reset();
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  document.getElementById("inside-tag").textContent = cfg.tagline;
  document.getElementById("skip").addEventListener("click", enterHouse);
  document.getElementById("replay").addEventListener("click", start);

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (stage !== "inside") start(); }, 200);
  });

  // People who have asked their device for less motion go straight inside.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setup(); reset(); drawFrame(); enterHouse();
  } else {
    start();
  }

  // A handle for checking a single moment of the story while building it.
  window.__embassy = {
    seek(seconds) {
      cancelAnimationFrame(raf);
      setup(); reset();
      for (let t = 0; t < seconds && stage !== "inside"; t += 1 / 60) update(1 / 60);
      if (stage !== "inside") drawFrame();
      return stage;
    },
    play: start
  };
})();
