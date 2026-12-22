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
  const INK = "#000";

  // ---- small helpers -------------------------------------------------------
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const span = (t, from, to) => clamp((t - from) / (to - from));
  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeIn = t => t * t * t;

  // ---- everything that depends on the size of the window --------------------
  let W, H, dpr, G;            // G = the woman's height in pixels
  let L;                       // layout: where things sit in the world
  let flow;                    // the thread, as a list of points from the word to her
  let tag, word;               // the tagline and the big word, as small pictures

  // ---- the story's moving parts --------------------------------------------
  let stage, T, st;            // current stage, total time, time in this stage
  let girl, cam, camFrom;
  let aim, view;               // where the camera is told to look, and where it has glided to
  let outlineP, detailP, colourP, doorP, treeP, peopleP;
  let raf = 0, last = 0;

  function makeText(str, px, weight = 400, spacing = 0.06) {
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    const font = `${weight} ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    g.font = font;
    const widths = [...str].map(ch => g.measureText(ch).width + px * spacing);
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

    // The big word, in the same plain type as everything else, sized to
    // leave room for the woman to appear beside it.
    const name = cfg.name.toUpperCase();
    const CAPS = 0.716;                         // height of a capital, as a share of the type size
    let cap = G * 0.32;
    word = makeText(name, cap / CAPS, 700, 0.1);
    const room = W - margin * 2 - G * 0.75;
    if (word.w > room) {
      cap *= room / word.w;
      word = makeText(name, cap / CAPS, 700, 0.1);
    }
    const wordW = word.w - (cap / CAPS) * 0.1;  // without the gap after the last letter

    // The world: x runs to the right, the floor is y = 0, up is negative.
    // At the start the camera is placed so world x equals screen x.
    const tagTop = -G * 0.1 - tag.baseline;
    const nameBase = tagTop - cap * 0.42;
    const girlX = margin + wordW + G * 0.48;
    const houseX = Math.max(W + G * (0.4 - house.LEFT), girlX + G * (13.4 - house.LEFT));
    const door = house.door;
    L = {
      margin, girlX, cap, nameBase, wordW,
      lineY: nameBase - cap * 0.5,              // the thread runs through the middle of the word
      tag: { x: margin, y: tagTop },
      floorStart: margin,
      houseX,
      lookX: houseX + G * (house.LEFT - 0.9),
      footX: houseX + G * house.foot.x,
      walkSpeed: G * 0.85,
      wideScale: Math.min((H * 0.7) / (G * (house.HEIGHT + 0.2)), (W * 0.92) / (G * (house.RIGHT - house.LEFT + 1.9))),
      stairScale: Math.min(1.3, W / (G * 3)),
      doorScale: Math.min(H / (G * 2.4), W / (G * 1.5)),
      inScale: Math.max(H / (G * door.h), W / (G * door.w)) * 1.7
    };
  }

  // The thread from the word to her: a loose, wandering line with a few curls
  // in it, like something drawn in one go without lifting the pen.
  function makeFlow() {
    const x0 = L.margin, x1 = L.girlX - G * 0.02, y0 = L.lineY;
    flow = [];
    for (let i = 0; i <= 420; i++) {
      const t = i / 420;
      const drift = Math.sin(t * Math.PI) * (Math.sin(t * Math.PI * 3.2 + 0.4) * 0.11 + Math.sin(t * Math.PI * 1.3) * 0.07);
      const curl = ease(span(t, 0.42, 0.56)) * (1 - ease(span(t, 0.84, 0.97)));
      const turn = span(t, 0.46, 0.95) * Math.PI * 6;
      flow.push([
        lerp(x0, x1, t) + G * 0.12 * curl * Math.sin(turn),
        y0 - G * drift - G * 0.12 * curl * (1 - Math.cos(turn))
      ]);
    }
  }

  function reset() {
    makeFlow();
    stage = "title";
    T = 0; st = 0;
    girl = { x: L.girlX, y: 0, scale: 1, phase: 0, amp: 0, alpha: 0, view: "side", turn: 0, face: 1, skip: 0, look: 0 };
    cam = { x: W / 2, y: -H * 0.3, s: 1 };
    camFrom = { ...cam };
    aim = { ...cam };
    view = { x: cam.x, y: cam.y, z: Math.log(cam.s) };
    outlineP = detailP = colourP = doorP = treeP = peopleP = 0;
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
  // Straight into her back, until her black shape is all there is to see.
  const camIn = () => {
    const h = G * house.porch.size * 0.72;
    return { x: girl.x, y: girl.y - h * 0.86, s: Math.hypot(W, H) / (h * 0.05) };
  };
  function camBlend(a, b, t) {
    cam.x = lerp(a.x, b.x, t);
    cam.y = lerp(a.y, b.y, t);
    cam.s = Math.exp(lerp(Math.log(a.s), Math.log(b.s), t));   // even-feeling zoom
  }

  // ---- move the story forward by dt seconds --------------------------------
  function update(dt) {
    T += dt;
    st += dt;
    Object.assign(cam, aim);                         // the story steers the aim...
    steer(dt);
    Object.assign(aim, cam);
    // ...and the picture glides after it, like a camera with some weight to it.
    const grip = stage === "enter" ? lerp(4, 40, span(st, 2.0, 4.6)) : 3.2;
    const k = 1 - Math.exp(-dt * grip);
    view.x += (aim.x - view.x) * k;
    view.y += (aim.y - view.y) * k;
    view.z += (Math.log(aim.s) - view.z) * k;
    cam.x = view.x; cam.y = view.y; cam.s = Math.exp(view.z);
  }

  function steer(dt) {
    const stride = dt * (6.4 / (G * 0.85));          // phase per pixel walked

    if (stage === "title") {
      girl.alpha = T >= 3.1 ? 1 : 0;              // the line arrives, and she is there: solid black
      if (T >= 4.5) go("walk");
    }

    else if (stage === "walk") {
      // Her walk has a few beats to it: she sets off, breaks into a skip,
      // stops to look back the way she came, and walks on.
      const soft = (from, to) => ease(span(st, from, to));
      const skip = soft(4.0, 4.6) * (1 - soft(6.8, 7.4));
      const pause = soft(7.6, 8.4) * (1 - soft(10.0, 10.8));
      const lookBack = soft(8.5, 9.0) - soft(9.5, 10.0);

      const left = L.lookX - girl.x;
      const pace = (1 + 0.45 * skip) * (1 - pause);
      const speed = L.walkSpeed * Math.min(ease(span(st, 0, 1.6)) * 0.97 + 0.03, clamp(left / (G * 0.7), 0.03, 1)) * pace;
      girl.amp = clamp(speed / L.walkSpeed);
      girl.x = Math.min(L.lookX, girl.x + speed * dt);
      girl.phase += speed * stride * (1 - 0.2 * skip);       // a skip is a longer, slower step
      girl.skip = skip;
      girl.y = -G * 0.085 * skip * Math.pow(Math.cos(girl.phase), 2);   // off the ground between steps
      girl.face = 1 - 2 * lookBack;                  // 1 = facing the house, -1 = facing back
      const c = camFollow();
      cam.x = c.x; cam.y = c.y; cam.s = 1;
      const done = (girl.x - L.girlX) / (L.lookX - L.girlX);
      outlineP = Math.max(outlineP, span(done, 0.15, 1) * 0.6);
      if (left < 0.5) { girl.amp = 0; girl.y = 0; girl.face = 1; girl.skip = 0; go("look"); }
    }

    else if (stage === "look") {
      camBlend(camFrom, camWide(), ease(span(st, 0, 3.2)));
      girl.look = ease(span(st, 0.3, 3.4));         // her head tips back as the whole house comes into view
      outlineP = Math.max(outlineP, lerp(0.6, 1, span(st, 0, 2.4)));
      detailP = span(st, 1.8, 4.6);
      colourP = span(st, 3.4, 7.2);
      treeP = span(st, 6.8, 10.2);                  // then the trees come up around it
      peopleP = span(st, 8.8, 10.4);                // and the people of the house come to the windows
      if (st >= 13) go("approach");
    }

    else if (stage === "approach") {
      const left = L.footX - girl.x;
      const speed = L.walkSpeed * Math.min(ease(span(st, 0, 1.6)) * 0.97 + 0.03, clamp(left / (G * 0.7), 0.03, 1));
      girl.amp = clamp(speed / L.walkSpeed);
      girl.x = Math.min(L.footX, girl.x + speed * dt);
      girl.phase += speed * stride;
      const done = clamp(1 - left / (L.footX - L.lookX));
      girl.scale = lerp(1, house.foot.size, ease(done));   // the steps are a little way off
      camBlend(camFrom, camStairs(), ease(done));
      girl.turn = span(done, 0.9, 1);               // she turns to face the door
      girl.look = Math.max(0, girl.look - dt * 0.9);
      if (left < 0.5) { girl.turn = 1; girl.view = "back"; go("climb"); }
    }

    else if (stage === "climb") {
      const u = span(st, 0.2, 3.4);
      girl.amp = Math.min(1, st * 3) * (1 - span(u, 0.92, 1));
      girl.phase += dt * 5.4;
      girl.x = L.houseX + G * lerp(house.foot.x, house.porch.x, u);
      girl.y = -G * house.porch.y * u;
      girl.scale = lerp(house.foot.size, house.porch.size * 0.9, u);
      camBlend(camFrom, camDoor(), ease(span(st, 0, 3.6)));
      doorP = ease(span(u, 0.45, 1));
      if (st >= 3.8) go("enter");
    }

    else if (stage === "enter") {
      const u = span(st, 0, 4.8);                   // a long, slow move in on the back of her head
      girl.amp = 1 - span(u, 0.3, 0.45);
      girl.phase += dt * 5.4;
      girl.scale = house.porch.size * lerp(0.9, 0.72, easeOut(span(u, 0, 0.45)));
      camBlend(camFrom, camIn(), u * u);
      if (u >= 1) enterHouse();                     // by now her black shape fills the screen
    }
  }

  // ---- drawing -------------------------------------------------------------
  function useCamera() {
    ctx.setTransform(dpr * cam.s, 0, 0, dpr * cam.s,
      dpr * (W / 2 - cam.x * cam.s), dpr * (H / 2 - cam.y * cam.s));
  }
  const penWidth = () => 1.5 / Math.pow(cam.s, 0.8);   // lines stay fine when zoomed

  // ---- loosening the house ---------------------------------------------------
  // The house is designed with a ruler. Here every edge is cut into short
  // pieces and nudged by a slow, wandering sway, so it reads as drawn by hand
  // in long loose lines. Lines and colours are swayed together, so they still
  // meet, and nothing moves at ground level, so the house stays on the floor.
  function sway(p) {
    const [x, y] = p;
    const a = 0.036 * clamp(y / 0.5);
    return [
      x + a * (Math.sin(y * 2.3 + x * 1.1 + 0.7) + 0.5 * Math.sin(y * 5.1 - x * 2.3)),
      y + a * (Math.sin(x * 2.6 - y * 0.9 + 2.1) + 0.5 * Math.sin(x * 5.7 + y * 1.9))
    ];
  }
  function loose(pts) {
    const out = [];
    pts.forEach((q, i) => {
      if (i) {
        const o = pts[i - 1], n = Math.ceil(Math.hypot(q[0] - o[0], q[1] - o[1]) / 0.12);
        for (let k = 1; k < n; k++) out.push(sway([lerp(o[0], q[0], k / n), lerp(o[1], q[1], k / n)]));
      }
      out.push(sway(q));
    });
    return out;
  }
  for (const st of house.strokes) {
    st.pts = loose(st.pts);
    st.cum = [0];
    for (let i = 1; i < st.pts.length; i++) {
      st.cum.push(st.cum[i - 1] + Math.hypot(st.pts[i][0] - st.pts[i - 1][0], st.pts[i][1] - st.pts[i - 1][1]));
    }
    st.len = st.cum[st.cum.length - 1];
  }
  for (const f of house.fills) {
    if (f.pts.length === 5) f.corners = f.pts.slice(0, 4).map(sway);   // remembered for the people at the windows
    f.pts = loose(f.pts);
  }
  house.door.quad = loose([...house.door.quad, house.door.quad[0]]);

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
      // The drawing itself, on top of the colour.
      ctx.strokeStyle = INK;
      for (const s of house.strokes) {
        if (s.layer !== layer) continue;
        const detail = s.phase === "detail";
        ctx.globalAlpha = lerp(1, detail ? 0.55 : 1, r);        // the pen lines stay; the colour sits under them
        ctx.lineWidth = (penWidth() * (detail ? 0.6 : 1)) / G;
        drawStroke(s, span(detail ? detailP : outlineP, s.start, s.start + 0.3));
      }
      ctx.globalAlpha = 1;
      if (layer === 0) drawPeople();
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

    drawTrees();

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

  // The people of the house, leaning out of some of the upstairs windows to
  // wave at her. Each is a small dark shape against the lit window.
  let waveWindows = null;
  function drawPeople() {
    if (peopleP <= 0) return;
    if (!waveWindows) {
      waveWindows = house.fills
        .filter(f => f.color === "glass" && f.face !== "tower" && f.corners && f.box.y1 > house.PORCH + 0.2)
        .filter((f, i) => i % 2 === 0);
    }
    waveWindows.forEach((f, i) => {
      const up = easeOut(span(peopleP, i * 0.08, i * 0.08 + 0.5));     // they pop up one after another
      if (up <= 0) return;
      const [p0, p1, , p3] = f.corners;                // sill left, top left, sill right
      const ux = p3[0] - p0[0], uy = p3[1] - p0[1], vx = p1[0] - p0[0], vy = p1[1] - p0[1];
      const w = Math.hypot(ux, uy), h = Math.hypot(vx, vy);
      const at = (u, v) => [p0[0] + ux * u + vx * (v * w / h), p0[1] + uy * u + vy * (v * w / h)];   // v in window-widths above the sill
      const bob = Math.sin(T * 5 + i * 2.1) * 0.02;
      const rise = up - 1 + bob;                       // below the sill until they stand up
      ctx.save();
      ctx.beginPath();                                 // nothing shows below the sill
      const a = at(-1, 0), b = at(2, 0), c = at(2, 3), d = at(-1, 3);
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]);
      ctx.clip();
      // Drawn like the rest: a plain white figure with a single pen line round it.
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = INK;
      ctx.lineWidth = penWidth() / G;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const base = rise * 0.7;
      // Arms first, so the body sits in front of them.
      for (const side of i % 3 === 0 ? [1, -1] : [i % 2 ? 1 : -1]) {
        const swing = Math.sin(T * 7 + i * 1.7) * 0.32 * up;
        const sh = at(0.5 + side * 0.24, base + 0.2);
        const el = at(0.5 + side * 0.46, base + 0.34);
        const ha = at(0.5 + side * (0.46 + 0.24 * Math.sin(swing)), base + 0.34 + 0.32 * Math.cos(swing));
        ctx.beginPath();
        ctx.moveTo(sh[0], sh[1]);
        ctx.quadraticCurveTo(el[0], el[1], ha[0], ha[1]);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ha[0], ha[1], 0.045 * w, 0, Math.PI * 2);   // a small open hand
        ctx.fill(); ctx.stroke();
      }
      // Shoulders, then head.
      ctx.beginPath();
      for (let k = 0; k <= 16; k++) {
        const t = (k / 16) * Math.PI;
        const q = at(0.5 + 0.3 * Math.cos(t), base + 0.34 * Math.sin(t));
        k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
      }
      ctx.fill(); ctx.stroke();
      const head = at(0.5, base + 0.47);
      ctx.beginPath();
      ctx.arc(head[0], head[1], 0.15 * w, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    });
  }

  // Trees that grow up around the house once it is built: two palms and a
  // round street tree, in the same blues as the house.
  function drawTrees() {
    if (treeP <= 0) return;
    const grow = i => span(treeP, i * 0.18, i * 0.18 + 0.62);
    palm(house.LEFT - 0.45, 2.5, -0.12, grow(0));
    round(house.RIGHT * 0.56, 2.3, grow(1));
    palm(house.RIGHT + 0.5, 3.3, 0.16, grow(2));
  }
  const pen = () => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = penWidth() / G;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  };
  function trunk(x, top, lean, wide) {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(x - wide, 0);
    ctx.bezierCurveTo(x - wide * 2.2, top * 0.35, x + lean + wide * 0.6, top * 0.6, x + lean - wide * 0.55, top);
    ctx.lineTo(x + lean + wide * 0.55, top);
    ctx.bezierCurveTo(x + lean + wide * 1.8, top * 0.6, x - wide * 0.8, top * 0.35, x + wide, 0);
    ctx.fill();
    pen();
  }
  function palm(x, height, lean, g) {
    if (g <= 0) return;
    const top = height * easeOut(span(g, 0, 0.65));
    const open = easeOut(span(g, 0.4, 1));
    trunk(x, top, lean * top / height, 0.06);
    if (open <= 0) return;
    const cx = x + lean * top / height, n = 11;
    for (let k = 0; k < n; k++) {
      const j = k % 2 ? (n - 1 - (k - 1) / 2) : k / 2;        // outer fronds first, upright ones last
      const a = lerp(-0.5, Math.PI + 0.5, j / (n - 1));
      const len = height * 0.38 * open * (0.8 + 0.2 * Math.sin(j * 5.3));
      const dx = Math.cos(a), dy = Math.sin(a);
      const ex = cx + dx * len, ey = top + dy * len - len * 0.55 * (1 - Math.abs(dy)) * open;
      const mx = cx + dx * len * 0.55, my = top + dy * len * 0.55 + len * 0.24;
      const nx = -dy * len * 0.16, ny = dx * len * 0.16;
      // Each frond is one long loop of line, with a wash of colour inside it.
      ctx.fillStyle = css(mix(WHITE, mix(TEAL, NAVY, [0.1, 0.4, 0.7][j % 3]), 0.75));
      ctx.beginPath();
      ctx.moveTo(cx, top);
      ctx.quadraticCurveTo(mx + nx, my + ny, ex, ey);
      ctx.quadraticCurveTo(mx - nx, my - ny, cx, top);
      ctx.fill();
      pen();
    }
  }
  function round(x, height, g) {
    if (g <= 0) return;
    const top = height * 0.58 * easeOut(span(g, 0, 0.6));
    const open = easeOut(span(g, 0.35, 1));
    trunk(x, top, 0.04, 0.045);
    if (open <= 0) return;
    // The crown: one wobbly line all the way round, like a cloud drawn in one go.
    const r = height * 0.34 * open, cy = top + r * 0.8;
    ctx.fillStyle = css(mix(WHITE, TEAL, 0.6));
    ctx.beginPath();
    for (let k = 0; k <= 90; k++) {
      const t = (k / 90) * Math.PI * 2;
      const rr = r * (1 + 0.13 * Math.sin(t * 5 + 0.6) + 0.06 * Math.sin(t * 9 + 2));
      const qx = x + Math.cos(t) * rr * 1.08, qy = cy + Math.sin(t) * rr * 0.92;
      k ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy);
    }
    ctx.closePath();
    ctx.fill();
    pen();
    // And a loose curl inside it.
    ctx.beginPath();
    for (let k = 0; k <= 60; k++) {
      const t = k / 60, turn = t * Math.PI * 3.2;
      const qx = x - r * 0.1 + Math.cos(turn + 2.4) * r * 0.5 * (1 - t * 0.75);
      const qy = cy + r * 0.05 + Math.sin(turn + 2.4) * r * 0.45 * (1 - t * 0.75);
      k ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy);
    }
    pen();
  }

  // The tagline, and the floor it is pulled down into.
  function drawFloor() {
    const fade = span(T, 0.2, 1.1);
    const wipe = ease(span(T, 1.9, 3.4));               // 0 = all there, 1 = all gone
    const edge = L.tag.x + tag.w * wipe;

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
    const end = edge + G * (0.5 * tau + 2.2 * tau * tau);
    const left = cam.x - W / 2 / cam.s - 10, right = cam.x + W / 2 / cam.s + 10;
    const a = Math.max(L.floorStart, left), b = Math.min(end, right);

    ctx.strokeStyle = INK;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = penWidth() * 1.15;
    ctx.beginPath();
    if (wipe < 1) {
      // The floor is laid down under the words as they go.
      ctx.moveTo(L.floorStart, 0);
      ctx.lineTo(edge, 0);
    } else if (b > a) {
      ctx.moveTo(a, 0);
      ctx.lineTo(b, 0);
    }
    ctx.stroke();
  }

  // The big word, and the single straight thread it is pulled into.
  const herLeft = () => L.girlX - G * 0.2, herRight = () => L.girlX + G * 0.2;
  const herEdge = () => lerp(herLeft(), herRight(), ease(span(T, 3.1, 4.0)));   // how much of her is there yet
  function drawThread() {
    if (T >= 4.2) return;
    const shown = span(T, 0.2, 1.1);
    if (shown <= 0) return;
    // The word is pulled away from its far end, letter by letter...
    const pulled = ease(span(T, 1.9, 3.2));
    const wordEnd = L.margin + L.wordW * (1 - pulled);
    if (pulled < 1) {
      const keep = Math.ceil(word.canvas.width * (L.wordW / word.w) * (1 - pulled));
      ctx.globalAlpha = shown;
      ctx.drawImage(word.canvas, 0, 0, keep, word.canvas.height,
        L.margin, L.nameBase - word.baseline, keep / dpr, word.canvas.height / dpr);
      ctx.globalAlpha = 1;
    }
    if (T < 1.9) return;
    // ...into one flowing line that wanders across to where she stands, curls
    // over on itself a couple of times, and runs into her.
    const N = flow.length - 1;
    const wordAt = L.wordW / (L.girlX - G * 0.02 - L.margin);      // how far along the line the word ends
    const head = lerp(wordAt, 1, ease(span(T, 1.9, 3.3)));
    const tail = pulled < 1 ? wordAt * (1 - pulled) : ease(span(T, 3.2, 4.2));
    const from = Math.round(tail * N), to = Math.round(head * N);
    if (to <= from) return;
    ctx.strokeStyle = INK;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = penWidth() * 1.15;
    ctx.beginPath();
    ctx.moveTo(flow[from][0], flow[from][1]);
    for (let i = from + 1; i <= to; i++) ctx.lineTo(flow[i][0], flow[i][1]);
    ctx.stroke();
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
      const o = { phase: girl.phase, amp: girl.amp, skip: girl.skip, look: girl.look };
      if (girl.turn > 0 && girl.turn < 1) {
        // Turning to face the door: squeeze the side view thin, then open the back view.
        ctx.save();
        ctx.translate(girl.x, 0);
        ctx.scale(Math.max(0.12, Math.abs(1 - girl.turn * 2)), 1);
        drawGirl(ctx, 0, girl.y, h, { ...o, view: girl.turn < 0.5 ? "side" : "back", alpha: girl.alpha });
        ctx.restore();
      } else {
        const arriving = stage === "title" && T < 4.0;
        if (arriving) {                            // only the part of her the line has reached
          ctx.save();
          ctx.beginPath();
          ctx.rect(herLeft() - 2, -G * 1.2, herEdge() - herLeft() + 2, G * 1.3);
          ctx.clip();
        }
        if (girl.face !== 1) {
          // Turning: she narrows edge-on, then opens out facing the other way.
          const wide = Math.max(0.1, Math.abs(girl.face)) * (girl.face < 0 ? -1 : 1);
          ctx.save();
          ctx.translate(girl.x, 0);
          ctx.scale(wide, 1);
          drawGirl(ctx, 0, girl.y, h, { ...o, view: girl.view, alpha: girl.alpha });
          ctx.restore();
        } else {
          drawGirl(ctx, girl.x, girl.y, h, { ...o, view: girl.view, alpha: girl.alpha });
        }
        if (arriving) ctx.restore();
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
