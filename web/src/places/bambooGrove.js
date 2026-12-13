// 潇湘馆，十七回的竹掩粉垣、四十回的翠竹夹路。Local metres from the court centre.
// A ribbon follows each bank or wall. Each station plants a family of culms,
// not a single point. Reject a whole family when only stragglers fit.
import * as THREE from 'three';
import * as A from '../arch.js';
import {heightAt,polyDist,waterDepthMetric,XX_PATHS} from '../terrain.js';
import {paths} from '../paths.js';
import {rockVariants,rockMaterial} from '../rocks.js';
import {rockery,tuftGeometry,flora} from './_kit.js';

const belts=[
  // width, rows, culms per stool, centreline
  [1.65,2,8,[[-13,19.1],[-8,19.6],[-4.4,19.1],[-3.06,19.65]]],
  [1.65,2,8,[[3.15,19.25],[7,19.8],[10,19],[13,19.55]]],
  [3.65,3,6,[[-12,14],[-11,10],[-11.85,3],[-10.4,-4],[-12,-11]]],
  [3.9,3,7,[[12.15,14],[12.5,8],[11,3],[11.75,-5],[12.6,-13]]],
  // Breaks at the turn to the covered walk and the short bridge.
  [1.3,2,7,[[-1.6,3.35],[-1.25,5.5],[-.92,7.9]]],
  [1.15,2,7,[[-.73,11.4],[-.47,12.5],[-1,13.75]]],
  [1.25,2,7,[[3.9,8.05],[4.12,10.1],[3.75,13.8],[4.85,15.5]]],
  [1.7,2,7,[[7.15,8.95],[6.74,11.1],[5.95,12.5]]],
  // Outer screens wrap around the side walls, with a gap for the brook.
  [4.6,2,5,[[-16.5,18],[-19,12],[-18,0],[-20,-11],[-18,-18]]],
  [4.4,2,5,[[17.3,17],[19,9],[18.3,-6],[18,-15]]],
  [3.6,2,5,[[-16,-20],[-7,-21],[4,-20],[14,-21]]],
];
const gallery=[[-1.5,15],[-6,9],[-6,3],[-4,1.2]];
export function bambooCourt(p,g,lv,spring){
  let state=41047;
  const rnd=()=> (state=state*16807%2147483647)/2147483647;
  const brook=spring.getPoints(120).map(v=>[v.x,v.z]);
  const all=[],under=[];
  const clear=(x,z)=>{
    const wall=Math.max(Math.abs(x)-p.w/2,Math.abs(z)-p.d/2);
    if(Math.abs(wall)<.85)return false;
    if(wall<0){
      if(Math.abs(x)<7.2&&z<2.5 || Math.abs(x-6)<4.9&&z< -9.8)return false;
      if(polyDist(x,z,gallery)<2.1||polyDist(x,z,brook)<.72)return false;
      if(XX_PATHS.some(line=>polyDist(x,z,line)<.94))return false;
      if(Math.hypot(x-5,z-9)<1.42 || Math.hypot(x-4.8,z-5.77)<1.44)return false;
    }else if(z>17&&Math.abs(x)<2.78)return false;
    const wx=p.x+x,wz=p.z+z;
    if(waterDepthMetric(wx,wz)>-1.5 || paths.some(line=>polyDist(wx,wz,line)<1.24))return false;
    return true;
  };
  for(const [width,rows,count,line] of belts){
    const curve=new THREE.CatmullRomCurve3(line.map(([x,z])=>new THREE.Vector3(x,0,z)));
    const n=Math.ceil(curve.getLength()/1.23);
    for(let row=0;row<rows;row++)for(let i=0;i<=n;i++){
      const t=THREE.MathUtils.clamp((i+.45*row+rnd()*.32-.25)/n,0,1);
      const a=curve.getPointAt(t),v=curve.getTangentAt(t);
      const offset=width*((row+.25+.5*rnd())/rows-.5);
      const cx=a.x+v.z*offset,cz=a.z-v.x*offset;
      const roots=[],angle=rnd()*Math.PI*2,scale=.86+rnd()*.38;
      for(let k=0;k<count*3&&roots.length<count;k++){
        const r=.55*Math.sqrt(rnd()),q=angle+k*2.4;
        const x=cx+Math.cos(q)*r,z=cz+Math.sin(q)*r;
        if(!clear(x,z))continue;
        const tooClose=([u,w])=>(u-x)**2+(w-z)**2<.21**2;
        if(all.some(tooClose)||roots.some(tooClose))continue;
        roots.push([x,z,scale*(1.17-.48*r)]);
      }
      if(roots.length<4)continue;
      all.push(...roots);
      if(Math.abs(cx)<15)for(const [x,z] of roots.slice(0,3)){
        under.push(new THREE.Matrix4().makeRotationY(rnd()*6.28)
          .scale(new THREE.Vector3().setScalar(.55+rnd()*.82))
          .setPosition(x,heightAt(x+p.x,z+p.z)-lv-.018,z));
      }
    }
  }
  flora.push({type:'bamboo',roots:all.map(([x,z,s])=>[p.x+x,p.z+z,s])});
  const grass=new THREE.InstancedMesh(tuftGeometry(),new THREE.MeshStandardMaterial({
    vertexColors:true,side:THREE.DoubleSide,roughness:.95}),under.length);
  under.forEach((m,i)=>grass.setMatrixAt(i,m));
  grass.userData.keepSeparate=true; grass.receiveShadow=true;g.add(grass);
  // Stone shoots, low companions and paired gauze lanterns at the hanging gate.
  const rocks=rockery(rockVariants(4,'taihu',25));
  for(const side of [-1,1]){
    const lamp=A.lantern('red');
    lamp.scale.setScalar(.81);lamp.position.set(side*1.52,2.65,18.67);g.add(lamp);
    const hook=new THREE.Mesh(new THREE.BoxGeometry(.055,.064,.65),A.MAT.beam);
    hook.position.set(side*1.52,3.30,18.45);g.add(hook);
    for(const [k,x,z,r,h] of [[0,2.38,18.81,.43,side<0?1.52:1.26],[1,2.85,19.3,.34,.62],[2,2.02,19.12,.27,.34]]){
      const idx=side<0?k:k+1;
      rocks.add(idx,x*side,heightAt(p.x+x*side,p.z+z)-lv-.12,z,r,h/rocks.height(idx),r*.83,rnd()*6.28);
    }
  }
  // Flat, partly buried stones along the winding channel, with openings for the crossing.
  for(let i=0;i<brook.length;i+=2){
    const [x,z]=brook[i];
    if(z<.8||Math.hypot(x-4.8,z-5.77)<1.12)continue;
    const dir=spring.getTangent(i/120);
    for(const side of [-1,1]){
      const k=Math.floor(rnd()*4),off=.35+rnd()*.14;
      rocks.add(k,x+dir.z*off*side,-.09,z-dir.x*off*side,.16+rnd()*.08,(.19+rnd()*.14)/rocks.height(k),.24+rnd()*.16,Math.atan2(dir.x,dir.z));
    }
  }
  g.add(rocks.build(rockMaterial()));
}
