import * as T from 'three';

// 外木梯按两跑等高排布。楼层与地面重叠，脚下高度取决于所处的梯段。
export function buildStair(g,mat,sign) {
  const {w,d,y}=g.userData.gallery;
  const n=Math.ceil(y/.36), tread=.29, rise=y/(2*n);
  const front=d/2-1, back=front-n*tread, half=w/2;
  const a=half+4.2,b=half+2.65,mid=y/2;
  const stair=new T.Group();
  stair.scale.x=sign;
  g.add(stair);
  function timber(x,h,z,width,height,depth,m=mat.wood) {
    const o=new T.Mesh(new T.BoxGeometry(width,height,depth),m);
    o.position.set(x,h,z);stair.add(o);return o;
  }
  function rail(x,h,z,endX,endH,endZ,lower=false){
    const start=new T.Vector3(x,h,z), end=new T.Vector3(endX,endH,endZ);
    const dir=end.clone().sub(start);
    const len=dir.length(),steps=Math.ceil(len/1.22);
    for(const offset of (lower?[-.15,.3,.91]:[.3,.91])){
      const beam=timber((x+endX)/2,(h+endH)/2+offset,(z+endZ)/2,.09,offset<0?.22:.085,len,offset<0?mat.wood:mat.redRail);
      beam.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),dir.clone().normalize());
    }
    for(let i=0;i<=steps;i++){
      const p=start.clone().lerp(end,i/steps);
      timber(p.x,p.y+.45,p.z,.095,1.1,.095,mat.redRail);
    }
  }
  for(let i=0;i<n;i++){
    const z=front-(i+.5)*tread;
    timber(a,(i+.5)*rise,z,1.5,rise,tread);
    timber(b,y-(i+.5)*rise,z,1.5,rise,tread);
    for(const [x,h] of [[a,(i+1)*rise],[b,y-i*rise]])
      timber(x,h-.018,z+tread*.48,1.5,.036,.035,mat.beamPlain);
  }
  for(const side of [-.72,.72]){
    rail(a+side,0,front,a+side,mid,back,true);
    rail(b+side,y,front,b+side,mid,back,true);
  }
  const left=half+.9, right=b+.75;
  timber((left+right)/2,y-.11,front+.8,right-left,.22,1.6);
  timber((a+b)/2,mid-.11,back-.8,3.05,.22,1.6);
  for(const [x,h,z] of [[a+.72,mid,back-1.55],[b-.72,mid,back-1.55],[b+.72,y,front+1.55],[b-.72,y,front+1.55],[b-.72,y,front],[a+.72,mid,back]]){
    timber(x,h/2,z,.17,h,.17,mat.columnPlain);
    timber(x,.12,z,.32,.24,.32,mat.stone);
  }
  rail(a+.72,mid,back-1.55,b-.72,mid,back-1.55);
  for(const x of [a+.72,b-.72])rail(x,mid,back,x,mid,back-1.55);
  rail(left,y,front+1.55,right,y,front+1.55);
  rail(right,y,front,right,y,front+1.55);
  rail(left,y,front,b-.72,y,front);
  return {a,b,front,back,sign,half,n,tread,rise,mid};
}

export function upperFloor(level,pos){
  const {w,d,y,stair:s}=level;
  const edge=Math.max(Math.abs(pos.x)-w/2,Math.abs(pos.z)-d/2);
  if(edge>=-.02 && edge<=.54)return y;
  if(!s)return null;
  const {a,b,front,back,sign,half,tread,rise,mid,n}=s;
  const x=pos.x*sign,z=pos.z;
  if(z>=front+.24 && z<=front+1.31 && x>=half && x<=b+.46)return y;
  if(z<back && z>=back-1.28 && x>=b-.45 && x<=a+.45)return mid;
  if(z<back || z>front+.24)return null;
  const i=Math.max(0,Math.min(n-1,Math.floor((front-z)/tread)));
  if(Math.abs(x-a)<=.45)return (i+1)*rise;
  if(Math.abs(x-b)<=.45)return y-i*rise;
  return null;
}
