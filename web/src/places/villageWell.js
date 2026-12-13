// 第十七回「篱外山坡之下，有一土井，旁有桔槔辘轳之属」。
// The mouth, pivot, bucket and ballast use one datum. Ground-contact parts
// extend below the sampled terrain. The sweep rotates about its fork pin.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const up = new THREE.Vector3(0,1,0);
const V = (x,y,z) => new THREE.Vector3(x,y,z);
function put(g, geo, mat, x,y,z) {
  const o = new THREE.Mesh(geo,mat); o.position.set(x,y,z); g.add(o); return o;
}
function pole(g, a,b, r,mat, end=r, sides=9) {
  const axis = b.clone().sub(a);
  const geo = new THREE.CylinderGeometry(end,r,axis.length(),sides);
  const uv = geo.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setY(i,uv.getY(i)*axis.length()/1.5);
  const o=put(g,geo,mat,0,0,0);
  o.position.lerpVectors(a,b,0.5);
  o.quaternion.setFromUnitVectors(up,axis.normalize());
  return o;
}

// Segmental stone rings. Each voussoir has its own bevel; cap joints
// are staggered relative to the course below, including on the inner wall.
function course(g,y,h,inner,outer,n,phase,material) {
  const step=Math.PI*2/n, a=0.017, b=step-a;
  const s=new THREE.Shape();
  s.absarc(0,0,outer-0.007,a,b,false);
  s.absarc(0,0,inner+0.007,b,a,true);
  s.closePath();
  const geo=new THREE.ExtrudeGeometry(s,{depth:h-0.022,bevelSegments:1,bevelSize:0.007,
    bevelThickness:0.009,curveSegments:3}).rotateX(-Math.PI/2);
  for(let i=0;i<n;i++) put(g,geo,material,0,y+0.009,0).rotation.y=phase+i*step;
}

