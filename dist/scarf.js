// Local to the collar, facing +x. Each link has a fixed length; its *angle*
// follows the airflow on a damped spring. Loose ends respond later than the knot.
const N = 14;
const live = new WeakMap();
const trails = new WeakMap();
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function update(s, id, f, t, frame, reset) {
  const forward = clamp((f.vx || 0) * (f.facing || 1) / 12, -1, 1);
  const rise = clamp((f.vy || 0) / 17, -1, 1);
  const strike = f.action ? Math.sin(Math.PI * clamp(t, 0, 1)) ** 2 : 0;
  const wind = forward + .32 * strike;
  const flutter = .26 + .16 * Math.abs(wind) + .09 * Math.abs(rise);
  const phase = frame / 60 * (id === 0 ? 5 : 5.7) + id;
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < N; i++) {
      const j = k * N + i;
      const u = (i + .5) / N;
      // Two different cuts: the lower, narrower end hangs closer to the body.
      const drape = k ? .52 + .40 * u : -.12 + .86 * u;
      const ripple = Math.sin(phase - 7 * u + 1.6 * k) +
        .48 * Math.sin(phase * 1.74 - 12 * u + k) +
        .50 * Math.sin(phase * .65 - 3 * u + k);
      const target = clamp(drape + (.36 + u) * flutter * ripple
        - (.31 + .55 * u) * wind + (.40 + .47 * u) * rise, -1.19, 1.43);
      if (reset) {
        s.angle[j] = target;
        s.rate[j] = 0;
      } else {
        const spring = .44 - .30 * u - .025 * k;
        s.rate[j] = (1 - 1.16 * spring) * s.rate[j] +
          spring * spring * (target - s.angle[j]);
        s.angle[j] += s.rate[j];
      }
    }
  }
}

function ribbon(s, id, k, floor) {
  const length = ((id === 0 ? 196 : 180) - 24 * k) / N;
  const chain = [];
  let x = 0, y = 0;
  for (let i = 0; i <= N; i++) {
    // When down, lay fabric against the floor rather than fluttering through it.
    const u = i / N;
    // The prone collar is ~80 art units up. Let the ends touch down at
    // different distances, losing their vertical velocity as they settle.
    const flat = floor && (Math.asin(clamp((70 - y) / length * (k ? .60 : .34), -.9, k ? .90 : .58))
      + .15 * Math.sin(u * 18 + k));
    const a = s.angle[k * N + Math.min(i, N - 1)] * (1 - floor) + floor * flat;
    const dx = Math.cos(a), dy = Math.sin(a);
    const width = (k ? 10 : 14) * (1 - .42 * u) * (1 - floor * .40) *
      (.90 + .10 * Math.cos(12 * u + 2 * a));
    chain.push({ x, y, nx: dy * width, ny: dx * width });
    x -= length * dx;
    y += length * dy;
  }
  return chain;
}

export function sampleScarf(id, f, t, time) {
  const frame = Math.round(time * 60);
  const ghost = Number.isFinite(f.stamp);
  // Ghosts are shallow copies, and are rendered before the live figure. Reuse
  // their actual cloth shape without rewinding (or advancing) the live springs.
  const slot = (frame & 7) + (f.alt ? 8 : 0);
  let history = f.config && trails.get(f.config);
  if (ghost) {
    const saved = history?.[slot];
    if (saved?.frame === frame && saved.x === f.x && saved.facing === f.facing)
      return saved.shape;
  }
  let s = live.get(f);
  if (!s) {
    s = { angle: new Float32Array(2 * N), rate: new Float32Array(2 * N) };
    live.set(f, s);
  }
  if (s.frame === frame) return s.shape;
  // A replay seek, scene cut, or long tab suspension isn't a physical impulse.
  if (s.frame == null || frame < s.frame || frame - s.frame > 18 || s.id !== id)
    update(s, id, f, t, frame, true);
  else
    for (let tick = s.frame + 1; tick <= frame; tick++) update(s, id, f, t, tick, false);
  const fall = f.pose === 'down' ? clamp(t, 0, 1) : 0;
  const floor = fall * fall * (3 - 2 * fall);
  s.id = id;
  s.frame = frame;
  s.shape = [ribbon(s, id, 0, floor), ribbon(s, id, 1, floor)];
  if (!ghost && f.config) {
    if (!history) trails.set(f.config, history = new Array(16));
    history[slot] = { frame, x: f.x, facing: f.facing, shape: s.shape };
  }
  return s.shape;
}

// All ink, creases and edge stitching share the animated spine's normal field.
function paint(g, p, chain, lower) {
  const point = (i, side) => {
    const a = chain[i];
    g.lineTo(a.x + a.nx * side, a.y + a.ny * side);
  };
  const fill = color => { g.closePath(); g.fillStyle = color; g.fill(); };
  g.beginPath();
  for (let i = 0; i <= N; i++) point(i, -1);
  point(N - 1, -.18);
  point(N, .36);
  point(N - 1, .50);
  for (let i = N; i >= 0; i--) point(i, 1);
  fill(lower ? p.c : p.b);
  g.strokeStyle = p.fold;
  g.lineWidth = 2.5;
  g.stroke();

  g.beginPath();
  for (let i = 0; i < N; i++) point(i, -.90);
  for (let i = N - 1; i >= 0; i--) point(i, .15 + .31 * Math.sin(i * .83 + lower));
  fill(p.a);
  g.beginPath();
  for (let i = 1; i < N; i++) point(i, -.80);
  for (let i = N - 1; i >= 1; i--) point(i, -.60 + .16 * Math.sin(i * .96));
  fill(p.glow);
  g.beginPath();
  for (const i of [3, 8, 12]) {
    const a = chain[i - 2];
    g.moveTo(a.x - .76 * a.nx, a.y - .76 * a.ny);
    point(i, -.86); point(i + 1, -.85); point(i, -.65); g.closePath();
  }
  fill(p.pale);
}

export function drawScarf(g, p, id, f, t, time) {
  const [upper, lower] = sampleScarf(id, f, t, time);
  g.save();
  g.lineJoin = 'round';
  paint(g, p, lower, 1);
  paint(g, p, upper, 0);
  g.restore();
}
