import {inspectWaterfront} from './waterfront.mjs';
import {chromium} from '../web/node_modules/playwright/index.mjs';
import {fileURLToPath} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
const out = fileURLToPath(new URL('./runs/survey-'+Date.now()+'-'+process.pid+'/',import.meta.url));
await mkdir(out,{recursive:true});
console.log(out);
const url=new URL(process.argv[2] || 'http://localhost:5293/');
url.search='?mode=walk&layer=off&quality=high';
const b=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist']});
try{
  const p=await b.newPage({viewport:{width:1024,height:640}});
  p.on('pageerror',error=>{console.error(error);process.exitCode=1;});
  await p.goto(url.href,{waitUntil:'commit'});
  await p.waitForFunction(()=>window.__dgy&&document.querySelector('#loading').hidden,null,{timeout:160000});
  await p.addStyleTag({content:'body > :not(canvas):not(#app),#app > :not(canvas){visibility:hidden!important}'});
  const sites=await p.evaluate(()=>window.__dgy.guide.stations.map(({id,name,at,secondary},i)=>({id:secondary?'palace'+i:id,name,at})));
  const metrics = await p.evaluate(()=>{
   const {guide:g,walkMap:m,collide}=window.__dgy;
   let missing=0,blocked=0,step=0,prev,coords=[];
   for(let d=0;d<g.length;d+=.1){
     const [x,z]=g.sample(d),[a,b]=collide(x,z,.33),y=m.floor(a,b);
     if(y==null)missing++;
     if(Math.hypot(a-x,b-z)>.001){blocked++;if(coords.length<3)coords.push([x,z]);}
     if(d&&!g.crosses(d-.1,d))step=Math.max(step,Math.abs(y-prev));
     prev=y
   }
   return {length:g.length,missing,blocked,step,coords};
  });
  Object.assign(metrics,await p.evaluate(inspectWaterfront));
  console.log(metrics);
  await writeFile(out+'metrics.json', JSON.stringify(metrics));
  const detailsOnly=process.argv.includes('--details');
  // The R8 baseline has no fishing creek. Allow it to supply the fixed comparison images.
  if (metrics.missing || metrics.blocked || metrics.step>.205 ||
      (!detailsOnly && (metrics.dry.length || metrics.conflicts.length))) process.exitCode=1;
  for(const [k,args] of Object.entries({
   flowers:[166,2.6,-92.6,168,1,-96], court:[-80,2.6,-25,-80,3.4,-37],
   boats:[69,17,-28,64,0,-28], peach:[148,2.6,-106,148,1.7,-109],
   creek:[-38,12,-13,-39,0,-6], window:[-38.5,2.9,-3.6,-39,1.6,-8],
   stone:[-112,2.55,-88,-112,3.3,-97],field:[-117,4.5,34,-122,1.2,15],
   island:[34,4,-58,52,3,-58],wharf:[71,2.42,-28,64,1,-28]})){
   await p.evaluate(a=>window.__dgy.setWalkPose(...a),args);
   await p.waitForTimeout(360);await p.screenshot({path:out+k+'.jpg',quality:90});
  }
  for(const [i,s] of (detailsOnly?[]:sites).entries()){
   if(process.argv[3] && !process.argv.slice(3).includes(s.id)) continue;
   console.log(i,s.id);
   for(const a of ['entry','stop','above']){
   s[a]=await p.evaluate(([i,a])=>{
   const {guide:g,walkMap:m,collide,camera,setWalkPose}=window.__dgy;
   const station=g.stations[i],d=station.at;
   if(a==='above'){
   const {x,z}=station.place;
   setWalkPose(x+14,24,z+17,x,1,z);
   }else if(a==='entry'){
   let v=Math.max(0,d-11);
   while(g.crosses(v,d)&&v<d)v=Math.min(d,v+.25);
   const [x,z]=g.sample(v),[u,w]=g.sample(Math.min(d,v+5));
   const h=m.floor(x,z);
   setWalkPose(x,h+1.6,z,u,h+1.96,w);
   }else g.seek(d);
   const {x,y,z}=camera.position,[xx,zz]=collide(x,z,.33);
   return [x,y,z,camera.rotation.y,camera.rotation.x,m.floor(x,z),Math.hypot(xx-x,zz-z)].map(n=>n===null?null:+n.toFixed(3))
   },[i,a]);
   await p.waitForTimeout(280);
   await p.screenshot({path:out+s.id+'-'+a+'.jpg',quality:89});
   }
   await writeFile(out+'data.json',JSON.stringify(sites,null,2))
  }
  if(!detailsOnly){
   await p.selectOption('#destinations','room-zhuijin',{force:true});
   await p.waitForTimeout(650);
   await p.screenshot({path:out+'room-zhuijin.jpg',quality:90});
  }
}finally{await b.close()}