export function villageWell(root,ground,M,wood,tuft) {
  const wx=8.3,wz=22.25,datum=ground(wx,wz);
  const g=new THREE.Group(); g.name='daoxiang-well';
  g.position.set(wx,datum,wz); g.userData.furnitureRadius=0.87; root.add(g);
  const local=(x,z)=>ground(wx+x,wz+z)-datum;
  const water=new THREE.MeshStandardMaterial({color:'#233533',roughness:0.19,metalness:0.12});
  const cord=new THREE.MeshStandardMaterial({color:'#9b8259',roughness:1});
  const block=(x,y,z,w,h,d,m=M.stone)=>put(g,new RoundedBoxGeometry(w,h,d,1,0.014),m,x,y,z);
  const hoop=(x,y,z,r,t,m)=>put(g,new THREE.TorusGeometry(r,t,5,24),m,x,y,z);
  // A sunken apron and a dark inner lining keep the embankment out of the mouth.
  course(g,-0.22,0.32,0.78,1.25,14,0.2,M.stone);
  for(let k=0;k<4;k++) course(g,-0.08+k*0.185,0.185,0.56,0.83,12,k*Math.PI/12,M.stone);
  course(g,0.66,0.15,0.54,0.87,9,0,M.marble);
  put(g,new THREE.CylinderGeometry(0.562,0.556,0.57,36,1,true),M.dark,0,0.39,0);
  put(g,new THREE.CylinderGeometry(0.56,0.56,0.028,36),water,0,0.159,0);

  const pivot=V(2.03,2.41,0), high=V(0,3.12,0);
  const sweep=t=>high.clone().lerp(pivot,t/2.03);
  for (const side of [-1,1]) {
    const z=side*0.203;
    block(pivot.x,0.025,z,0.39,0.41,0.372).userData.furnitureRadius=0.20;
    pole(g,V(pivot.x,0.145,z),V(pivot.x,2.61,z),0.13,wood,0.098);
    const footX=pivot.x+side*0.77;
    pole(g,V(footX,local(footX,z)-0.11,z),V(pivot.x,1.26,z),0.074,wood,0.061);
    for(let k=0;k<4;k++) hoop(pivot.x,1.18+k*0.026,z,0.121,0.014,cord).rotation.x=Math.PI/2;
  }
  pole(g,V(pivot.x,2.41,-0.395),V(pivot.x,2.41,0.395),0.055,M.dark);
  pole(g,sweep(-0.12),sweep(3.81),0.055,wood,0.104,12);
  const along=sweep(1).sub(high).normalize();
  for(const x of [0,3.28,3.63]) for(let k=-2;k<=2;k++) {
    const p=sweep(x+k*0.024);
    hoop(p.x,p.y,p.z,0.059+x*0.013,0.013,cord).quaternion.setFromUnitVectors(V(0,0,1),along);
  }
  // The stone is slung beneath the short arm in two hemp loops.
  block(3.455,1.46,0,0.515,0.33,0.36);
  for(const x of [3.28,3.63]) {
    for(const side of [-1,1]) {
      const upper=V(x,1.638,side*0.19);
      pole(g,sweep(x),upper,0.017,cord);
      pole(g,upper,V(x,1.286,side*0.19),0.017,cord);
    }
    pole(g,V(x,1.286,-0.19),V(x,1.286,0.19),0.017,cord);
  }

  // Open staved pail with tapered sides, two iron hoops and a bent handle.
  const base=0.965;
  for(let k=0;k<14;k++) {
    const a=k*Math.PI/7;
    const stave=put(g,new THREE.BoxGeometry(0.082,0.34,0.018),wood,
      Math.sin(a)*0.182,base+0.17,Math.cos(a)*0.182);
    stave.rotation.y=a; stave.rotateX(0.056);
  }
  put(g,new THREE.CylinderGeometry(0.17,0.17,0.026,14),wood,0,base,0);
  for(const dy of [0.063,0.278]) hoop(0,base+dy,0,0.184+dy*0.055,0.012,M.dark).rotation.x=Math.PI/2;
  const handleY=base+0.296;
  put(g,new THREE.TorusGeometry(0.198,0.011,6,18,Math.PI),M.dark,0,handleY,0);
  pole(g,high,V(0,handleY+0.197,0),0.013,cord);
  hoop(0,handleY+0.2,0,0.026,0.01,cord).rotation.y=Math.PI/2;

  // Water trough set alongside the well, draining into the first furrow.
  const z=1.42;
  block(1.62,0.083,z,2.56,0.29,0.51).userData.screenWidth=2.56;
  for(const s of [-1,1]) {
    block(1.62,0.30,z+s*0.217,2.56,0.2,0.078);
    block(1.62+s*1.24,0.30,z,0.08,s<0 ? 0.2 : 0.08,0.36);
    block(3.17,0.305,z+s*0.132,0.73,0.09,0.035,wood).rotation.z=-0.17;
  }
  block(3.17,0.26,z,0.73,0.04,0.25,wood).rotation.z=-0.17;
  put(g,new THREE.BoxGeometry(2.40,0.08,0.36),water,1.62,0.267,z);
  const loam=new THREE.MeshStandardMaterial({color:'#68503a',roughness:1});
  const leaf=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:0.9});
  for(let j=0;j<4;j++) {
    const x=3.48+j*0.71;
    for(let k=0;k<8;k++) {
      const tz=0.89+k*0.415, h=local(x,tz);
      block(x,h-0.104,tz,0.52,0.42,0.436,loam);
      const sprout=put(g,tuft(),leaf,x,h+0.088,tz);
      sprout.rotation.y=k*1.43+j;
      sprout.scale.setScalar(0.76+0.21*Math.cos(k*1.96+j));
    }
  }
  // A small winch fits between the fork posts, below the sweep.
  pole(g,V(2.03,1.63,-0.37),V(2.03,1.63,0.39),0.043,M.dark);
  pole(g,V(2.03,1.63,-0.11),V(2.03,1.63,0.11),0.102,wood);
  for(let i=-5;i<=5;i++) hoop(2.03,1.63,0.019*i,0.108,0.011,cord);
  pole(g,V(2.03,1.63,0.39),V(2.17,1.75,0.39),0.03,M.dark);
  pole(g,V(2.17,1.75,0.39),V(2.17,1.75,0.57),0.032,wood);
  return g;
}

// 如视稻香村 p033：细枝斜交，少量立桩，横条拴结在桩上。
export function wovenFence(g, points, ground, cane, twig, h=1.06) {
  for(let i=1;i<points.length;i++) {
    const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z;
    const spans=Math.max(1,Math.round(Math.hypot(dx,dz)/1.32));
    function p(t,y) {
      const a=x+dx*t,b=z+dz*t;
      return V(a,ground(a,b)+y,b);
    }
    for(let k=0;k<=spans;k++) {
      if(!k && i>1) continue;
      const t=k/spans;
      pole(g,p(t,-0.14),p(t,h+0.085+Math.sin(13*k)*0.037),0.051,cane,0.038,7);
    }
    for(let k=0;k<spans;k++) {
      for(const y of [0.23,h-0.064]) pole(g,p(k/spans,y),p((k+1)/spans,y),0.029,cane,0.029,6);
      for(let j=0;j<3;j++) {
        const a=(k+j/3)/spans,b=(k+(j+1)/3)/spans;
        pole(g,p(a,0.17),p(b,h),0.018,twig,0.011,5);
        pole(g,p(b,0.17),p(a,h),0.017,cane,0.012,5);
      }
    }
  }
}
