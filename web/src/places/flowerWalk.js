import * as THREE from 'three';
import { heightAt } from '../terrain.js';
import { route } from '../gardenRoute.js';
import { floraUniforms } from '../flora.js';
import { BAMBOO, flora } from './_kit.js';
import { MAT } from '../arch.js';

const V = THREE.Vector3;
const up = new V(0, 1, 0);
const mix = (a, b, t) => new V().lerpVectors(a, b, t);
const rise = (p, h) => p.clone().addScaledVector(up, h);

// A folded blade and a shallow five-petalled cup, both rooted at local zero.
function detailGeometry(bloom) {
  const positions = [], colors = [];
  function triangle(a, b, c, shade) {
    positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(...shade);
  }
  if (bloom) {
    const polar = (a, r, h) => [Math.cos(a)*r, h, Math.sin(a)*r];
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * .4;
      const base = polar(a,.16,.07), l = polar(a-.65,.63,.31), r = polar(a+.65,.63,.31);
      const u = polar(a-.29,.98,.4), v = polar(a+.29,.98,.4);
      triangle(base,l,r,[.94,.86,.66]);
      triangle(l,r,u,[1,1,1]);
      triangle(u,r,v,[1,.98,.94]);
      triangle([0,.45,0],polar(a-.64,.27,.12),polar(a+.64,.27,.12),[.85,.47,.035]);
    }
  } else {
    for (const s of [-1,1]) {
      const mid = [0,.48,.11], edge = [s*.28,.4,.03];
      triangle([0,0,0],mid,edge,[.69,.76,.62]);
      triangle(mid,edge,[0,1,-.23],[1,1,.96]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

function foliage(parts, bloom) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 });
  material.onBeforeCompile = shader => {
    shader.uniforms.uGrassSeason = floraUniforms.uGrassSeason;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uGrassSeason;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= 1.0 - step(' +
        (bloom ? '1.5' : '2.5') + ', uGrassSeason);');
  };
  material.customProgramCacheKey = () => 'trellis-' + bloom;
  const mesh = new THREE.InstancedMesh(detailGeometry(bloom), material, parts.length);
  parts.forEach(([matrix, color], i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color);
  });
  mesh.userData.keepSeparate = mesh.userData.noSnow = true;
  mesh.userData.shadow = !bloom;
  mesh.computeBoundingSphere();
  return mesh;
}

