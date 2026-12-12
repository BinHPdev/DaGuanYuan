// Verify actual mesh intersections, independently of the walk surface approximations.
import assert from 'node:assert/strict';
import * as THREE from '../web/node_modules/three/build/three.module.js';
import {foldedBridge,pondBridge,waistBridge} from '../web/src/places/pondBridges.js';

const wood=new THREE.MeshBasicMaterial(), stone=wood.clone(), redRail=wood.clone();
const testMaterial={wood,stone,rail:redRail,redRail,gold:stone};
const ray=new THREE.Raycaster();
const points=[[-7.4,.3],[-2.6,1.8],[2.5,-1.7],[7.4,-.2]];
const folded=foldedBridge(points,2.12,1.94,.085,wood,testMaterial);
const waist=new THREE.Group();
waistBridge(waist,wood,stone);
const decks=[
  folded,waist,
  pondBridge([[0,7],[-3,10],[-8,7],[-11,8],[-16,5]],{...testMaterial,y:.73}),
  pondBridge([[3,5],[5,12],[-2,18],[-8,26],[-9,28]],{...testMaterial,bamboo:wood,y:.69}),
  pondBridge([[0,3.5],[3,7],[-1,10],[2,13.5]],testMaterial),
  pondBridge([[-3.5,0],[-8,2],[-12,-1],[-17,1],[-20,5],[-18,10],[-20,13]],{...testMaterial,y:.67}),
];
let checked=0;
for(const deck of decks){
  deck.updateMatrixWorld(true);
  const {y,grade=0}=deck.userData.walkBridge||{y:.855};
  for(const part of deck.children){
    const pos=part.geometry.attributes.position;
    // The tapered deck plank has two rows of 12 vertices, with duplicate
    // end-grain normals. Use only those with a six-point chamfered profile.
    if(part.material!==wood||pos.count!==24||part.geometry.type!=='BufferGeometry')continue;
    const center=new THREE.Vector3();
    for(const index of [4,5,6,7])center.add(new THREE.Vector3().fromBufferAttribute(pos,index));
    center.multiplyScalar(.25);
    assert(Math.abs(center.y-y-grade*center.x)<.00001);
    ray.set(new THREE.Vector3(center.x,center.y+.1,center.z),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObject(part)[0];
    assert(hit && Math.abs(hit.distance-.1)<.00001 && hit.face.normal.y>.98);
    checked++;
  }
}
assert(checked>700);
const rails=folded.userData.walkBridge.rails;
assert.equal(rails.length,6);
for(let i=2;i<rails.length;i++)assert.deepEqual(rails[i].slice(0,2),rails[i-2].slice(2));
// A 90 cm wide eye-level corridor must remain free even at both elbows.
let samples=0;
for(let i=1;i<points.length;i++){
  const [x,z]=points[i-1], dx=points[i][0]-x,dz=points[i][1]-z;
  const len=Math.hypot(dx,dz);
  for(let j=0;j<=100;j++)for(const v of [-.45,0,.45]){
    const u=x+dx*j/100-v*dz/len, w=z+dz*j/100+v*dx/len;
    ray.set(new THREE.Vector3(u,1.94+.085*u+.035,w),new THREE.Vector3(0,1,0));
    assert(!ray.intersectObject(folded,true).length,'railing or post in walkway');
    samples++;
  }
}
console.log({boards:checked,clearanceRays:samples});
