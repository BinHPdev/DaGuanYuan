import { stops, arrivals } from './gardenRoute.js';
import layout from './layout.json';

// Distances in metres. Stay on each surveyed segment, turning the head ahead
// of the feet. Curving the path itself would cut across rails and gates.
export function makeGuide(points, floor, eye, camera, walk, controls) {
  const ends = [0];
  for (let i = 1; i < points.length; i++) {
    ends.push(ends[i-1] + (arrivals.has(i) ? 0 : Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1])));
  }
  const cuts = Array.from(arrivals, i => ends[i]);
  const crosses = (a,b) => cuts.some(d => a < d && b >= d);
  const length = ends.at(-1);
  const stations = stops.map(({id,index,focus,aim,fraction = 1}) => {
    const place = focus || layout.places.find(p => p.id === id);
    const at = ends[index] - (1 - fraction) * (ends[index] - ends[index-1]);
    return { id, index, place, aim, secondary:!!focus, name: place.name.split('·')[0], at };
  });
  function sample(d) {
    d = Math.min(length,Math.max(0,d));
    let i = 1;
    while (i < ends.length - 1 && ends[i] <= d) i++;
    const k = (d - ends[i-1]) / (ends[i] - ends[i-1]);
    return points[i].map((v,j) => v*k + points[i-1][j]*(1-k));
  }
  // A view can now precede the end of its spur. Still stop the feet and
  // let the camera turn around at the actual dead end, even at 4x speed.
  const reversals = ends.filter((d,i) => i && i+1 < ends.length &&
    !arrivals.has(i) && !arrivals.has(i+1) &&
    points[i-1].every((v,j)=>v === points[i+1][j]));
  const get = s => controls.querySelector(s);
  const play = get('.play'), speed = get('.speed'), bar = get('input'), title = get('strong'), select = get('select');
  let distance = 0, playing = false, rate = 1, hold = 0, station = 0, turning = false;
  bar.max = length;
  stations.forEach((s,i) => select.add(new Option((i+1)+' · '+s.name,i)));
  select.add(new Option('回到正门',stations.length));
  // A spur has an inbound and an outbound track at the same coordinates.
  // Keep the visitor on the branch they left when they take over briefly.
  function rejoin() {
    const {x,z} = camera.position;
    let best = Infinity, at = 0;
    for (let i=1;i<points.length;i++) {
      if (arrivals.has(i)) continue;
      const [a,b] = points[i-1], dx = points[i][0]-a, dz = points[i][1]-b;
      const t = Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
      const d = ends[i-1]+t*(ends[i]-ends[i-1]);
      const score = Math.hypot(x-a-t*dx,z-b-t*dz) + Math.min(1, Math.abs(d-distance)*0.01);
      if (score<best) { best=score; at=d; }
    }
    return best<4 ? at : 0;
  }
  function pause() {
    playing = false;
    play.textContent = distance >= length ? '重游' : '继续';
  }
  function resume() {
    if (distance >= length) seek(0);
    playing = true;
    play.textContent = '暂停';
  }
  function stop() {
    pause();
    controls.hidden = true;
  }
  const angle = a => Math.atan2(Math.sin(a),Math.cos(a));
  function apply(dt) {
    const [x,z] = sample(distance);
    const y = floor(x,z);
    if (y === null) { pause(); title.textContent = '前方无路'; return; }
    const target = stations[station];
    const remaining = (target?.at ?? length) - distance;
    const lower = cuts.findLast(d=>d<=distance) ?? 0;
    const upper = cuts.find(d=>d>distance) ?? Infinity;
    const [ax,az] = sample(Math.max(lower,distance - 0.35));
    const [bx,bz] = sample(Math.min(upper-0.001,distance + 2.5));
    let yaw = Math.atan2(ax-bx,az-bz);
    const rise = (floor(bx,bz) ?? y) - y;
    let pitch = Math.max(-0.28, Math.min(0.19, Math.atan2(rise,3.5) - 0.055));
    if (target && remaining < 5 && !turning) {
      const {place:p, aim} = target;
      const k = Math.min(1,(5-remaining)/3);
      if (aim) yaw += k * angle(Math.atan2(x - aim[0], z - aim[1]) - yaw);
      else if (Math.hypot(p.x-x,p.z-z)>1.4) yaw += k*angle(Math.atan2(x-p.x,z-p.z)-yaw);
      else {
        const [prevX,prevZ] = sample(target.at-2);
        const [endX,endZ] = points[target.index];
        yaw = Math.atan2(prevX-endX,prevZ-endZ);
      }
      const elevation = aim ? aim[2] : p.type === 'scene' ? -0.18 :
        p.id === 'zhengdian' || p.id === 'paifang' || target.secondary ? 0.28 : 0.1;
      pitch += k * (elevation - pitch);
    }
    if (distance < 6 && target?.id !== 'zhengmen') pitch = 0.19;
    if (distance > length - 5) pitch = 0;
    if (dt) {
      const limit = dt*1.85;
      walk.yaw += Math.max(-limit,Math.min(limit,angle(yaw-walk.yaw)*(1-Math.exp(-dt*5))));
      walk.pitch += (pitch-walk.pitch)*(1-Math.exp(-dt*4));
    } else { walk.yaw = yaw; walk.pitch = pitch; }
    walk.eyeY = y + eye;
    camera.position.set(x, dt ? camera.position.y + (walk.eyeY-camera.position.y)*(1-Math.exp(-dt*12)) : walk.eyeY, z);
    camera.rotation.set(walk.pitch,walk.yaw,0,'YXZ');
    bar.value = distance;
    if (select.selectedIndex !== station) select.selectedIndex = station;
    title.textContent = hold > 0 && !turning ? '驻足' : '余 '+Math.round(remaining)+' 米';
    if (!hold && upper < distance+5) title.textContent = '即将转场';
    if (distance >= length) { title.textContent = '已回园门'; pause(); }
  }
  function seek(metres) {
    distance = Math.min(length,Math.max(0,metres));
    station = stations.findIndex(s => s.at >= distance);
    if (station < 0) station = stations.length;
    hold = 0; turning = false;
    apply(0);
  }
  play.onclick = () => playing ? pause() : resume();
  speed.onclick = () => { rate = rate === 1 ? 2 : rate === 2 ? 4 : 1; speed.textContent = rate+'×'; };
  bar.oninput = () => { seek(Number(bar.value)); pause(); };
  function arrive(i) {
    const at = stations[i]?.at ?? length;
    seek(at);
    if (at < length) { hold = 3/Math.sqrt(rate); title.textContent = '驻足'; }
    if (!playing) pause();
  }
  get('.next').onclick = () => {
    const next = distance >= length ? 0 : stations.findIndex(s=>s.at>distance+0.01);
    arrive(next<0 ? stations.length : next);
  };
  select.onchange = () => {
    const i = select.selectedIndex;
    arrive(i);
    select.blur();
  };
  get('.exit').onclick = stop;
  return {
    get active() { return !controls.hidden; },
    get playing() { return playing; },
    get distance() { return distance; },
    length, stations, crosses, sample, pause, stop, seek,
    start(fromWalk = false) { controls.hidden = false; seek(fromWalk ? rejoin() : 0); resume(); },
    tick(dt) {
      if (!playing) return;
      if (hold>0) {
        hold = Math.max(0,hold-dt);
        if (!hold && !turning) {
          station++;
          const [a,b] = sample(distance-1), [x,z] = sample(distance+1);
          turning = !crosses(distance-1,distance+1) && Math.hypot(a-x,b-z)<1.35;
          if (turning) hold = 2;
        }
      } else {
        turning = false;
        const next = stations[station]?.at ?? length;
        const pivot = reversals.find(d=>d>distance && d<next);
        const before = distance;
        distance = Math.min(pivot ?? next, distance + 1.55 * rate * dt);
        if (crosses(before,distance)) {
          apply(0);
          if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
            document.querySelector('canvas.gl')?.animate([{opacity:0.1},{opacity:1}],{duration:480});
          return;
        }
        if (distance === pivot) { turning = true; hold = 2; }
        else if (distance === next && next < length) hold = 3/Math.sqrt(rate);
      }
      apply(dt);
    },
  };
}