export function flowerWalk(roseCourt=null) {
  const group = new THREE.Group();
  const cord = new THREE.MeshStandardMaterial({ color: '#68472d', roughness: .97 });
  const leaves = [], flowers = [];
  let seed = 9327;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function pole(a, b, r, material = BAMBOO.live, end = .97*r) {
    const axis = b.clone().sub(a), length = axis.length();
    const geo = new THREE.CylinderGeometry(end,r,length, r > .06 ? 10 : 7);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i,uv.getY(i)*length/1.4 + .12);
    const mesh = new THREE.Mesh(geo,material);
    mesh.position.copy(mix(a,b,.5));
    mesh.quaternion.setFromUnitVectors(up,axis.normalize());
    group.add(mesh);
    return mesh;
  }
  function spray(p, flower, scale) {
    const q = new THREE.Quaternion().setFromUnitVectors(up,
      new V(random()-.5,random()-.64,random()-.5).normalize());
    q.multiply(new THREE.Quaternion().setFromAxisAngle(up,random()*6.28));
    const color = new THREE.Color(flower || (random()<.55 ? '#557738' : '#799448'));
    color.multiplyScalar(.74+random()*.43);
    (flower ? flowers : leaves).push([new THREE.Matrix4().compose(p,q,new V().setScalar(scale)),color]);
  }
  function vine(points, tint, climbing = false) {
    const curve = new THREE.CatmullRomCurve3(points);
    const n = Math.ceil(curve.getLength() / .105);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve,n,climbing ? .018 : .009,5,false),MAT.wood));
    for (let i = climbing ? 6 : 0; i <= n; i++) {
      const p = curve.getPointAt(i/n);
      for (let j=0;j<3;j++) spray(p,null,.105+random()*.105);
      if (random() < (climbing ? .16 : .43)) {
        spray(rise(p,-.044),tint,.035+random()*.029);
        if (random()<.48) spray(rise(p,.034),tint,.036);
      }
    }
  }

  function walk(centers, type, density) {
    const pale = type === 'tumi';
    const tint = pale ? '#fff9e8' : type === 'rose' ? '#cc5868' : '#ffe18e';
    const width = 1.68;
    const frames = centers.map((p,i) => {
      const along = (centers[i+1] || p).clone().sub(centers[i-1] || p).normalize();
      const side = new V(-along.z,0,along.x);
      const at = s => p.clone().addScaledVector(side,s);
      const soil = s => heightAt(at(s).x,at(s).z);
      const h = Math.max(soil(-width),soil(0),soil(width)) + (pale ? 2.74 : 2.84);
      return s => rise(at(s),h);
    });
    frames.forEach((frame,i) => {
      pole(frame(-2),frame(2),.059);
      for (const s of [-1,1]) {
        const top = frame(s*width);
        const foot = top.clone().setY(heightAt(top.x,top.z));
        pole(rise(foot,-.21),rise(foot,.14),.206,MAT.stone,.18).userData.furnitureRadius=.206;
        pole(rise(foot,.14),rise(foot,.207),.15,MAT.stone,.133);
        pole(rise(foot,.19),rise(top,-.044),.083);
        for (let j=1; j*.35 < top.y-foot.y-.37; j++) {
          const node = rise(foot,.19+j*.35);
          pole(node,rise(node,.019),.087,BAMBOO.live,.087);
        }
        for (let k=0;k<4;k++) {
          const knot = rise(top,-.22+.023*k);
          pole(knot,rise(knot,.021),.096,cord,.096);
        }
        pole(rise(top,-.51),frame(s*1.24),.034,BAMBOO.dry);
        // Cross the lashing over both rails, cinching them to the post.
        const wrap = [];
        for (let k=0;k<=20;k++) {
          const a = k*Math.PI/5;
          wrap.push(rise(frame(s*(width-.065+.176*Math.cos(a))),-.052+.155*Math.sin(a)+.001*k));
        }
        group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wrap),20,.012,4,false),cord));
        const turns = [];
        for(let k=0;k<=30;k++) {
          const p = mix(rise(foot,-.07),rise(top,.17),k/30);
          const r = k<4 ? .222 : .11;
          turns.push(p.add(new V(Math.cos(.56*k)*r,0,Math.sin(.56*k)*r)));
        }
        turns.push(rise(frame(s*1.36),.18),rise(frame(s*.98),.08));
        vine(turns,tint,true);
      }
      if (!i) return;
      const prev = frames[i-1];
      const roof = (t,x,y=0) => rise(mix(prev(x),frame(x),t),y);
      for (const s of [-1,1]) {
        const x = s*(width-.13);
        // Trail live flowering stems along the eaves, visible from below.
        // Keep the centre open above eye height and vary the hanging lengths.
        const shade=type==='rose' && (i+(s>0))%3===0 ? '#ffe5db' : tint;
        vine([roof(0,x,-.09),roof(.16,x-.09*s,-.2),roof(.42,x,-.12),
          roof(.73,x+.08*s,-.25),roof(1,x,-.09)],shade);
        for(const t of [.19,.54,.82]){
          const drop=.28+random()*.52;
          const tip=roof(t,s*1.46,-drop);
          vine([roof(t-.08,x,-.135),roof(t,x,-.22),tip],shade);
          for(let j=0;j<6;j++){
            const pos=tip.clone().add(new V(.077*Math.cos(j*2.4),j*.022,.075*Math.sin(j*2.4)));
            spray(pos,shade,.052+random()*.026);
          }
        }
        pole(roof(-.045,x,-.104),roof(1.045,x,-.104),.056);
        pole(roof(0,s*width,-.66),roof(.25,x,-.105),.033,BAMBOO.dry);
        pole(roof(1,s*width,-.66),roof(.75,x,-.105),.033,BAMBOO.dry);
        vine([roof(0,x,.14),roof(.27,s*1.81,.08),roof(.68,s*1.58,.15),
          roof(.86,s*1.87,.09),roof(.82,s*1.96,-.23-random()*.35)],tint);
      }
      for (const x of [-.98,-.33,.33,.98]) pole(roof(0,x,.081),roof(1,x,.081),.027,BAMBOO.dry);
      for(let j=1;j<5;j++) pole(roof(j/5,-1.88),roof(j/5,1.88),.041);
      for (let j=0;j<3;j++) {
        const t = j/3, s = (i+j)%2 ? -1 : 1;
        vine([roof(t,s*width,.11),roof(t+.18,s*1.05,.15),roof(t+.11,s*.63,.055),
          roof(t+.22,0,.17),roof(t+.3,-s*.84,.094),roof(t+.23,-s*1.49,.09)],tint);
      }
    });
    for (const s of [-1,1]) for (let i=0;i<density;i++) {
      const t = (i+.5)/density*(frames.length-1), j = Math.floor(t);
      const x = s*(i%3 === 0 ? .71 : 1.42);
      const p = mix(frames[j](x),frames[j+1](x),t-j);
      flora.push({ type, x:p.x, z:p.z, n:2, r:.23, onTop:p.y+.085-heightAt(p.x,p.z) });
    }
  }
  if(roseCourt){
    // A single broad shaded walk behind the hall. Leave both end bays open
    // to the side passages. Build in world space like the other trellises.
    const {p,level}=roseCourt;
    const centers=[];
    const transform=new THREE.Matrix4().makeRotationY(p.rot).setPosition(p.x,level,p.z);
    for(let i=0;i<=9;i++) {
      const c=new V((p.w-10)*(i/9-.5),0,-p.d/2+4.25).applyMatrix4(transform);
      centers.push(c.setY(0));
    }
    walk(centers,'rose',19);
    group.applyMatrix4(transform.invert());
  }else{
    // Leave the turn open. Follow the tangent where the path bends.
    const index = route.findIndex(([x,z]) => x === -133 && z === -14);
    const [a,b,c,d] = route.slice(index,index+4).map(([x,z]) => new V(x,0,z));
    walk([.09,.36,.63,.9].map(t=>mix(a,b,t)), 'tumi',12);
    walk([mix(b,c,.18),mix(b,c,.59),c,mix(c,d,.43),mix(c,d,.85)], 'muxiang',10);
  }
  group.add(foliage(leaves,false),foliage(flowers,true));
  return group;
}
