import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { texSet, wettable } from '../pbr.js';

// One crowned surface across all three routes. The shoulders disappear into
// the terrain, including the seam where the approach changes from stone.
export function troddenYard(ground) {
  const geo = new THREE.PlaneGeometry(19, 10, 152, 80).rotateX(-Math.PI / 2);
  const { position: pos, uv } = geo.attributes;
  const colors = [], heights = [], index = [];
  const worn = new THREE.Color('#fff4dd'), verge = new THREE.Color('#a39a72');
  const { sin, cos, abs, max, min } = Math;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), t = min(1, abs(x)/8.5);
    const smooth = t*t*(3-2*t);
    const sideLine = 1.25 - smooth*(x < 0 ? 3.25 : 1.25);
    const main = max(abs(x - 0.18*sin(0.74*z)) - 1.32, z-3.68, -4.88-z);
    const wing = max(abs(z-sideLine) - (1.16-0.34*sin(t*Math.PI)), abs(x)-8.95);
    const yard = Math.hypot(x*0.58, (z-0.72)*0.72)-1.54;
    const ripple = sin(4*x+z)*cos(3*z-x) + 0.55*sin(13*x-6*z);
    const edge = min(main, wing, yard) + ripple*0.084;
    const wear = THREE.MathUtils.smoothstep(-edge, -0.13, 0.48);
    const rise = min(0.073 + 0.004*ripple, 0.026-edge*0.22);
    heights.push(rise);
    pos.setY(i, ground(x,z) + max(-0.075,rise));
    uv.setXY(i, (x+0.33*z)/3, (z-0.33*x)/3);
    colors.push(...verge.clone().lerp(worn,wear).multiplyScalar(1.15 + 0.09*ripple).toArray());
  }
  const ids = geo.index.array;
  for (let i=0; i<ids.length; i+=3) {
    const a=ids[i], b=ids[i+1], c=ids[i+2];
    if (max(heights[a], heights[b], heights[c]) >= 0) index.push(a,b,c);
  }
  geo.setIndex(index);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const soil = texSet('forest_ground_06');
  const mesh = new THREE.Mesh(geo, wettable(new THREE.MeshStandardMaterial({
    map:soil.map, normalMap:soil.normal, normalScale:new THREE.Vector2(0.32,0.32),
    vertexColors:true, roughness:1,
  })));
  mesh.receiveShadow = true;
  return mesh;
}

const straw = new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:1});
export function hutDetails(h, w, M, bamboo) {
  const put=(geo,mat,x,y,z)=>{
    const m=new THREE.Mesh(geo,mat);
    m.position.set(x,y,z); h.add(m); return m;
  };
  const stepW = Math.min(w/3, 2.65);
  const step=put(new RoundedBoxGeometry(stepW,0.19,0.46,2,0.023),M.stone,0,0.075,3.575);
  step.userData.walkSlab={w:stepW,d:0.46,h:0.19};
  const span=w+2.6, a=span/2;
  const verts=[], tint=[];
  const shade=new THREE.Color('#b49b6c');
  const roofY=z=>3+2.8*Math.pow(1-z/4.05,1.15);
  const n=Math.ceil(span/0.48);
  for (const side of [-1,1]) {
    // Split bamboo battens pin the straw courses. Keep exposed rafter tails
    // under the soffit and extend them back onto the wall plate.
    for (const z of [0.59,1.76,2.91,3.73]) {
      put(new THREE.CylinderGeometry(0.037,0.043,span-0.09,8),bamboo,0,roofY(z)+0.065,side*z).rotation.z=Math.PI/2;
    }
    for(let i=0;i<=n;i++){
      const x=(span-0.38)*(i/n-0.5);
      put(new THREE.CylinderGeometry(0.052,0.067,1.62,8),M.beamPlain,x,3.245,side*3.26)
        .rotation.x=side*(Math.PI/2+0.55);
    }
    // Uneven cut ends, grouped with the larger bundles in arch.js.
    const count=Math.ceil(span/0.13);
    for(let i=0;i<count;i++){
      const y=2.945+0.025*Math.cos(i*13);
      for(let j=0;j<6;j++){
        const k=i*6+j, x=(k+0.5)*span/(count*6)-a;
        const z=4.1+0.04*Math.sin(i*38.7)+0.014*Math.sin(k*9);
        const tip=y-0.24-0.053*Math.cos(k*13.9);
        verts.push(x-0.016,y,side*(z-0.076), x+0.016,y,side*(z-0.076), x+0.018*Math.sin(k),tip,side*(z+0.095));
        const c=shade.clone().multiplyScalar(0.91+0.27*Math.sin(k*53)).toArray();
        tint.push(...c,...c,...c);
      }
    }
  }
  const cut = new THREE.BufferGeometry();
  cut.setAttribute('position', new THREE.Float32BufferAttribute(verts,3));
  cut.setAttribute('color', new THREE.Float32BufferAttribute(tint,3));
  cut.computeVertexNormals();
  put(cut,straw,0,0,0);
  if(w===11) for(const x of [-0.88,0.88]){
    put(new THREE.BoxGeometry(0.067,0.62,0.065),M.beamPlain,x,2.72,3.24);
    put(new THREE.BoxGeometry(0.09,0.085,0.65),M.beamPlain,x,2.94,3.01);
  }
}
