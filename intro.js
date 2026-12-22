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
    const houseX = Math.max(W + G * (0.4 - house.LEFT), girlX + G * (11.0 - house.LEFT));
    const door = house.door;
    L = {
      margin, girlX, cap, nameBase, wordW,
      lineY: nameBase - cap * 0.5,              // the thread runs through the middle of the word
      tag: { x: margin, y: tagTop },
      floorStart: margin,
      houseX,
      lookX: houseX + G * (house.LEFT - 0.9),
      footX: houseX + G * house.foot.x,
      walkSpeed: G * 0.6,
      wideScale: Math.min((H * 0.7) / (G * (house.HEIGHT + 0.2)), (W * 0.92) / (G * (house.RIGHT - house.LEFT + 1.9))),
      stairScale: Math.min(1.3, W / (G * 3)),
      doorScale: Math.min(H / (G * 2.4), W / (G * 1.5)),
      inScale: Math.max(H / (G * door.h), W / (G * door.w)) * 1.7
    };
  }

  // The thread from the word to her: one plain straight line.
  function makeFlow() {
    // It leaves the word level, sinks in a long easy curve to the floor, and
    // runs along the floor to her feet, so she can rise out of the ground line.
    const x0 = L.margin, x1 = L.girlX;
    flow = [];
    for (let i = 0; i <= 200; i++) {
      const t = i / 200;
      flow.push([lerp(x0, x1, t), L.lineY * (1 - ease(span(t, 0.3, 0.82)))]);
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
  // The wide view of the house sits just right of centre, leaving a little
  // more open white on the left where she stands.
  // On a narrow screen there is no room to spare, so it stays centred.
  const camWide = () => {
    const spare = (W - G * (house.RIGHT - house.LEFT + 1.9) * L.wideScale) / 2 - W * 0.03;
    const aside = Math.max(0, Math.min(W / 14, spare)) / L.wideScale;
    return { x: L.houseX + G * ((house.LEFT + house.RIGHT) / 2 - 0.6) - aside, y: (-H * 0.36) / L.wideScale, s: L.wideScale };
  };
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
    const stride = dt * (9.4 / G);                   // phase per pixel walked: her feet cover the ground they land on

    if (stage === "title") {
      girl.alpha = T >= 4.6 ? 1 : 0;              // the line arrives, and she is there: solid black
      if (T >= 7.0) go("walk");
    }

    else if (stage === "walk") {
      // She walks straight to the house at an even pace.
      const soft = (from, to) => ease(span(st, from, to));
      const skip = 0;                           // she simply walks

      const left = L.lookX - girl.x;
      const pace = 1 + 0.45 * skip;
      const speed = L.walkSpeed * Math.min(ease(span(st, 0, 1.6)) * 0.97 + 0.03, clamp(left / (G * 0.7), 0.03, 1)) * pace;
      girl.amp = clamp(speed / L.walkSpeed);
      girl.x = Math.min(L.lookX, girl.x + speed * dt);
      girl.phase += speed * stride * (1 - 0.2 * skip);       // a skip is a longer, slower step
      girl.skip = skip;
      girl.y = -G * 0.085 * skip * Math.pow(Math.cos(girl.phase), 2);   // off the ground between steps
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
      detailP = span(st, 1.2, 3.8);
      colourP = span(st, 2.0, 5.8);
      treeP = span(st, 5.6, 9.0);                   // then the trees come up around it
      peopleP = span(st, 6.6, 11.6);                // and the people of the house come to the windows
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

  // The corners of each plain four-sided shape, remembered so the people at
  // the windows can be placed inside them.
  for (const f of house.fills) {
    if (f.pts.length === 5) f.corners = f.pts.slice(0, 4);
  }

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
  const GOLD = [214, 163, 66], AMBER = [240, 190, 110], ROSE = [212, 38, 130], RED = [176, 42, 46], WOOD = [126, 68, 34],     // the dark panelled wood in the gallery pictures
    VIOLET = [148, 78, 204];   // from the photographs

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
    // Flat inks, like a screenprint: one tone for each side in the light,
    // a darker one for the side in shadow, and a hard edge between them.
    const deepTeal = mix(TEAL, NAVY, 0.42), greyed = mix(WHITE, NAVY, 0.24);
    if (f.color === "teal") {
      if (f.face === "tower") return across(-R, R, [[0, TEAL], [0.6, TEAL], [0.6, deepTeal], [1, deepTeal]]);
      return css(f.face === "left" ? TEAL : deepTeal);
    }
    if (stone) return css(f.face === "right" ? greyed : mix(WHITE, NAVY, 0.05));
    if (f.color === "white") {
      if (f.face === "tower") return across(-R, R, [[0, WHITE], [0.6, WHITE], [0.6, greyed], [1, greyed]]);
      return css(f.face === "right" ? greyed : WHITE);
    }
    if (f.color === "block") {                 // stone blocks, each a slightly different grey
      return css(NAVY, 0.03 + f.order * 0.13);
    }
    if (f.color === "door") return css(WOOD);
    if (f.color === "glint") return css(mix(NAVY, WHITE, 0.22));   // sky caught in the door's glass
    if (f.color === "navy") {
      return css(f.face === "right" ? mix(NAVY, [0, 0, 0], 0.2) : NAVY);
    }
    // Small touches of the colours in the photographs: gilt, lamplight, pink light.
    if (f.color === "gold") return css(f.face === "right" ? mix(GOLD, NAVY, 0.25) : GOLD);
    if (f.color === "rose") return css(ROSE);
    if (f.color === "amber") return css(AMBER);
    if (f.color === "red") return css(RED);
    if (f.color === "violet") return css(VIOLET);
    if (f.color === "glass" && f === lamplit()) return css(AMBER);
    // A party going on quietly in the ground-floor room behind the palm: its
    // window drifts slowly from one soft colour to the next.
    if (f.color === "glass" && f === partyWindow()) {
      const hues = [ROSE, VIOLET, AMBER, GOLD];
      const at = performance.now() / 2600, k = Math.floor(at) % hues.length;
      const hue = mix(hues[k], hues[(k + 1) % hues.length], ease(at - Math.floor(at)));
      return css(mix(mix(WHITE, TEAL, 0.22), hue, 0.42));
    }
    if (f.color === "glass") return css(mix(WHITE, TEAL, f.face === "right" ? 0.22 : 0.07));   // cream panes
    return css(NAVY, 0.3);                     // a flat shadow under an overhang
  }

  // Glass with nobody at it: it mirrors the sky, pale at the top and deep
  // lower down, and is darker on the shaded side of the house.
  function mirror(f) {
    const b = f.box, deep = f.face === "right" ? 0.25 : 0;
    return upward(b.y1, b.y2, [
      [0, mix(mix(NAVY, TEAL, 0.25), [0, 0, 0], 0.15 + deep)], [0.5, mix(mix(TEAL, NAVY, 0.55), [0, 0, 0], deep)],
      [0.85, mix(mix(TEAL, WHITE, 0.35), NAVY, deep)], [1, mix(mix(WHITE, TEAL, 0.25), NAVY, deep)]
    ]);
  }
  const between = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
  const patch = (pts, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
    ctx.fill();
  };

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
          // Windows start dark, then turn to cream one by one, each with the
          // solid shadow its frame throws across the top and one side.
          const on = ease(span(r, 0.35 + f.order * 0.4, 0.65 + f.order * 0.4));
          ctx.globalAlpha = Math.min(1, r * 2);
          ctx.fillStyle = css(mix(NAVY, TEAL, 0.1));
          ctx.fill();
          if (on > 0) {
            ctx.globalAlpha = on;
            ctx.fillStyle = lit(f);
            ctx.fill();
            if (f.corners) {
              ctx.save();
              ctx.clip();
              const [p0, p1, p2, p3] = f.corners;
              patch([p1, p2, between(p2, p3, 0.16), between(p1, p0, 0.16)], css(NAVY, 0.9));
              patch([p0, p1, between(p1, p2, 0.12), between(p0, p3, 0.12)], css(NAVY, 0.9));
              ctx.restore();
            }
          }
        } else {
          ctx.globalAlpha = f.color === "shade" ? r : Math.min(1, r * 1.6);
          ctx.fillStyle = lit(f);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      // The pen lines stay, and thicken into the dark key lines of a print.
      ctx.strokeStyle = css(mix([0, 0, 0], mix(NAVY, [0, 0, 0], 0.3), r));
      for (const s of house.strokes) {
        if (s.layer !== layer) continue;
        const detail = s.phase === "detail";
        ctx.globalAlpha = lerp(1, detail ? 0.75 : 1, r);
        ctx.lineWidth = (penWidth() * (detail ? 0.6 : 1) * (1 + (detail ? 0.15 : 0.7) * r)) / G;
        drawStroke(s, span(detail ? detailP : outlineP, s.start, s.start + 0.3));
      }
      ctx.globalAlpha = 1;
      if (layer === 0) {
        drawPeople();
        drawPorch();
      }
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
  // wave at her. Each is a small black silhouette against the lit window.
  let waveWindows = null;
  // One window with nobody in it glows amber, like a lamp left on.
  let lampWindow;
  function lamplit() {
    if (lampWindow === undefined) {
      const quiet = house.fills.filter(f => f.color === "glass" && f.face === "left" && f.corners && !waving().includes(f));
      lampWindow = quiet[1] || null;
    }
    return lampWindow;
  }
  // The party room: the ground-floor window nearest the corner on the long side.
  let partyRoom;
  function partyWindow() {
    if (partyRoom === undefined) {
      const low = house.fills.filter(f => f.color === "glass" && f.face === "right" && f.corners && f.box.y2 < 3);
      partyRoom = low.sort((p, q) => p.box.x1 - q.box.x1)[0] || null;
    }
    return partyRoom;
  }
  function waving() {
    if (!waveWindows) {
      waveWindows = house.fills
        .filter(f => f.color === "glass" && f.face !== "tower" && f.corners && f.box.y1 > house.PORCH + 0.2)
        .filter((f, i) => i % 6 === 1);                 // just two of them: a quiet house
    }
    return waveWindows;
  }
  function drawPeople() {
    const drawn = ease(span(colourP, 0.55, 0.95));     // the curtains arrive with the light
    if (drawn <= 0) return;
    waving().forEach((f, i) => {
      const [p0, p1, , p3] = f.corners;                // sill left, top left, sill right
      const ux = p3[0] - p0[0], uy = p3[1] - p0[1], vx = p1[0] - p0[0], vy = p1[1] - p0[1];
      const w = Math.hypot(ux, uy), h = Math.hypot(vx, vy), tall = h / w;
      const at = (u, v) => [p0[0] + ux * u + vx * (v * w / h), p0[1] + uy * u + vy * (v * w / h)];   // v in window-widths above the sill
      const quad = pts => {
        ctx.beginPath();
        pts.forEach(([u, v], k) => { const q = at(u, v); k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
        ctx.closePath();
      };

      // Each person has the same three beats, one after another across the
      // house: peek round the curtain, step into view, then raise an arm and wave.
      const t = span(peopleP, i * 0.135, i * 0.135 + 0.44);
      const peek = ease(span(t, 0, 0.26));
      const enter = ease(span(t, 0.46, 0.76));
      const out = ease(span(t, 0.72, 0.95));
      // One wave: the arm goes up, moves across and back, and comes down again.
      const wave = ease(span(t, 0.6, 0.72)) * (1 - ease(span(t, 0.9, 1)));
      const side = i % 2 ? 1 : -1;                     // which side the curtain hangs on
      const edge = 0.4 + 0.035 * Math.sin(peek * Math.PI) * (1 - enter) + 0.05 * enter * (1 - out * 0.4);   // it is nudged aside
      const mid = lerp(lerp(0.2, 0.4, peek), 0.64, enter);                 // where she stands, measured from the curtain side
      const across = u => (side < 0 ? u : 1 - u);

      ctx.save();
      quad([[0, 0], [1, 0], [1, tall], [0, tall]]);    // everything stays inside the glass
      ctx.clip();

      if (t > 0) {
        // Solid black, and the same slim build as her, seen from the waist up.
        const U = 2.1;                                 // her full height, in window-widths
        const bob = 0;
        const lean = (1 - enter) * 0.05 * peek;        // head tipped out first
        const body = (fx, fy) => at(across(mid) + (fx + lean * Math.max(0, fy - 0.6) * 4 * -side) * U, (fy - 0.6) * U + bob);
        const shape = pts => {
          ctx.beginPath();
          const q = pts.map(([fx, fy]) => body(fx, fy)), n = q.length;
          ctx.moveTo((q[n - 1][0] + q[0][0]) / 2, (q[n - 1][1] + q[0][1]) / 2);
          for (let k = 0; k < n; k++) {
            const nx = q[(k + 1) % n];
            ctx.quadraticCurveTo(q[k][0], q[k][1], (q[k][0] + nx[0]) / 2, (q[k][1] + nx[1]) / 2);
          }
          ctx.fill();
        };
        ctx.fillStyle = ctx.strokeStyle = INK;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        const both = i % 3 === 0, hand = -side;        // the free hand, away from the curtain
        for (const arm of [1, -1]) {
          const lift = both || arm === hand ? wave : 0;
          const swing = Math.sin(span(t, 0.68, 0.92) * Math.PI * 3) * 0.38 * lift;
          const ex = lerp(arm * 0.098, arm * 0.2, lift), ey = lerp(0.655, 0.9, lift);
          const hx = lerp(arm * 0.094, ex + arm * 0.15 * Math.sin(0.15 + swing), lift);
          const hy = lerp(0.5, ey + 0.15 * Math.cos(0.15 + swing), lift);
          const sh = body(arm * 0.08, 0.81), el = body(ex, ey), ha = body(hx, hy);
          ctx.beginPath();
          ctx.moveTo(sh[0], sh[1]); ctx.lineTo(el[0], el[1]); ctx.lineTo(ha[0], ha[1]);
          ctx.lineWidth = 0.03 * U * w;
          ctx.stroke();
        }
        shape([[-0.02, 0.885], [-0.062, 0.838], [-0.086, 0.806], [-0.07, 0.735], [-0.048, 0.66], [-0.07, 0.595],
          [-0.085, 0.5], [0.085, 0.5], [0.07, 0.595], [0.048, 0.66], [0.07, 0.735], [0.086, 0.806], [0.062, 0.838], [0.02, 0.885]]);
        shape([[0, 0.988], [-0.038, 0.972], [-0.045, 0.93], [-0.034, 0.888], [0, 0.872], [0.034, 0.888], [0.045, 0.93], [0.038, 0.972]]);
        if (i % 2 === 0) {                             // some have her long hair
          shape([[0, 0.992], [-0.05, 0.955], [-0.058, 0.89], [-0.068, 0.83], [-0.06, 0.775], [-0.03, 0.76],
            [0, 0.77], [0.03, 0.76], [0.06, 0.775], [0.068, 0.83], [0.058, 0.89], [0.05, 0.955]]);
        }
      }

      // The curtain she peeks round, drawn over her: pale cloth with soft folds.
      const cloth = mix(mix(WHITE, TEAL, 0.42), NAVY, f.face === "right" ? 0.25 : 0);
      ctx.globalAlpha = drawn;
      ctx.fillStyle = css(cloth);
      quad([[across(-0.05), 0], [across(edge + 0.03), 0], [across(edge - 0.02), tall * 0.5], [across(edge), tall], [across(-0.05), tall]]);
      ctx.fill();
      ctx.strokeStyle = css(NAVY, 0.6);
      ctx.lineWidth = 0.012 * w;
      for (const fold of [0.3, 0.62, 0.9]) {
        const q0 = at(across(edge * fold), 0), q1 = at(across(edge * fold - 0.015), tall);
        ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.stroke();
      }
      ctx.restore();
    });
  }

  // Two of the household sitting out on the porch, one either side of the
  // door: dark navy chairs, and solid black people in her proportions. They come
  // out after the windows have filled, then one waves and the other nods.
  function drawPorch() {
    const chairs = ease(span(colourP, 0.6, 1));
    if (chairs <= 0) return;
    const sz = 0.68;                                   // a little smaller than her: they are further back
    const k = 0.8 * sz;                                // the wall has receded a little by the door
    [{ u: house.ENTRY + 0.46, y: house.PORCH, dir: -1, chair: true, waves: true, hair: true, at: 0.6 }].forEach((who, i) => {
      // One person sits in a chair on the porch, beside the door.
      const P = (lx, ly) => house.leftAt(who.u + who.dir * lx * sz, who.y + ly * sz);
      const seg = (pts, wide, colour) => {
        ctx.strokeStyle = colour;
        ctx.lineWidth = wide * k;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        pts.forEach(([lx, ly], n) => { const q = P(lx, ly); n ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
        ctx.stroke();
      };
      // The chair: a slatted back, a seat and four slim legs.
      const wood = css(mix(NAVY, [0, 0, 0], 0.2), chairs);     // dark chairs, to show against the white columns
      if (who.chair) {
        seg([[-0.13, 0.02], [-0.13, 0.62]], 0.022, wood);
        seg([[-0.09, 0.28], [-0.09, 0.6]], 0.014, wood);
        seg([[-0.13, 0.6], [-0.07, 0.6]], 0.022, wood);
        seg([[-0.13, 0.27], [0.1, 0.27]], 0.03, wood);
        seg([[0.09, 0.02], [0.09, 0.27]], 0.022, wood);
      }

      const here = ease(span(peopleP, who.at, who.at + 0.12));
      if (here <= 0) return;
      ctx.save();
      // She settles into the chair: revealed from the seat upward.
      const lo = P(-0.4, 0), hi = P(0.5, 0);
      ctx.beginPath();
      ctx.rect(Math.min(lo[0], hi[0]), lo[1] - 0.05, Math.abs(hi[0] - lo[0]), 1.0 * here * sz + 0.05);
      ctx.clip();
      const nod = who.waves ? 0 : Math.sin(T * 1.6 + i * 2) * 0.012;
      const wave = who.waves ? ease(span(peopleP, who.at + 0.1, who.at + 0.18)) * (1 - ease(span(peopleP, who.at + 0.31, who.at + 0.39))) : 0;   // one wave, then the arm rests
      const swing = Math.sin(span(peopleP, who.at + 0.14, who.at + 0.33) * Math.PI * 3) * 0.3 * wave;
      seg([[-0.045, 0.31], [0.15, 0.3]], 0.085, INK);                          // thigh
      seg([[0.15, 0.3], [0.165, 0.04]], 0.05, INK);                            // shin
      seg([[0.165, 0.03], [0.23, 0.025]], 0.035, INK);                         // foot
      seg([[-0.05, 0.33], [-0.058, 0.47], [-0.05, 0.6]], 0.1, INK);            // body
      seg([[-0.05, 0.6], [-0.045, 0.68]], 0.04, INK);                          // neck
      const ex = lerp(0.02, 0.06, wave), ey = lerp(0.46, 0.66, wave);
      seg([[-0.04, 0.61], [ex, ey], [lerp(0.11, ex + 0.1 * Math.sin(0.3 + swing), wave), lerp(0.35, ey + 0.13 * Math.cos(0.3 + swing), wave)]], 0.034, INK);
      ctx.fillStyle = INK;
      const head = P(-0.035 + nod, 0.735 - Math.abs(nod) * 0.5);
      ctx.beginPath();
      ctx.ellipse(head[0], head[1], 0.046 * k, 0.057 * k, 0, 0, Math.PI * 2);
      ctx.fill();
      if (who.hair) seg([[-0.06, 0.77], [-0.09, 0.7], [-0.095, 0.6], [-0.085, 0.52]], 0.05, INK);
      ctx.restore();
    });
  }

  // Trees that grow up beside the house once it is built, in the manner of an
  // architectural rendering.
  function drawTrees() {
    if (treeP <= 0) return;
    const grow = i => span(treeP, i * 0.18, i * 0.18 + 0.62);
    palm(house.RIGHT * 0.3, 3.1, grow(0), 3);
  }
  // The trees in the garden are the real ones: tall spiky palms, each a slim
  // bare trunk that forks near the top into heads of stiff, sword-shaped
  // leaves. Each is worked out once, then drawn flat like the rest of the print.
  const groves = {};
  function plant(seed, height) {
    let n = seed * 9301 + 49297;
    const rnd = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
    const lean = (rnd() - 0.5) * 0.16;
    const top = [lean, height * 0.74];
    const heads = [{ from: [lean * 0.55, height * 0.5], at: top, size: height * 0.27, main: true }];
    const side = rnd() < 0.5 ? -1 : 1;
    heads.push({ from: [lean * 0.6, height * 0.52], at: [lean + side * height * 0.17, height * 0.63], size: height * 0.2 });
    if (height > 2.6) heads.push({ from: [lean * 0.5, height * 0.42], at: [lean - side * height * 0.15, height * 0.53], size: height * 0.17 });
    for (const h of heads) {
      h.leaves = [];
      for (let k = 0; k < 30; k++) {
        const a = (k / 30) * Math.PI * 2 + rnd() * 0.2;
        const up = Math.sin(a);                           // 1 = pointing at the sky, -1 = hanging down
        h.leaves.push({
          a, len: h.size * (0.72 + 0.28 * rnd()) * (up < -0.3 ? 0.7 : 1),
          droop: (1 - up) * 0.1 * Math.sign(Math.cos(a) || 1),
          wide: 0.034 + rnd() * 0.014,
          tone: up > 0.25 && Math.cos(a) < 0.35 && rnd() < 0.55 ? 2 : rnd() < 0.5 ? 1 : 0,
          when: rnd()
        });
      }
      h.leaves.sort((p, q) => p.tone - q.tone);           // shaded leaves first, sunlit ones on top
    }
    return { heads };
  }
  function palm(x, height, g, seed) {
    if (g <= 0) return;
    const t = groves[seed] || (groves[seed] = plant(seed, height));
    const key = css(mix(NAVY, [0, 0, 0], 0.3));
    const inks = [css([36, 66, 48]), css([62, 104, 66]), css([134, 166, 98])];   // the greens of the palm in the photographs
    const up = easeOut(span(g, 0, 0.5));

    // Trunks: the main one from the ground, and a limb out to each other head.
    ctx.strokeStyle = key;
    ctx.lineCap = "round";
    for (const h of t.heads) {
      const from = h.main ? [0, 0] : h.from;
      const rise = h.main ? up : easeOut(span(g, 0.3, 0.6));
      if (rise <= 0) continue;
      ctx.lineWidth = h.main ? 0.085 : 0.06;
      ctx.beginPath();
      ctx.moveTo(x + from[0], from[1]);
      ctx.quadraticCurveTo(x + from[0], lerp(from[1], h.at[1], 0.6 * rise), x + lerp(from[0], h.at[0], rise), lerp(from[1], h.at[1], rise));
      ctx.stroke();
    }

    // Heads of leaves, opening out from the middle of each.
    const blade = (h, l, grow, extra) => {
      const len = l.len * grow + extra;
      const tx = x + h.at[0] + Math.cos(l.a) * len, ty = h.at[1] + Math.sin(l.a) * len - Math.abs(l.droop) * len;
      const nx = -Math.sin(l.a) * (l.wide + extra), ny = Math.cos(l.a) * (l.wide + extra);
      ctx.beginPath();
      ctx.moveTo(x + h.at[0] + nx, h.at[1] + ny);
      ctx.quadraticCurveTo(x + h.at[0] + Math.cos(l.a) * len * 0.6 + nx * 0.7, h.at[1] + Math.sin(l.a) * len * 0.6 + ny * 0.7, tx, ty);
      ctx.quadraticCurveTo(x + h.at[0] + Math.cos(l.a) * len * 0.6 - nx * 0.7, h.at[1] + Math.sin(l.a) * len * 0.6 - ny * 0.7, x + h.at[0] - nx, h.at[1] - ny);
      ctx.fill();
    };
    for (const h of t.heads) {
      const open = span(g, h.main ? 0.45 : 0.55, 1);
      if (open <= 0) continue;
      for (const l of h.leaves) {
        const grow = easeOut(span(open, l.when * 0.5, l.when * 0.5 + 0.5));
        if (grow <= 0) continue;
        ctx.fillStyle = key;
        blade(h, l, grow, 0.014);                         // the key line, as a slightly larger blade behind
        ctx.fillStyle = inks[l.tone];
        blade(h, l, grow, 0);
      }
    }
  }

  // The tagline, and the floor it is pulled down into.
  function drawFloor() {
    const fade = span(T, 0.2, 1.1);
    const wipe = ease(span(T, 3.2, 5.6));               // 0 = all there, 1 = all gone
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
    const tau = Math.max(0, T - 5.6);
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
  const herEdge = () => ease(span(T, 4.5, 6.45));   // how much of her has risen out of the floor yet, feet first
  function drawThread() {
    if (T >= 6.5) return;
    const shown = span(T, 0.2, 1.1);
    if (shown <= 0) return;
    // The word is pulled away from its far end, letter by letter...
    const pulled = ease(span(T, 3.2, 4.5));
    const wordEnd = L.margin + L.wordW * (1 - pulled);
    if (pulled < 1) {
      const keep = Math.ceil(word.canvas.width * (L.wordW / word.w) * (1 - pulled));
      ctx.globalAlpha = shown;
      ctx.drawImage(word.canvas, 0, 0, keep, word.canvas.height,
        L.margin, L.nameBase - word.baseline, keep / dpr, word.canvas.height / dpr);
      ctx.globalAlpha = 1;
    }
    if (T < 3.2) return;
    // ...into a plain line that runs across to where she stands and into her.
    const N = flow.length - 1;
    const wordAt = L.wordW / (L.girlX - G * 0.02 - L.margin);      // how far along the line the word ends
    const head = lerp(wordAt, 1, ease(span(T, 3.2, 4.6)));
    const tail = pulled < 1 ? wordAt * (1 - pulled) : ease(span(T, 4.7, 6.5));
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
        const arriving = stage === "title" && T < 6.5;
        if (arriving) {                            // only the part of her the line has reached
          ctx.save();
          ctx.beginPath();
          ctx.rect(herLeft() - 2, -G * 1.15 * herEdge(), herRight() - herLeft() + 4, G * 1.15 * herEdge() + G * 0.05);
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

  document.getElementById("inside-tag").textContent = cfg.insideTagline || cfg.tagline;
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
