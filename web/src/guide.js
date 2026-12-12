// Distances in metres. Interpolate the surveyed path by length so corners don't
// accelerate the camera or cut diagonally through stonework.
export function makeGuide(points, floor, eye, camera, walk, controls) {
  const ends = [0];
  for (let i = 1; i < points.length; i++) {
    ends.push(ends[i-1] + Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  }
  const length = ends.at(-1);
  function sample(d) {
    let i = 1;
    while (i < ends.length - 1 && ends[i] < d) i++;
    const k = (d - ends[i-1]) / (ends[i] - ends[i-1]);
    return points[i].map((v,j) => v*k + points[i-1][j]*(1-k));
  }
  const get = s => controls.querySelector(s);
  const play = get('.play'), speed = get('.speed'), bar = get('input'), title = get('strong');
  let distance = 0, playing = false, rate = 1;
  bar.max = length;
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
  function apply(dt) {
    const [x,z] = sample(distance);
    const y = floor(x,z);
    if (y === null) { pause(); title.textContent = '前方无路'; return; }
    const [ax,az] = sample(Math.max(0,distance - 0.75));
    const [bx,bz] = sample(Math.min(length,distance + 3.6));
    const yaw = Math.atan2(ax-bx,az-bz);
    const pitch = z > 154 ? 0.15 : z > 143 ? 0.025 : z > 132 ? 0.08 : z > 104 ? -0.055 : z > 80 ? 0.08 : -0.04;
    const k = dt ? 1 - Math.exp(-dt*4.8) : 1;
    walk.yaw += k * Math.atan2(Math.sin(yaw-walk.yaw),Math.cos(yaw-walk.yaw));
    walk.pitch += k*(pitch-walk.pitch);
    walk.eyeY = y + eye;
    camera.position.set(x, dt ? camera.position.y + (walk.eyeY-camera.position.y)*(1-Math.exp(-dt*10)) : walk.eyeY, z);
    camera.rotation.set(walk.pitch,walk.yaw,0,'YXZ');
    bar.value = distance;
    const name = x < -3 && z < 68 ? '西岸园路' : z > 141 ? '正门' : z > 109 ? '曲径通幽' : z > 90 ? '循溪入园' : z > 62 ? '沁芳亭' : '桥北';
    title.textContent = name + ' · ' + Math.round(distance) + ' 米';
    if (distance >= length) pause();
  }
  function seek(metres) {
    distance = Math.min(length,Math.max(0,metres));
    apply(0);
  }
  play.onclick = () => playing ? pause() : resume();
  speed.onclick = () => { rate = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1; speed.textContent = rate+'×'; };
  bar.oninput = () => { pause(); seek(Number(bar.value)); pause(); };
  get('.exit').onclick = stop;
  return {
    get active() { return !controls.hidden; },
    get playing() { return playing; },
    length, sample, pause, stop, seek,
    start() { controls.hidden = false; seek(0); resume(); },
    tick(dt) {
      if (!playing) return;
      distance = Math.min(length, distance + 1.45 * rate * dt);
      apply(dt);
    },
  };
}
