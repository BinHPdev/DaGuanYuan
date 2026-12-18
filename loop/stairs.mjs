// Fast geometry and collision checks. No renderer, display or server required.
import assert from 'node:assert/strict';
import {Group,Matrix4,MeshBasicMaterial,Vector3} from '../web/node_modules/three/build/three.module.js';
import {buildStair,upperFloor} from '../web/src/towerStairs.js';
import {towerStep,registerFurniture,clearOfFurniture} from '../web/src/indoorWalk.js';
const material=new MeshBasicMaterial();
const mats=Object.fromEntries(['wood','redRail','columnPlain','stone'].map(key=>[key,material]));
for(const [name,w,d,y,sign,angle] of [['大观楼',22,10,6.4,1,0],['含芳阁',10,7,5.6,1,Math.PI/2],['缀锦阁',10,7,5.6,-1,-Math.PI/2]]){
  const group=new Group();
  const level=group.userData.gallery={w,d,y};
  const s=level.stair=buildStair(group,mats,sign);
  level.world=new Matrix4().makeRotationY(angle).setPosition(3,1.5,-7);
  level.local=level.world.clone().invert();
  const all=new Map([[name,level]]);
  const p=new Vector3();
  group.traverse(o=>{
    if(o.geometry)assert(o.geometry.attributes.position.array.every(Number.isFinite));
  });
  // Sample both sides of every riser and the return landings, not just the centreline.
  for(const side of [-.24,0,.24]){
    const path=[[s.a+side,s.front+.4],[s.a+side,s.back-.72],[s.b+side,s.back-.72],
      [s.b+side,s.front+.8],[s.half+.25,s.front+.8]];
    let floor=1.5,current=null;
    const walk=points=>{
      let maxStep=0;
      for(let i=1;i<points.length;i++){
        const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z;
        const count=Math.ceil(Math.hypot(dx,dz)/.035);
        for(let j=1;j<=count;j++){
          p.set((x+dx*j/count)*sign,0,z+dz*j/count).applyMatrix4(level.world);
          const result=towerStep(all,current,p.x,p.z,floor);
          assert.notEqual(result,false,name+' 梯段中断');
          const h=result?.foot??1.5;
          maxStep=Math.max(maxStep,Math.abs(h-floor));
          current=result?.level??null;
          floor=h;
        }
      }
      assert(maxStep<=.1801,name+' 相邻踏步超高');
    };
    walk(path);
    assert.equal(current,level);
    assert(Math.abs(floor-1.5-y)<1e-5);
    walk(path.reverse());
    assert.equal(current,null);
    assert.equal(floor,1.5);
  }
  assert.equal(upperFloor(level,{x:0,z:0}),null);
  assert.equal(upperFloor(level,{x:0,z:d/2+1.2}),null);
  console.log(name,2*s.n,'级',Math.round(s.rise*1000),'mm');
}
const g=new Group(),chair=new Group();
g.add(chair);
chair.position.set(-7,1,4);
chair.rotation.y=Math.PI/2;
registerFurniture(chair,{position:{y:1},parent:{userData:{floorY:1}}},2,.44);
assert(!clearOfFurniture(-7,1,4.85));
assert(clearOfFurniture(-6.15,1,4));
assert(clearOfFurniture(-7,5,4));
