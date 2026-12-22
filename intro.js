// The opening of the Embassy site, told as one continuous drawing:
//
//   title     white page, EMBASSY and the tagline in the bottom-left corner.
//             The word turns into a girl; the tagline crumbles into a floor.
//   walk      she walks, the floor runs ahead of her, and the house starts to
//             sketch itself out of the floor.
//   look      she stops and looks up. The camera pulls back, the sketch is
//             finished, details appear, and colour washes in.
//   approach  she walks to the foot of the stairs as the camera moves in.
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
  let seed = 7;
  const rand = () => {                      // repeatable "random" numbers
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // ---- everything that depends on the size of the window --------------------
  let W, H, dpr, G;            // G = the girl's height in pixels
  let L;                       // layout: where things sit in the world
  let name, tag;               // the two pieces of text, as images and dots
  let dots, crumbs;            // dots for EMBASSY -> girl, and tagline -> floor

  // ---- the story's moving parts --------------------------------------------
  let stage, T, st;            // current stage, total time, time in this stage
  let girl, cam, camFrom;
  let outlineP, detailP, colourP, doorP;
  let raf = 0, last = 0;

  function makeText(str, px, weight, tracking, count) {
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    const font = `${weight} ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    g.font = font;
    const widths = [...str].map(ch => g.measureText(ch).width + px * tracking);
    const w = widths.reduce((a, b) => a + b, 0);
    const h = px * 1.3;
    c.width = Math.ceil(w * dpr) + 2;
    c.height = Math.ceil(h * dpr) + 2;
    g.scale(dpr, dpr);
    g.font = font;
    g.fillStyle = INK;
    g.textBaseline = "alphabetic";
    let x = 0;
    [...str].forEach((ch, i) => { g.fillText(ch, x, px); x += widths[i]; });
    return { canvas: c, w, h, baseline: px, points: sample(c, count) };
  }

  // Pick `count` random spots that land on ink, in ordinary (CSS) pixels.
  function sample(c, count) {
    const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const inked = [];
    for (let i = 3, p = 0; i < data.length; i += 4, p++) if (data[i] > 128) inked.push(p);
    const pts = [];
    if (!inked.length) return pts;
    for (let i = 0; i < count; i++) {
      const p = inked[Math.floor(rand() * inked.length)];
      pts.push({
        x: ((p % c.width) + rand()) / dpr,
        y: (Math.floor(p / c.width) + rand()) / dpr
      });
    }
    return pts;
  }

  function setup() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    G = clamp(H * 0.2, 80, 240);
    seed = 7;

    const margin = Math.max(24, W * 0.06);
    const floorY = H * 0.8;                 // where the floor sits on screen

    // Text sizes, shrunk if the window is too narrow for the big word.
    let namePx = G * 0.36;
    let tagPx = Math.max(11, G * 0.085);
    name = makeText(cfg.name, namePx, 700, 0.14, 10);
    const fit = Math.min(1, (W - margin * 2) / name.w);
    namePx *= fit;
    name = makeText(cfg.name, namePx, 700, 0.14, 1700);
    tag = makeText(cfg.tagline, tagPx, 400, 0.06, 650);
    if (tag.w > W - margin * 2) {
      tagPx *= (W - margin * 2) / tag.w;
      tag = makeText(cfg.tagline, tagPx, 400, 0.06, 650);
    }

    // The world: x runs to the right, the floor is y = 0, up is negative.
    // At the start the camera is placed so world x equals screen x.
    const tagTop = -G * 0.1 - tag.baseline;
    const nameTop = tagTop - name.h * 0.92;
    const girlX = margin + G * 0.3;
    const houseX = Math.max(W + G * 3, girlX + G * 8);
    L = {
      margin, floorY, girlX,
      tag: { x: margin, y: tagTop },
      name: { x: margin, y: nameTop },
      floorStart: girlX - G * 0.45,
      houseX,
      lookX: houseX - G * 3.3,
      walkSpeed: G * 1.15,
      wideScale: Math.min((H * 0.68) / (G * 5.6), (W * 0.92) / (G * 6.4)),
      stairScale: Math.min(1.25, W / (G * 3.2)),
      doorScale: Math.min(H / (G * 2.6), W / (G * 1.6))
    };
    L.inScale = Math.max(H / (G * 0.9), W / (G * 0.6)) * 1.5;

    // Dots that start as the word EMBASSY and end as the girl.
    const off = document.createElement("canvas");
    const gw = G * 0.7, gh = G * 1.1;
    off.width = Math.ceil(gw * dpr);
    off.height = Math.ceil(gh * dpr);
    const og = off.getContext("2d");
    og.scale(dpr, dpr);
    drawGirl(og, gw / 2, gh - 2, G, { phase: 0, amp: 0 });
    const body = sample(off, name.points.length)
      .map(p => ({ x: girlX - gw / 2 + p.x, y: -(gh - 2) + p.y }))
      .sort((a, b) => b.y - a.y);                       // feet first
    const letters = name.points
      .map(p => ({ x: L.name.x + p.x, y: L.name.y + p.y }))
      .sort((a, b) => a.x - b.x);                       // left to right
    dots = letters.map((from, i) => ({
      from, to: body[i],
      delay: (i / letters.length) * 0.7 + rand() * 0.45,
      swirl: (rand() - 0.5) * G * 0.5,
      r: 0.9 + rand() * 0.5
    }));

    // Crumbs that start as the tagline and fall to become the floor.
    crumbs = tag.points.map(p => {
      const x = L.tag.x + p.x;
      return {
        x, y: L.tag.y + p.y,
        delay: (p.x / tag.w) * 0.9 + rand() * 0.35,
        drift: (rand() - 0.5) * G * 0.08,
        rest: L.floorStart + Math.pow(rand(), 1.4) * G * 7,
        r: 0.7 + rand() * 0.4
      };
    });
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
  const camFollow = () => ({ x: Math.max(W / 2, girl.x + W * 0.22), y: -H * 0.3, s: 1 });
  const camWide = () => ({ x: L.houseX - G * 0.45, y: (-H * 0.36) / L.wideScale, s: L.wideScale });
  const camStairs = () => ({ x: L.houseX, y: -G * 1.25, s: L.stairScale });
  const camDoor = () => ({ x: L.houseX, y: -G * 1.7, s: L.doorScale });
  const camIn = () => ({ x: L.houseX, y: -G * 1.62, s: L.inScale });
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
      girl.alpha = span(T, 3.9, 4.3);
      if (T >= 4.3) go("walk");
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
      colourP = ease(span(st, 3.4, 6.4));
      if (st >= 7.4) go("approach");
    }

    else if (stage === "approach") {
      const left = L.houseX - girl.x;
      const speed = L.walkSpeed * Math.min(span(st, 0, 0.6) + 0.05, clamp(left / (G * 0.5), 0.04, 1));
      girl.amp = clamp(speed / L.walkSpeed);
      girl.x = Math.min(L.houseX, girl.x + speed * dt);
      girl.phase += speed * stride;
      const done = 1 - left / (L.houseX - L.lookX);
      camBlend(camFrom, camStairs(), ease(clamp(done)));
      girl.turn = span(done, 0.9, 1);               // she turns to face the door
      if (left < 0.5) { girl.turn = 1; girl.view = "back"; go("climb"); }
    }

    else if (stage === "climb") {
      const u = span(st, 0.2, 3.4);
      girl.amp = Math.min(1, st * 3) * (1 - span(u, 0.92, 1));
      girl.phase += dt * 7;
      girl.y = -G * house.PORCH * u;
      girl.scale = lerp(1, 0.78, u);                // further away, so smaller
      camBlend(camFrom, camDoor(), ease(span(st, 0, 3.6)));
      doorP = ease(span(u, 0.45, 1));
      if (st >= 3.8) go("enter");
    }

    else if (stage === "enter") {
      const u = span(st, 0, 2.8);
      girl.amp = 1 - span(u, 0.5, 0.7);
      girl.phase += dt * 7;
      girl.scale = lerp(0.78, 0.6, easeOut(span(u, 0, 0.7)));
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
  const penWidth = () => 1.5 / Math.pow(cam.s, 0.55);   // lines stay fine when zoomed

  function drawStroke(s, p) {
    if (p <= 0) return null;
    const target = s.len * p;
    let tip = s.pts[0];
    ctx.beginPath();
    ctx.moveTo(tip[0], tip[1]);
    for (let i = 1; i < s.pts.length; i++) {
      if (s.cum[i] <= target) { tip = s.pts[i]; ctx.lineTo(tip[0], tip[1]); continue; }
      const f = (target - s.cum[i - 1]) / (s.cum[i] - s.cum[i - 1]);
      tip = [lerp(s.pts[i - 1][0], s.pts[i][0], f), lerp(s.pts[i - 1][1], s.pts[i][1], f)];
      ctx.lineTo(tip[0], tip[1]);
      break;
    }
    ctx.stroke();
    return p < 1 ? tip : null;
  }

  function drawHouse() {
    if (outlineP <= 0) return;
    ctx.save();
    ctx.translate(L.houseX, 0);
    ctx.scale(G, -G);                       // house units, with up as up

    if (colourP > 0) {
      ctx.globalAlpha = colourP;
      for (const f of house.fills) {
        ctx.fillStyle = cfg.colors[f.color];
        ctx.beginPath();
        f.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = ctx.fillStyle = INK;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const tips = [];
    for (const s of house.strokes) {
      const detail = s.phase === "detail";
      const p = span(detail ? detailP : outlineP, s.start, s.start + 0.3);
      ctx.lineWidth = (penWidth() * (detail ? 0.6 : 1)) / G;
      const tip = drawStroke(s, p);
      if (tip) tips.push(tip);
    }
    // A dot rides the tip of every line still being drawn.
    for (const t of tips) {
      ctx.beginPath();
      ctx.arc(t[0], t[1], (penWidth() * 1.5) / G, 0, Math.PI * 2);
      ctx.fill();
    }

    // The door opening: warm light spreading from the middle.
    if (doorP > 0) {
      const d = house.DOOR;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-d.halfW, d.bottom);
      ctx.lineTo(-d.halfW, d.top);
      ctx.arc(0, d.top, d.halfW, Math.PI, 0, true);
      ctx.lineTo(d.halfW, d.bottom);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = cfg.colors.glow;
      ctx.fillRect(-d.halfW * doorP, d.bottom, d.halfW * 2 * doorP, d.top + d.halfW - d.bottom);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFloor() {
    const tau = T - 3.0;
    if (tau <= 0) return;
    const end = L.floorStart + G * (0.5 * tau + 2.2 * tau * tau);
    const left = cam.x - W / 2 / cam.s - 10, right = cam.x + W / 2 / cam.s + 10;
    const a = Math.max(L.floorStart, left), b = Math.min(end, right);
    if (b <= a) return;
    ctx.strokeStyle = ctx.fillStyle = INK;
    ctx.lineCap = "round";
    ctx.lineWidth = penWidth() * 1.15;
    ctx.beginPath();
    ctx.moveTo(a, 0);
    ctx.lineTo(b, 0);
    ctx.stroke();

    // Specks under the line, so you can feel the ground moving past.
    const gap = G * 0.37;
    for (let k = Math.floor(a / gap); k * gap < b; k++) {
      const n = Math.abs(Math.sin(k * 91.7) * 43758.5453) % 1;
      const x = k * gap + n * gap;
      if (x < a || x > b || n < 0.35) continue;
      ctx.beginPath();
      ctx.arc(x, G * (0.03 + n * 0.05), penWidth() * (0.45 + n * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTitle() {
    if (T > 6.5) return;
    ctx.fillStyle = INK;

    // The crisp words, fading in, then handing over to dots.
    const crisp = span(T, 0.2, 1.1) * (1 - span(T, 1.5, 1.9));
    if (crisp > 0) {
      ctx.globalAlpha = crisp;
      ctx.drawImage(name.canvas, L.name.x, L.name.y, name.canvas.width / dpr, name.canvas.height / dpr);
      ctx.drawImage(tag.canvas, L.tag.x, L.tag.y, tag.canvas.width / dpr, tag.canvas.height / dpr);
    }
    const asDots = span(T, 1.5, 1.9);
    if (asDots <= 0) { ctx.globalAlpha = 1; return; }

    // EMBASSY -> girl.
    const fade = asDots * (1 - span(T, 4.0, 4.5));
    if (fade > 0) {
      ctx.globalAlpha = fade;
      ctx.beginPath();
      for (const d of dots) {
        const p = ease(span(T, 1.75 + d.delay, 3.1 + d.delay));
        const bow = Math.sin(Math.PI * p) * d.swirl;
        const x = lerp(d.from.x, d.to.x, p) + bow * 0.4;
        const y = lerp(d.from.y, d.to.y, p) - Math.abs(bow);
        ctx.moveTo(x + d.r, y);
        ctx.arc(x, y, d.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // Tagline -> floor.
    ctx.globalAlpha = asDots;
    for (const c of crumbs) {
      const fall = span(T, 1.9 + c.delay, 2.5 + c.delay);
      const slide = ease(span(T, 2.6 + c.delay, 4.4 + c.delay));
      if (slide >= 1) continue;
      const x = lerp(c.x + c.drift * fall, c.rest, slide);
      const y = lerp(c.y, -1, fall * fall);
      ctx.globalAlpha = asDots * (1 - span(slide, 0.6, 1));
      ctx.beginPath();
      ctx.arc(x, y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFrame() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    useCamera();
    drawHouse();
    drawFloor();
    drawTitle();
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
    // At the very end the doorway's light fills the whole screen.
    if (stage === "enter") {
      const flood = span(st, 2.2, 2.8);
      if (flood > 0) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = flood;
        ctx.fillStyle = cfg.colors.glow;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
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
    const note = document.getElementById("film-note");
    if (!film.firstChild) {
      if (cfg.video) {
        const v = document.createElement("video");
        v.src = cfg.video;
        v.muted = true; v.loop = true; v.playsInline = true; v.controls = false;
        film.appendChild(v);
      } else if (cfg.youtube) {
        const f = document.createElement("iframe");
        f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(cfg.youtube)}?autoplay=1&mute=1&playsinline=1&rel=0`;
        f.allow = "autoplay; fullscreen; picture-in-picture";
        f.title = "Embassy house tour";
        film.appendChild(f);
      } else {
        note.hidden = false;
      }
    }
    const v = film.querySelector("video");
    if (v) { v.currentTime = 0; v.play().catch(() => {}); }
    document.body.classList.add("inside");
    document.getElementById("inside").setAttribute("aria-hidden", "false");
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
