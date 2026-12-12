// 池上步桥。平面点均为桥所在院落的局部 (x,z)，桥面标高与 walk.js 同源。
import * as THREE from 'three';

const mix = (a,b,t) => a.clone().lerp(b,t);
const axisY = new THREE.Vector3(0,1,0);
const vector = (p,y) => new THREE.Vector3(p.x,y,p.y);

// All pieces use the normal scene material batching pass. The long axis of both
// the old wood scan and the bamboo culm map is V.
function builder(g, wood) {
  let phase = 0;
  function member(a,b,width,depth,material = wood, round = false) {
    const delta = b.clone().sub(a), length = delta.length();
    const geo = round
      ? new THREE.CylinderGeometry(width/2,width/2,length,8)
      : new THREE.BoxGeometry(width,length,depth);
    const uv = geo.attributes.uv;
    for (let i=0;i<uv.count;i++) uv.setY(i,uv.getY(i)*length/1.39 + phase);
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
    const width=(a.distanceTo(c)+b.distanceTo(d))/2;
    const bevel=Math.min(0.006/width,0.1);
    const profile=[[0,-thickness],[0,-0.008],[bevel,0],[1-bevel,0],[1,-0.008],[1,-thickness]];
    for(const [t,dy] of profile) {
      const p=mix(a,c,t), q=mix(b,d,t);
      v.push(p.x,y+dy,p.y,q.x,y+dy,q.y);
      uv.push(phase + t*width/0.29,phase,phase+t*width/0.29,phase+length/1.39);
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
  return {member,plank,trestle};
}

export function pondBridge(points,{w=1.8,y=0.5,wood,stone,rail,bamboo}) {
  const g=new THREE.Group(), top=y+0.1;
  g.userData.walkBridge={points,w,y:top,lamps:[]};
  const {member,plank,trestle}=builder(g,wood);
  const centers=points.map(p=>new THREE.Vector2(...p));
  const directions=centers.slice(1).map((p,i)=>p.clone().sub(centers[i]).normalize());
  const normals=directions.map(d=>new THREE.Vector2(d.y,-d.x));
  const offsets=centers.map((_,i)=>{
    const a=normals[i-1]||normals[i], b=normals[i]||a;
    return a.clone().add(b).multiplyScalar(w/2/(1+a.dot(b)));
  });
  const edge=(i,side)=>centers[i].clone().addScaledVector(offsets[i],side);
  const thickness=bamboo ? 0.052 : 0.075;
  const girder=top-thickness-0.09;
  for(let i=0;i<directions.length;i++) {
    const start=edge(i,-1), end=edge(i+1,-1), other=edge(i,1), far=edge(i+1,1);
    const len=centers[i].distanceTo(centers[i+1]);
    const pieces=Math.ceil(len/(bamboo ? 0.092 : 0.235));
    const at=(side,t)=>mix(edge(i,side),edge(i+1,side),t);
    // Both board ends are cut on the same bisector as the support below.
    // No pair of horizontal decks occupies the same space at a corner.
    for(let k=0;k<pieces;k++) {
      const t0=k/pieces+0.002/len, t1=(k+1)/pieces-0.002/len;
      plank(at(-1,t0),at(1,t0),at(-1,t1),at(1,t1),top,thickness,bamboo||wood);
    }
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
          // Split dry culm deck, round handrails bound in two places per joint.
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
    for(let k=0;k<7;k++) {
      const lo=2*k/7-1, hi=2*(k+1)/7-1;
      plank(pt(a+0.003,lo+0.003/half(a)),pt(x-0.003,lo+0.003/half(x)),
        pt(a+0.003,hi-0.003/half(a)),pt(x-0.003,hi-0.003/half(x)),top,0.085);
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
  const {member,plank}=builder(g,wood);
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
    const count=Math.ceil(centers[i].distanceTo(centers[i+1])/.215);
    const r=w/2;
    for(let k=0;k<count;k++){
      const a=(k+.008)/count,b=(k+.992)/count;
      plank(at(-r,a),at(r,a),at(-r,b),at(r,b),top,.085);
    }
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
