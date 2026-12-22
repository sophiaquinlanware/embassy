// The girl: a small black silhouette in a dress.
//
// drawGirl(ctx, x, y, h, options) draws her with her feet at (x, y) and a
// height of h. Options:
//   phase  where she is in her walking step (keeps increasing as she walks)
//   amp    how much she is moving: 0 = standing still, 1 = full stride
//   view   "side" (walking to the right) or "back" (walking away from us)
//   alpha  how solid she is, 0 to 1

window.drawGirl = function drawGirl(c, x, y, h, opts = {}) {
  const phase = opts.phase || 0;
  const amp = opts.amp === undefined ? 0 : opts.amp;
  const alpha = opts.alpha === undefined ? 1 : opts.alpha;
  if (alpha <= 0) return;

  c.save();
  c.translate(x, y);
  c.scale(h, -h);                 // now 1 unit = her height, and up is up
  c.globalAlpha *= alpha;
  c.fillStyle = c.strokeStyle = "#111";
  c.lineCap = "round";
  c.lineJoin = "round";

  if (opts.view === "back") back(c, phase, amp);
  else side(c, phase, amp);

  c.restore();
};

function side(c, phase, amp) {
  const hipY = 0.4, thigh = 0.2, shin = 0.2;

  // Work out both legs first, so her lower foot always sits on the ground.
  const legs = [1, -1].map(s => {
    // Walking swing, plus a small relaxed stance when she is standing still.
    const a = s * (Math.sin(phase) * 0.5 * amp + 0.07 * (1 - amp));
    const bend = amp * 0.75 * Math.max(0, s * Math.cos(phase));
    const kx = Math.sin(a) * thigh, ky = hipY - Math.cos(a) * thigh;
    const ax = kx + Math.sin(a - bend) * shin, ay = ky - Math.cos(a - bend) * shin;
    return { kx, ky, ax, ay };
  });
  const lift = 0.018 - Math.min(legs[0].ay, legs[1].ay);
  c.translate(0, lift);

  c.lineWidth = 0.036;
  for (const l of legs) {
    c.beginPath();
    c.moveTo(0, hipY);
    c.lineTo(l.kx, l.ky);
    c.lineTo(l.ax, l.ay);
    c.lineTo(l.ax + 0.065, l.ay - 0.004);    // shoe
    c.stroke();
  }

  // Arms swing opposite to the legs.
  c.lineWidth = 0.028;
  for (const s of [1, -1]) {
    const a = -s * Math.sin(phase) * 0.55 * amp;
    const ex = Math.sin(a) * 0.15, ey = 0.75 - Math.cos(a) * 0.15;
    const hx = ex + Math.sin(a + 0.3 * amp) * 0.14, hy = ey - Math.cos(a + 0.3 * amp) * 0.14;
    c.beginPath();
    c.moveTo(0.005, 0.75);
    c.lineTo(ex, ey);
    c.lineTo(hx, hy);
    c.stroke();
  }

  // Dress: a bell that trails a little behind her as she moves.
  const sway = Math.sin(phase * 2 + 0.8) * 0.014 * amp - 0.02 * amp;
  c.beginPath();
  c.moveTo(-0.05, 0.785);
  c.quadraticCurveTo(-0.075, 0.6, -0.175 + sway, 0.345);
  c.quadraticCurveTo(0 + sway, 0.315, 0.17 + sway, 0.35);
  c.quadraticCurveTo(0.085, 0.6, 0.058, 0.785);
  c.closePath();
  c.fill();

  // Head, and hair blown back.
  c.beginPath();
  c.arc(0.015, 0.885, 0.078, 0, Math.PI * 2);
  c.fill();
  const blow = Math.sin(phase * 2) * 0.012 * amp - 0.025 * amp;
  c.beginPath();
  c.moveTo(0.03, 0.965);
  c.quadraticCurveTo(-0.09, 0.975, -0.11, 0.87);
  c.quadraticCurveTo(-0.125 + blow, 0.8, -0.15 + blow * 2, 0.755);
  c.quadraticCurveTo(-0.07, 0.775, -0.03, 0.83);
  c.closePath();
  c.fill();
}

function back(c, phase, amp) {
  // Seen from behind, climbing: each foot lifts in turn.
  c.lineWidth = 0.036;
  for (const s of [1, -1]) {
    const lift = Math.max(0, s * Math.sin(phase)) * 0.075 * amp;
    c.beginPath();
    c.moveTo(s * 0.045, 0.4);
    c.lineTo(s * 0.045, 0.02 + lift);
    c.stroke();
  }

  c.lineWidth = 0.028;
  for (const s of [1, -1]) {
    const swing = s * Math.sin(phase) * 0.02 * amp;
    c.beginPath();
    c.moveTo(s * 0.06, 0.76);
    c.lineTo(s * 0.115, 0.6);
    c.lineTo(s * 0.125, 0.47 + swing);
    c.stroke();
  }

  const sway = Math.sin(phase) * 0.012 * amp;
  c.beginPath();
  c.moveTo(-0.058, 0.785);
  c.quadraticCurveTo(-0.08, 0.6, -0.175 + sway, 0.35);
  c.quadraticCurveTo(0 + sway, 0.32, 0.175 + sway, 0.35);
  c.quadraticCurveTo(0.08, 0.6, 0.058, 0.785);
  c.closePath();
  c.fill();

  c.beginPath();
  c.arc(0, 0.885, 0.078, 0, Math.PI * 2);
  c.fill();
  c.beginPath();                                  // hair down her back
  c.moveTo(-0.082, 0.9);
  c.quadraticCurveTo(-0.1, 0.8, -0.085, 0.735);
  c.quadraticCurveTo(0, 0.705, 0.085, 0.735);
  c.quadraticCurveTo(0.1, 0.8, 0.082, 0.9);
  c.closePath();
  c.fill();
}
