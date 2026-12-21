import { route, stops, arrivals } from '../gardenRoute.js';

export function poseAt(walkMap,{path='route',frame=0,fps=24,speed=1.5}) {
  if (!(fps>0 && speed>0 && Number.isInteger(frame) && frame>=0)) throw Error('导览帧参数无效');
  const start=['route','guide','gardenRoute'].includes(path) ? 0 : stops.find(s=>s.id===path)?.index;
  if (start===undefined) throw Error('未知导览路线或站点 '+path);
  let distance=frame*speed/fps;
  for(let i=start+1;i<route.length;i++) {
    if(arrivals.has(i)) continue;
    const [x,z]=route[i-1], dx=route[i][0]-x, dz=route[i][1]-z;
    const len=Math.hypot(dx,dz);
    if(distance>=len) { distance-=len; continue; }
    const px=x+dx*distance/len, pz=z+dz*distance/len;
    const floor=walkMap.floor(px,pz);
    if (!Number.isFinite(floor)) throw Error('路线无可行走地面 '+[px,pz]);
    const y=floor+1.62;
    return { position:[px,y,pz],target:[px+dx/len,y-.035,pz+dz/len] };
  }
  throw Error('帧位置超出导览路线');
}
