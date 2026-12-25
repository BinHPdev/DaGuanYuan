// 自动漫游: walk the route of tour.json at eye level, stopping before each sight. film/web/tour.py lays the route over the floor of the garden.
const V = 1.45, SLOW = .75, AHEAD = 3.4, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t), turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** T: tour.json. W: the garden. me: the walker, moved here. show(stop | null): words on the screen. done(): the round is finished. */
export function makeTour(T, W, me, eye, show, done) {
  const P = T.path, L = new Float64Array(P.length); for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  const all = L[P.length - 1], stops = T.stops.map((s) => ({ ...s, s: L[s.i], hold: 5 + s.text.length * .13 })), at = (s) => { s = clamp(s, 0, all); let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= s) a = m; else b = m; } const k = (s - L[a]) / (L[b] - L[a] || 1); return [P[a][0] + (P[b][0] - P[a][0]) * k, P[a][1] + (P[b][1] - P[a][1]) * k]; };
  let s = 0, v = 0, k = 0, held = 0, yaw = 0, pitch = 0, wy = 0, wp = 0, shown = null, idle = 9; const look = { yaw: 0, pitch: 0 };
  const toward = ([x, z]) => Math.atan2(me.x - x, me.z - z), floor = (d) => { const f = W.floor(...at(d)); return f > -5 ? f : me.y; }, say = (q) => { if (q !== shown) show(shown = q); };
  const tour = {
    on: false, paused: false, rate: 1, stops, length: all, get s() { return s; }, get next() { return k; },
    /** Take up the walk at distance d; the tiles there must be loaded. */
    set(d) { s = clamp(d, 0, all); k = stops.findIndex((q) => q.s >= s - .01); if (k < 0) k = stops.length; held = v = wy = wp = 0; [me.x, me.z] = at(s); me.y = W.floor(me.x, me.z); const q = stops[k]; yaw = q && q.s - s < 2 ? toward(q.aim) : toward(at(s + AHEAD)); pitch = .04; look.yaw = look.pitch = 0; me.yaw = yaw; me.pitch = pitch; tour.on = true; tour.paused = false; },
    stop() { tour.on = false; me.vx = me.vz = 0; say(null); },
    where: at, nearest() { let b = 0, m = 1e9; P.forEach(([x, z], i) => { const d = Math.hypot(x - me.x, z - me.z); if (d < m - .5) { m = d; b = i; } }); return [L[b], m]; },
    /** The visitor turns the head; the eyes come back to the road by themselves. */
    turn(dx, dy) { look.yaw += dx; look.pitch = clamp(look.pitch + dy, -1, 1); idle = 0; },
    step(dt) {
      const q = stops[k], last = stops[k - 1], left = q ? q.s - s : all - s, away = last ? s - last.s : 1e9, u = tour.rate; let go = V * u / (1 + 1.5 * Math.min(1, Math.abs(floor(s + 1.2) - floor(s - .6)) / 1.8));  // slower up and down hill
       idle += dt;
      if (tour.paused) go = 0; else if (left < .02) { v = 0; go = 0; held += dt * (u > 1 ? 1.5 : 1); if (q && held > q.hold) { held = 0; k++; if (k === stops.length) { tour.stop(); done(); return 0; } } }
      const [ax, az] = at(s + AHEAD), road = s + .3 < all ? toward([ax, az]) : yaw, [nx, nz] = at(s + 1), lead = W.floor(nx, nz) > -5;  // wait at the edge of what is loaded
      if (last && away < 2.5) go *= clamp((Math.cos(turn(yaw - road)) - .3) / .6, .0, 1);  // turn round first, then walk
      if (!lead && s + 1 < all) go = 0; go = Math.min(go, Math.sqrt(2 * SLOW * u * Math.max(0, left)) + .03); v += clamp(go - v, -2.4 * u * dt, .9 * u * dt); const d = Math.min(Math.max(0, v) * dt, Math.max(0, left)); s += d; [me.x, me.z] = at(s);
      const f = W.floor(me.x, me.z); if (f > -5) me.y += clamp((f - me.y) * (1 - Math.exp(-dt * 5 * Math.sqrt(u))), -1.1 * u * dt, 1.1 * u * dt); me.bob += d * 4.1;
      // the head: along the road, up and down with it, and on the sight when one is near
      let ty = road, tp = clamp(Math.atan2(floor(s + 5) - floor(s), 5) * .75, -.32, .32) + .035; const near = q ? ease(clamp(1 - (left - 1) / 9, 0, 1)) : 0;
      if (near > 0) { const h = Math.hypot(q.aim[0] - me.x, q.aim[1] - me.z); ty = road + turn(toward(q.aim) - road) * near; tp += (clamp(Math.atan2(q.aim[2] - eye, h), -.4, .4) - tp) * near; }
      const n = Math.max(1, Math.ceil(dt / .02)), h = dt / n, w = 2.1 * Math.sqrt(u); for (let i = 0; i < n; i++) { wy += (w * w * turn(ty - yaw) - 2 * w * wy) * h; wy = clamp(wy, -1.1 * u, 1.1 * u); yaw += wy * h; wp += (w * w * (tp - pitch) - 2 * w * wp) * h; pitch += wp * h; }
      if (idle > 2.5) { const c = Math.exp(-dt * 1.4); look.yaw = turn(look.yaw) * c; look.pitch *= c; } me.yaw = yaw + look.yaw; me.pitch = clamp(pitch + look.pitch, -1.3, 1.3);
      say(q && left < 5 ? q : last && away < 2 ? last : null); return d;
    },
  };
  return tour;
}
