import {Vector3} from 'three';
import { upperFloor } from './towerStairs.js';

const point=new Vector3(),obstacles=[];
function oHeight(o){return o.position.y-(o.parent.userData.floorY||0)}
export function registerFurniture(holder,slot,width,depth){
  if(slot && Math.abs(slot.position.y-slot.parent.userData.floorY)>.035)return;
  holder.updateWorldMatrix(true,false);
  obstacles.push({offset:slot?0:Math.min(1,oHeight(holder)),local:holder.matrixWorld.clone().invert(),halfW:width*.46,halfD:depth*.46});
}
export function clearOfFurniture(x,y,z){
  for(const {local,halfW,halfD,offset} of obstacles){
    point.set(x,y,z).applyMatrix4(local);
    if(Math.abs(point.y+offset)>.5)continue;
    const dx=Math.max(0,Math.abs(point.x)-halfW),dz=Math.max(0,Math.abs(point.z)-halfD);
    if(dx*dx+dz*dz<.21**2)return false;
  }
  return true;
}
export function towerStep(levels,current,x,z,foot){
  for(const level of current?[current]:levels.values()){
    const s=level.stair;
    if(!s)continue;
    const q=point.set(x,foot,z).applyMatrix4(level.local);
    if(!current && (Math.abs(q.x*s.sign-s.a)>.45 || q.z<s.front-.24 || q.z>s.front+.24))continue;
    if(current && Math.abs(q.x*s.sign-s.a)<.48 && q.z>s.front+.24 && q.y<.38)return null;
    const h=upperFloor(level,q);
    if(h===null||Math.abs(h-q.y)>.39)return false;
    return {level,foot:level.world.elements[13]+h};
  }
  return null;
}
