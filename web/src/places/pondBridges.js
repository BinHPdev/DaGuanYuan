// 池上步桥。平面点均为桥所在院落的局部 (x,z)，桥面标高与 walk.js 同源。
import * as THREE from 'three';

const mix = (a,b,t) => a.clone().lerp(b,t);
const axisY = new THREE.Vector3(0,1,0);
const vector = (p,y) => new THREE.Vector3(p.x,y,p.y);

// All pieces use the normal scene material batching pass. The long axis of both
// the old wood scan and the bamboo culm map is V.
// Batch all decks together. Store board brightness and local distances in
// the colour attribute, retained by the static architecture merge.
const decks = new WeakMap();
function deckMaterial(wood) {
  if (decks.has(wood)) return decks.get(wood);
  const mat = wood.clone(), compile = wood.onBeforeCompile;
  mat.vertexColors = true;
  mat.onBeforeCompile = (sh,renderer) => {
    compile.call(mat,sh,renderer);
    sh.vertexShader = 'varying vec3 vBoard;\n' + sh.vertexShader.replace('#include <color_vertex>', `
      vBoard = color;
      vColor = vec4(1.0);`);
    sh.fragmentShader = 'varying vec3 vBoard;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
      float joint = min(vBoard.g,1.0-vBoard.g);
      float endDist = min(vBoard.b,1.0-vBoard.b);
      float endK = 1.0-smoothstep(0.0,0.065,endDist);
      float aa = min(0.06,0.5*fwidth(joint));
      float edgeK = smoothstep(0.006-aa,0.020+aa,joint);
      diffuseColor.rgb *= vBoard.r * mix(0.17,1.0,edgeK);
      diffuseColor.rgb *= mix(vec3(1.0),vec3(0.49,0.64,0.46),endK);
      #include <color_fragment>
    `);
  };
  mat.customProgramCacheKey = () => 'board-joints';
  decks.set(wood,mat);
  return mat;
}

function builder(g, wood) {
  let phase = 0;
  function member(a,b,width,depth,material = wood, round = false) {
    const delta = b.clone().sub(a), length = delta.length();
    const geo = round
      ? new THREE.CylinderGeometry(width/2,width/2,length,8)
      : new THREE.BoxGeometry(width,length,depth);
    const uv = geo.attributes.uv;
    for (let i=0;i<uv.count;i++) uv.setY(i,uv.getY(i)*length/2.65 + phase);
    phase = (phase+0.381966) % 1;
    const part = new THREE.Mesh(geo,material);
    part.position.lerpVectors(a,b,0.5);
    // Horizontal rectangles keep a level top irrespective of the span heading.
    if (!round && Math.abs(delta.y)<1e-6) {
      const tangent=delta.normalize(), across=tangent.clone().cross(axisY);
      part.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across,tangent,axisY));
    } else part.quaternion.setFromUnitVectors(axisY,delta.normalize());
    g.add(part);
  }
  // The two long edges describe a tapered board. Chamfer the two upper
  // lengthwise edges, so that the joint casts a fine shadow even in haze.
  function plank(a,b,c,d,y,thickness,material=wood) {
    const v=[], uv=[], index=[];
    const length=(a.distanceTo(b)+c.distanceTo(d))/2;
    const width=Math.min(.24,(a.distanceTo(c)+b.distanceTo(d))/2);
    const bevel=Math.min(0.003/width,0.1);
    const profile=[[0,-thickness],[0,-0.004],[bevel,0],[1-bevel,0],[1,-0.004],[1,-thickness]];
    for(const [t,dy] of profile) {
      const p=mix(a,c,t), q=mix(b,d,t);
      v.push(p.x,y+dy,p.y,q.x,y+dy,q.y);
      uv.push(phase + t*width/0.46,phase,phase+t*width/0.46,phase+length/2.65);
    }
    // +X along the grain, +Z across. The upper surface faces +Y.
    for(let i=0;i<12;i+=2) {
      const j=(i+2)%12;
      index.push(i,j,i+1,j,j+1,i+1);
    }
    // Keep end grain normals separate: otherwise a long board appears
    // rounded over its whole length when the sun is low.
    v.push(...v.slice()); uv.push(...uv.slice());
    for(let i=14;i<=20;i+=2) index.push(12,i+2,i,13,i+1,i+3);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    if (material === wood) {
      const data = [], light = 0.93+0.14*phase;
      for (let i=0; i<v.length/3; i++) data.push(light,profile[(i>>1)%6][0],i%2);
      geo.setAttribute('color',new THREE.Float32BufferAttribute(data,3));
      material = deckMaterial(wood);
    }
    geo.setIndex(index); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo,material));
    phase=(phase+0.618034)%1;
  }
  function trestle(a,b,beamTop) {
    // One cap carries all stringers. Pairs of battered piles and knee braces
    // sit directly under the cap, including at the mitred corners.
    member(vector(a,beamTop-0.085),vector(b,beamTop-0.085),0.2,0.17);
    for(const side of [0,1]) {
      const p=mix(a,b,side ? 0.87:0.13);
      member(vector(mix(a,b,side ? 0.91:0.09),-1.96),vector(p,beamTop-0.15),0.18,0.18,wood,true);
      member(vector(p,beamTop-0.57),vector(mix(a,b,side ? 0.61:0.39),beamTop-0.145),0.092,0.092);
    }
  }
  // Cut parallel boards across the run, trimming the ends on the mitres.
  // Interpolating both rails independently would make the seams fan out.
  function run(a,b,c,d,top,thickness) {
    const axis=c.clone().sub(a).normalize();
    const start=b.clone().sub(a).dot(axis);
    const end=c.distanceTo(a), other=d.clone().sub(a).dot(axis);
    const lo=Math.min(0,start), span=Math.max(end,other)-lo;
    const n=Math.max(1,Math.round(span/.215));
    function section(x) {
      const side=(u,v,p,q)=> x<u ? mix(a,b,x/start)
        : x>v ? mix(c,d,(x-end)/(other-end)) : mix(p,q,(x-u)/(v-u));
      return [side(0,end,a,c),side(start,other,b,d)];
    }
    for(let i=0;i<n;i++){
      const x=lo+i*span/n;
      plank(...section(x+.0032),...section(x+span/n-.0032),top,thickness);
    }
  }
  return {member,plank,trestle,run};
}

export function pondBridge(points,{w=1.8,y=0.5,wood,stone,rail,bamboo}) {
  const g=new THREE.Group(), top=y+0.1;
  g.userData.walkBridge={points,w,y:top,lamps:[]};
  const {member,run,trestle}=builder(g,wood);
  const centers=points.map(p=>new THREE.Vector2(...p));
  const directions=centers.slice(1).map((p,i)=>p.clone().sub(centers[i]).normalize());
  const normals=directions.map(d=>new THREE.Vector2(d.y,-d.x));
  const offsets=centers.map((_,i)=>{
    const a=normals[i-1]||normals[i], b=normals[i]||a;
    return a.clone().add(b).multiplyScalar(w/2/(1+a.dot(b)));
  });
  const edge=(i,side)=>centers[i].clone().addScaledVector(offsets[i],side);
  const thickness=0.075;
  const girder=top-thickness-0.09;
  for(let i=0;i<directions.length;i++) {
    const start=edge(i,-1), end=edge(i+1,-1), other=edge(i,1), far=edge(i+1,1);
    const len=centers[i].distanceTo(centers[i+1]);
    run(start,other,end,far,top,thickness);
    for(const side of (bamboo ? [-0.93,-0.48,0,0.48,0.93] : [-0.93,0,0.93]))
      member(vector(edge(i,side),girder),vector(edge(i+1,side),girder),0.125,0.18);
    const spans=Math.ceil(len/2.85);
    for(let k=0;k<spans;k++)
      trestle(mix(start,end,k/spans),mix(other,far,k/spans),girder-0.09);
    for(const side of [-1,1]) {
      const from=edge(i,side), to=edge(i+1,side);
      const bays=Math.ceil(from.distanceTo(to)/1.42);
      const material=bamboo||rail;
      for (const h of [0.23,0.79])
        member(vector(from,top+h),vector(to,top+h),0.078,0.078,material,!!bamboo);
      for(let k=0;k<=bays;k++) {
        if (i && !k) continue;
        const p=mix(from,to,k/bays);
        if(k%2===0)g.userData.walkBridge.lamps.push([p.x,top+1.19,p.y]);
        member(vector(p,top-0.205),vector(p,top+0.9),0.105,0.105,material,!!bamboo);
        if (bamboo) {
          // Keep the bound bamboo handrail above the timber deck.
          for (const h of [0.23,0.79]) for(const dh of [-0.053,0.053])
            member(vector(p,top+h+dh-0.012),vector(p,top+h+dh+0.012),0.126,0.126,wood,true);
        } else {
          member(vector(p,top+0.875),vector(p,top+0.92),0.14,0.14,rail);
          if(k) {
            const baluster=mix(from,to,(k-0.5)/bays);
            member(vector(baluster,top+0.26),vector(baluster,top+0.76),0.045,0.045,rail);
          }
        }
      }
    }
  }
  const last=centers.length-1;
  trestle(edge(last,-1),edge(last,1),girder-0.09);
  // walkBridge includes 55 cm of overlap at either end. Support that footprint
  // with an abutment, not an extra set of boards under the opposite deck.
  for(const i of [0,last]) {
    const dir=i ? directions.at(-1) : directions[0].clone().negate();
    const p=centers[i].clone().addScaledVector(dir,0.275);
    const slab=new THREE.Mesh(new THREE.BoxGeometry(w+0.14,0.23,0.55),stone);
    slab.rotation.y=Math.atan2(dir.x,dir.y); slab.position.copy(vector(p,top-0.115));g.add(slab);
    const pier=new THREE.Mesh(new THREE.BoxGeometry(w,top+1.68,0.49),stone);
    pier.rotation.y=slab.rotation.y; pier.position.copy(vector(p,top-0.23-(top+1.68)/2));g.add(pier);
  }
  return g;
}

// 蜂腰板桥，第四十九回。以 walk.js 的通行边线加两侧各 8 cm 留边。
// 纵铺板在排架上断开，中段收分，避免用等宽板拼出缝隙和交叠。
export function waistBridge(g,wood,stone) {
  const {member,plank,trestle}=builder(g,wood), top=0.855;
  const half=x=>0.4+Math.abs(x)*0.12;
  const pt=(x,t)=>new THREE.Vector2(x,half(x)*t);
  for(let i=0;i<=8;i++) {
    const x=i*2-8;
    trestle(pt(x,-1.14),pt(x,1.14),top-0.085);
    if(!i) continue;
    const a=x-2;
    // Crosswise boards retain a constant pitch through the narrow waist.
    for(let k=0;k<10;k++) {
      const l=a+k*.2+.0032, r=a+(k+1)*.2-.0032;
      plank(pt(l,1),pt(l,-1),pt(r,1),pt(r,-1),top,.085);
    }
    member(vector(pt(a,-1),top+0.69),vector(pt(x,-1),top+0.69),0.076,0.076,wood,true);
  }
  for(let x=-8;x<8;x+=2)
    member(vector(pt(x,-1),top-0.22),vector(pt(x,-1),top+0.75),0.094,0.094);
  // 第二十六回「蜂腰橋門前」，门架的尺度与样式为推拟。
  for(const sign of [-1,1]) {
    const p=pt(8,sign);
    member(vector(p,top-0.23),vector(p,top+2.55),0.155,0.155);
    member(vector(p,top+2.01),vector(pt(8,sign*0.73),top+2.42),0.1,0.1);
  }
  member(vector(pt(8,-1.24),top+2.45),vector(pt(8,1.24),top+2.45),0.235,0.19);
  for(const side of [-1,1]) for(let k=0;k<3;k++) {
    const h=top-0.16*(k+1);
    const block=new THREE.Mesh(new THREE.BoxGeometry(0.39, h+1.6,2.88-0.15*k),stone);
    block.position.set(side*(8.195+0.39*k),(h-1.6)/2,0);
    block.userData.walkSlab={w:0.39,d:2.88-0.15*k,h:h+1.6};
    g.add(block);
  }
}

// 折带朱栏板桥. Miter the three runs with a common set of cross sections.
// The skew at the two ends meets a straight, level stone sill.
export function foldedBridge(points,w,top,grade,wood,{redRail:red,stone,gold}) {
  const g=new THREE.Group();
  const {member,run}=builder(g,wood);
  const centers=points.map(p=>new THREE.Vector2(...p));
  const normals=centers.slice(1).map((p,i)=>{
    const d=p.clone().sub(centers[i]).normalize();
    return new THREE.Vector2(d.y,-d.x);
  });
  const cuts=centers.map((p,i)=>{
    const a=normals[i-1],b=normals[i];
    return a&&b?a.clone().add(b).divideScalar(1+a.dot(b)):new THREE.Vector2(0,-1);
  });
  const edge=(i,v)=>centers[i].clone().addScaledVector(cuts[i],v);
  const rails=[];
  g.userData.walkBridge={points,w,y:top,grade,rails};
  const upright=(p,h,H,d,mat=red,round=false)=>member(vector(p,top+h),vector(p,top+H),d,d,mat,round);
  for(let i=0;i<normals.length;i++){
    const at=(v,t)=>mix(edge(i,v),edge(i+1,v),t);
    const r=w/2;
    run(edge(i,-r),edge(i,r),edge(i+1,-r),edge(i+1,r),top,.085);
    for(const v of [-r+.14,0,r-.14])
      member(vector(edge(i,v),top-.235),vector(edge(i+1,v),top-.235),.2,.30);
    for(const side of [-1,1]){
      const v=(r-.09)*side, a=edge(i,v),b=edge(i+1,v);
      rails.push([a.x,a.y,b.x,b.y]);
      const bays=Math.ceil(a.distanceTo(b)/1.52);
      function bar(h,width,depth,mat=red,t0=0,t1=1){
        member(vector(at(v,t0),top+h),vector(at(v,t1),top+h),width,depth,mat);
      }
      bar(-.132,.14,.14);
      bar(.107,.108,.115); bar(.38,.075,.084); bar(.886,.104,.09);
      bar(.937,.085,.023,wood);
      for(let k=0;k<=bays;k++){
        const p=at(v,k/bays);
        if(k||!i){
          upright(p,-.205,1.025,.134);
          upright(p,.016,.19,.17);
          upright(p,.978,1.024,.182);
          upright(p,1.024,1.04,.153,gold);
          upright(p,1.04,1.07,.135);
          const cap=new THREE.Mesh(new THREE.LatheGeometry([[.061,0],[.067,.017],[.042,.046],[.022,.058],[0,.097]].map(q=>new THREE.Vector2(...q)),10),red);
          cap.position.copy(vector(p,top+1.07)); g.add(cap);
        }
        if(!k)continue;
        // Paired uprights frame the central opening; the short foot panel
        // carries a smaller repeated rectangle below the middle rail.
        const u=t=>(k-1+t)/bays;
        for(const t of [.21,.34,.66,.79]) upright(at(v,u(t)),.39,.87,.042);
        for(const t of [.34,.66]) upright(at(v,u(t)),.135,.36,.04);
        bar(.239,.036,.036,red,u(.34),u(.66));
        for(const t of [.21,.66])bar(.618,.035,.035,red,u(t),u(t+.13));
      }
    }
  }
  // Two coursed piers under the bends. Leave the three channels open.
  for(const i of [1,2]){
    function course(u,v,h,d,b){
      member(vector(edge(i,u),top-h),vector(edge(i,v),top-h),b,d,stone);
    }
    course(-1.21,1.21,.49,.214,.87);
    course(-1.14,1.14,.645,.1,.74);
    for(let k=0;k<10;k++){
      const j=k%2?.27:-.27;
      course(-1.03,j-.006,.85+k*.314,.306,.62);
      course(j+.006,1.03,.85+k*.314,.306,.62);
    }
  }
  for(const mesh of g.children){
    mesh.updateMatrix();
    mesh.geometry.applyMatrix4(mesh.matrix);
    mesh.position.setScalar(0);mesh.quaternion.identity();
    const pos=mesh.geometry.attributes.position;
    for(let k=0;k<pos.count;k++)pos.setY(k,pos.getY(k)+grade*pos.getX(k));
    mesh.geometry.computeVertexNormals();
    mesh.userData.shadow=true;
  }
  return g;
}
