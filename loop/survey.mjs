// Run against a local Vite dev server. Inspect the unbatched scene so reports
// identify individual objects such as a fence, a shutter or a column.
import {chromium} from '../web/node_modules/playwright/index.mjs';

const b=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist']});
try {
const p=await b.newPage();
p.on('pageerror',console.error);
await p.route('**/survey',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
await p.goto(new URL('/survey', process.argv[2] || 'http://localhost:5291/').href);
const info=await p.evaluate(async()=>{
const [{default:L},places,details,{buildWalkMap},{heightAt}]=await Promise.all(['layout.json','places.js','details.js','walk.js','terrain.js'].map(n=>import('/src/'+n)));
places.registerFlats();
const root=places.buildPlaces(),bridges=details.buildBridges(),walls=places.collectColliders(root);
const map=buildWalkMap(Object.fromEntries(L.places.map(p=>[p.id,p])),[root,bridges],walls);
const T = await import('/node_modules/three/build/three.module.js');
const tree = new Map();
for(const r of [root,bridges])r.traverse(o=>{
 if(!o.isMesh||o.isInstancedMesh)return;
 const geo=o.geometry;
 if(!geo.boundingBox)geo.computeBoundingBox();
 const box=geo.boundingBox.clone().applyMatrix4(o.matrixWorld);
 for(let x=Math.floor(box.min.x/4);x<=Math.floor(box.max.x/4);x++)
 for(let z=Math.floor(box.min.z/4);z<=Math.floor(box.max.z/4);z++){
  const key=x*1000+z;
  if(!tree.has(key))tree.set(key,[]);
  tree.get(key).push({o,box});
 }
});
Object.assign(window,{map,walls,tree,T});
return walls.length;
});
console.log('walls',info);
const result=await p.evaluate(async()=>{
 const {route,stops,arrivals}=await import('/src/gardenRoute.js');
 const {makeGuide}=await import('/src/guide.js');
 const controls=document.createElement('div');
 controls.innerHTML='<strong></strong><select></select><button class="play"></button><button class="speed"></button><input type="range"><button class="next"></button><button class="exit"></button>';
 const camera=new T.PerspectiveCamera(),walk={yaw:0,pitch:0};
 const guide=makeGuide(route,map.floor,1.6,camera,walk,controls);
 guide.start();
 let frames=0;
 const seen=new Set();
 while(guide.playing && frames<40000) {
   guide.tick(0.05);
   frames++;
   if(controls.querySelector('strong').textContent==='驻足')seen.add(controls.querySelector('select').selectedIndex);
 }
 if(guide.distance!==guide.length||seen.size!==stops.length||camera.position.distanceTo(new T.Vector3(0,map.floor(0,160)+1.6,160))>0.1)
   throw new Error('Walk did not return to the gate after visiting all stations');
 const issues=[],stats={frames,stations:seen.size};
 // Catch sustained grades even when no individual step exceeds the step limit.
 let steepest=0;
 for(let d=3;d<=guide.length;d+=0.25){
   if(guide.crosses(d-3,d)) continue;
   const rise=Math.abs(map.floor(...guide.sample(d))-map.floor(...guide.sample(d-3)));
   if(rise>steepest){steepest=rise;stats.steepest=[d,+rise.toFixed(3),guide.sample(d)]}
 }
 let previous=null;
 for(let d=0;d<=guide.length;d+=0.025){
   const [x,z]=guide.sample(d),y=map.floor(x,z);
   if(y===null || (previous!==null && !guide.crosses(d-0.025,d) && Math.abs(y-previous)>0.205))
     issues.push(['floor',d,x,z,previous,y]);
   previous=y;
 }
 let last,dist=0;
 const ray=new T.Raycaster(),p=new T.Vector3(),dir=new T.Vector3();
 const end=new T.Vector3();
 for(let i=1;i<route.length;i++){
  if(arrivals.has(i)){last=null;continue}
  const [x,z]=route[i-1],[u,v]=route[i],len=Math.hypot(u-x,v-z),n=Math.ceil(len/.10);
  const errors=new Map();
  for(let j=1;j<=n;j++){
   const a=x+(u-x)*j/n, b=z+(v-z)*j/n, y=map.floor(a,b);
   const mark=key=>errors.set(key,[...(errors.get(key)||[]),[+a.toFixed(2),+b.toFixed(2),y?.toFixed(2)]]);
   if(y===null) mark('water');
   else if(last!=null&&Math.abs(y-last)>.205)mark('step');
   if(y!==null&&last!=null){
    dir.set((u-x)/n,y-last,(v-z)/n);
    ray.far=dir.length()+0.003;dir.normalize();
    const items=tree.get(Math.floor(a/4)*1000+Math.floor(b/4))||[];
    for(const height of [0.66,0.86,1.6]){
     ray.set(p.set(a,y+height,b).addScaledVector(dir,-ray.far+0.002),dir);
     for(const {box,o} of items){
      if(!box.containsPoint(p)&&!box.containsPoint(ray.ray.at(ray.far,end))&&!ray.ray.intersectsBox(box))continue;
      if(ray.intersectObject(o,false).length)mark(height+'m '+o.geometry.type);
     }
    }
   }
   last=y;
   for(const [A,B,C,D] of walls){
    if(a<Math.min(A,C)-.35||a>Math.max(A,C)+.35||b<Math.min(B,D)-.35||b>Math.max(B,D)+.35)continue;
    const dx=C-A,dz=D-B,t=Math.min(1,Math.max(0,((a-A)*dx+(b-B)*dz)/(dx*dx+dz*dz||1)));
    if((a-A-t*dx)**2+(b-B-t*dz)**2<.34**2){mark('wall');break}
   }
  }
  if(errors.size)issues.push([i,route[i-1],route[i],...Array.from(errors,([e,s])=>[e,s.length,s[0],s.at(-1)])]);
  dist+=len;const stop=stops.find(q=>q.index===i);
  if(stop)stats[stop.focus?.name||stop.id]=+dist.toFixed(1);
 }
 return {issues,stats,dist};
});
console.log(JSON.stringify(result.stats),result.dist);
for (const i of result.issues) console.log(JSON.stringify(i));
if(result.issues.length)process.exitCode=1;
} finally {await b.close()}
