// Runs in the browser with Playwright page.evaluate, using the loaded garden.
export function inspectWaterfront() {
 const {walkMap:m,scene}=window.__dgy;
 // No walkable ledge should split the fishing inlet between window and lake.
 const channel=[[-39.17,-7.79],[-39,-9],[-38,-15],[-31,-21],[-25,-25]];
 const dry=[];
 for(let i=1;i<channel.length;i++){
   const [x,z]=channel[i-1],[u,v]=channel[i];
   for(let k=0;k<20;k++){
     const a=x+(u-x)*k/20,b=z+(v-z)*k/20;
     if(m.floor(a,b)!==null) dry.push([a,b]);
   }
 }
 // Walking collisions alone miss shore rocks through the bed and through the jetty.
 const rocks=scene.getObjectByName('bankRocks');
 const conflicts=[];
 const matrix=rocks.matrixWorld.clone(), point=rocks.position.clone();
 for(const mesh of rocks.children){
   for(let i=0;i<mesh.count;i++){
     mesh.getMatrixAt(i,matrix);
     matrix.premultiply(mesh.matrixWorld);
     point.setFromMatrixPosition(matrix);
     if(Math.hypot(point.x-52,point.z+58)>13 && Math.hypot(point.x-66,point.z+28)>16) continue;
     const pos=mesh.geometry.attributes.position;
     for(let j=0;j<pos.count;j++){
       point.fromBufferAttribute(pos,j).applyMatrix4(matrix);
       const {x,y,z}=point;
       if((y>.89 && Math.hypot(x-52,z+58)<6.2) ||
          (y>.74 && x>62 && x<76 && Math.abs(z+28)<2)){
         conflicts.push([x,y,z]);
         break;
       }
     }
   }
 }
 return {dry,conflicts};
}
