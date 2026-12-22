// The figure: a grown woman, as a solid black silhouette with soft curves
// and no detail.
//
// drawGirl(ctx, x, y, h, options) draws her with her feet at (x, y) and a
// height of h. Options:
//   phase  where she is in her walking step (keeps increasing as she walks)
//   amp    how much she is moving: 0 = standing still, 1 = full stride
//   view   "side" (walking to the right) or "back" (walking away from us)
//   alpha  how solid she is, 0 to 1
//   solid  false draws her as a white figure with a fine outline instead
//
// Each part of her body is a simple closed shape; painted together in black
// they read as one silhouette.

(() => {
  const INK = "#000";
  const PAPER = "#fff";
  const LINE = 0.0105;            // thickness of the contour, in body heights

  // A smooth closed curve through a list of points.
  function smooth(c, pts) {
    const n = pts.length;
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      c.bezierCurveTo(
        p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
        p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
        p2[0], p2[1]);
    }
    c.closePath();
  }

  // A limb segment: fat at one end, slimmer at the other.
  function limb(c, x1, y1, r1, x2, y2, r2) {
    const a = Math.atan2(y2 - y1, x2 - x1);
    c.arc(x1, y1, r1, a + Math.PI / 2, a - Math.PI / 2);
    c.arc(x2, y2, r2, a - Math.PI / 2, a + Math.PI / 2);
    c.closePath();
  }

  // Draw a group of shapes as one outlined form.
  let solid = false;              // true = paint her as a plain black shape
  function group(c, shapes) {
    c.fillStyle = c.strokeStyle = INK;
    c.lineWidth = LINE * 2;
    for (const s of shapes) { c.beginPath(); s(); c.fill(); c.stroke(); }
    if (solid) return;                 // a plain black silhouette
    c.fillStyle = PAPER;
    for (const s of shapes) { c.beginPath(); s(); c.fill(); }
  }

  function ink(c, shape) {
    c.fillStyle = INK;
    c.beginPath(); shape(); c.fill();
  }

  // ---- seen from the side, walking to the right ------------------------------
  function side(c, phase, amp, skip, look) {
    const hip = [-0.008, 0.53], thigh = 0.255, shin = 0.255;   // long legs, like an artist's mannequin

    const legs = [1, -1].map(s => {
      // Walking swing, plus a small relaxed stance when she is standing still.
      const a = s * (Math.sin(phase) * (0.33 + 0.08 * skip) * amp + 0.05 * (1 - amp));
      // An easy, gliding step: the knee stays soft, folds only a little as the
      // leg swings through, and gives slightly as the foot takes her weight.
      const lift = Math.max(0, s * Math.cos(phase));
      const give = Math.max(0, s * Math.sin(phase)) * 0.1;
      const bend = amp * (0.07 + give + (0.4 + 0.5 * skip) * lift * lift * (3 - 2 * lift));
      const kx = hip[0] + Math.sin(a) * thigh, ky = hip[1] - Math.cos(a) * thigh;
      const ax = kx + Math.sin(a - bend) * shin, ay = ky - Math.cos(a - bend) * shin;
      // The foot rolls: toe up as the heel lands, toe down as she pushes off.
      const roll = (a - bend) * 0.55 * amp;
      return { kx, ky, ax, ay, fx: ax + Math.cos(roll) * 0.056, fy: ay - 0.008 + Math.sin(roll) * 0.056 };
    });
    // Keep her feet on the ground, passing her weight smoothly from one foot to
    // the other so her body rises and falls gently instead of jolting.
    const soft = 90;
    const ground = -Math.log(Math.exp(-soft * legs[0].ay) + Math.exp(-soft * legs[1].ay)) / soft + Math.LN2 / soft * (1 - amp);
    c.translate(0, 0.022 - ground);

    const leg = l => [
      () => limb(c, hip[0], hip[1], 0.042, l.kx, l.ky, 0.024),
      () => limb(c, l.kx, l.ky, 0.024, l.ax, l.ay, 0.013),
      () => limb(c, l.ax, l.ay, 0.012, l.fx, l.fy, 0.008)
    ];
    const arm = s => {
      const a = -s * Math.sin(phase) * (0.24 + 0.35 * skip) * amp + 0.03;
      const sx = -0.008, sy = 0.812;
      const ex = sx + Math.sin(a) * 0.16, ey = sy - Math.cos(a) * 0.16;
      const fore = a + 0.1 + 0.12 * amp;
      const hx = ex + Math.sin(fore) * 0.15, hy = ey - Math.cos(fore) * 0.15;
      return [
        () => limb(c, sx, sy, 0.019, ex, ey, 0.014),
        () => limb(c, ex, ey, 0.014, hx, hy, 0.01)
      ];
    };
    const torso = () => smooth(c, [
      [0.014, 0.885], [0.026, 0.838], [0.062, 0.778], [0.04, 0.728], [0.024, 0.668],
      [0.04, 0.602], [0.044, 0.532], [0.0, 0.486], [-0.058, 0.506], [-0.074, 0.562],
      [-0.04, 0.658], [-0.05, 0.742], [-0.044, 0.822], [-0.022, 0.885]
    ]);
    const head = () => c.ellipse(0.008, 0.93, 0.043, 0.056, 0, 0, Math.PI * 2);
    // Tip something back around the base of her neck, for looking up.
    const tipped = (angle, paint) => {
      c.save();
      c.translate(-0.004, 0.868); c.rotate(angle); c.translate(0.004, -0.868);
      paint();
      c.restore();
    };

    group(c, arm(-1));                          // far arm
    group(c, leg(legs[1]));                     // far leg
    group(c, [torso, ...leg(legs[0])]);         // body and near leg, as one form
    tipped(look * 0.36, () => group(c, [head]));
    group(c, arm(1));                           // near arm

    // Hair: long and wavy, falling down her back and moving a little as she walks.
    const b = (Math.sin(phase * 2) * 0.006 - 0.008) * amp - 0.012 * skip;
    tipped(look * 0.2, () => ink(c, () => smooth(c, [
      [0.04, 0.972], [0.0, 0.993], [-0.05, 0.966], [-0.066, 0.91],
      [-0.08 + b * 0.5, 0.862], [-0.066 + b, 0.816], [-0.084 + b * 1.5, 0.768], [-0.07 + b * 2, 0.712],
      [-0.044 + b, 0.728], [-0.04, 0.8], [-0.024, 0.87], [-0.01, 0.93], [0.025, 0.955]
    ])));
  }

  // ---- seen from behind, climbing away from us -------------------------------
  function back(c, phase, amp) {
    const leg = s => {
      const lift = Math.max(0, s * Math.sin(phase)) * 0.07 * amp;
      return [
        () => limb(c, s * 0.044, 0.53, 0.042, s * 0.04, 0.28 + lift * 0.6, 0.024),
        () => limb(c, s * 0.04, 0.28 + lift * 0.6, 0.024, s * 0.036, 0.03 + lift, 0.013)
      ];
    };
    const arm = s => {
      const swing = s * Math.sin(phase) * 0.018 * amp;
      return [
        () => limb(c, s * 0.082, 0.812, 0.019, s * 0.098, 0.655, 0.014),
        () => limb(c, s * 0.098, 0.655, 0.014, s * 0.094, 0.505 + swing, 0.01)
      ];
    };
    const sway = Math.sin(phase) * 0.006 * amp;
    const torso = () => smooth(c, [
      [-0.02, 0.88], [-0.062, 0.838], [-0.086, 0.806], [-0.07, 0.735], [-0.048 + sway, 0.66],
      [-0.07 + sway, 0.595], [-0.09 + sway, 0.54], [-0.05, 0.486], [0, 0.492], [0.05, 0.486],
      [0.09 + sway, 0.54], [0.07 + sway, 0.595], [0.048 + sway, 0.66], [0.07, 0.735],
      [0.086, 0.806], [0.062, 0.838], [0.02, 0.88]
    ]);

    group(c, [...arm(1), ...arm(-1)]);
    group(c, [...leg(1), ...leg(-1), torso]);

    // A single short line down the spine.
    c.strokeStyle = INK;
    c.lineWidth = LINE * 0.8;
    c.beginPath();
    c.moveTo(sway * 0.5, 0.74);
    c.quadraticCurveTo(sway, 0.66, sway, 0.6);
    c.stroke();

    // From behind her head is all hair, falling to her shoulder blades.
    ink(c, () => smooth(c, [
      [0, 0.99], [-0.05, 0.955], [-0.058, 0.89], [-0.07, 0.83], [-0.06, 0.775], [-0.068, 0.725],
      [-0.036, 0.7], [-0.016, 0.715], [0.01, 0.698], [0.036, 0.712],
      [0.068, 0.725], [0.06, 0.775], [0.07, 0.83], [0.058, 0.89], [0.05, 0.955]
    ]));
  }

  window.drawGirl = function drawGirl(c, x, y, h, opts = {}) {
    const alpha = opts.alpha === undefined ? 1 : opts.alpha;
    if (alpha <= 0) return;
    c.save();
    c.translate(x, y);
    c.scale(h, -h);               // now 1 unit = her height, and up is up
    c.globalAlpha *= alpha;
    c.lineCap = "round";
    c.lineJoin = "round";
    solid = opts.solid !== false;   // solid unless asked for the outline version
    if (opts.view === "back") back(c, opts.phase || 0, opts.amp || 0);
    else side(c, opts.phase || 0, opts.amp || 0, opts.skip || 0, opts.look || 0);
    c.restore();
  };
})();
