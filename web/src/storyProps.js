// Small moveable furnishings for the separate chapter tableaux.
// Child positions are in metres relative to a seated visitor, not in avatar scale.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function stageChapters(group,actors){
  const lacquer=new T.MeshStandardMaterial({color:'#6a281d',roughness:.46});
  const rail=new T.MeshStandardMaterial({color:'#40221a',roughness:.58});
  const gilt=new T.MeshStandardMaterial({color:'#bb9052',metalness:.35,roughness:.38});
  const silk=new T.MeshStandardMaterial({color:'#867655',roughness:.95});
  const porcelain=new T.MeshStandardMaterial({color:'#c6dcd6',roughness:.27});
  const leaf=new T.MeshStandardMaterial({color:'#333e28'});
  const paper=new T.MeshStandardMaterial({color:'#ead7ad'});
  const shade=new T.MeshStandardMaterial({color:'#f1ce96',emissive:'#ffb55c',emissiveIntensity:0});
  const props=[];
  function part(parent,geo,mat,x,y,z){
    const o=new T.Mesh(geo,mat);o.position.set(x,y,z);parent.add(o);return o;
  }
  function board(g,m,w,h,d,x,y,z){return part(g,new T.BoxGeometry(w,h,d),m,x,y,z)}
  function drum(g,m,r,h,x,y,z,b=r,n=24){return part(g,new T.CylinderGeometry(r,b,h,n),m,x,y,z)}
  function prop(id,visible,dx,dz,build){
    const actor=actors.find(a=>a.id===id);
    if(!actor)return;
    const root=new T.Group(), parts=new T.Group();
    root.name='chapter-'+id;
    build(parts);
    const batches=new Map();
    for(const o of parts.children){
      o.updateMatrix();
      const geos=batches.get(o.material)||[];
      geos.push(o.geometry.applyMatrix4(o.matrix));
      batches.set(o.material,geos);
    }
    for(const [mat,geos] of batches){
      const o=new T.Mesh(mergeGeometries(geos),mat);
      o.castShadow=o.receiveShadow=true;
      o.userData.noSnow=true;
      root.add(o);
    }
    group.add(root);
    props.push({root,actor,visible,dx,dz});
    return root;
  }
  // 绣墩与活动小杌。
  for(const id of ['liulaolao','jiamu','xiangyun','tanchun','daiyu_read']){
    prop(id,()=>true,0,0,g=>{
      drum(g,rail,.177,.04,0,.02,0,.194);
      drum(g,lacquer,.19,.16,0,.12,0,.16);
      drum(g,lacquer,.164,.18,0,.29,0,.19);
      drum(g,gilt,.194,.012,0,.2,0);
      drum(g,rail,.21,.038,0,.399,0);
      drum(g,silk,.187,.04,0,.438,0,.206);
      for(let k=0;k<12;k++){
        const a=k*Math.PI/6;
        part(g,new T.SphereGeometry(.009,6,4),gilt,.188*Math.cos(a),.17,.188*Math.sin(a));
      }
    });
  }
  function smallTable(g){
    board(g,lacquer,.76,.048,.84,0,.686,0);
    board(g,gilt,.752,.009,.835,0,.654,0);
    for(const s of [-1,1]){
      board(g,rail,.65,.083,.038,0,.61,s*.34);
      board(g,rail,.035,.046,.68,s*.3,.18,0);
      for(const t of [-1,1])board(g,rail,.057,.658,.057,s*.3,.329,t*.34);
    }
  }
  function bowl(g,x,z){
    drum(g,porcelain,.094,.013,x,.717,z,.08);
    drum(g,porcelain,.063,.057,x,.751,z,.036);
    drum(g,gilt,.064,.003,x,.779,z);
    drum(g,porcelain,.054,.012,x,.786,z,.061);
    drum(g,porcelain,.012,.016,x,.8,z);
  }
  prop('liulaolao',l=>l==='feast',-.59,-.34,g=>{
    smallTable(g);
    bowl(g,.1,.26);
    drum(g,porcelain,.148,.04,-.04,.73,-.108,.095);
    for(let i=0;i<7;i++){
      const a=i*Math.PI/3;
      part(g,new T.SphereGeometry(.04,10,6),i%2?gilt:leaf,.078*Math.cos(a)-.04,i===6?.792:.765,.078*Math.sin(a)-.108);
    }
    for(const z of [.095,.114])board(g,rail,.335,.009,.009,.11,.716,z);
  });
  prop('jiamu',l=>l==='tea',-.5,.53,g=>{
    smallTable(g);
    drum(g,lacquer,.237,.026,0,.724,0,.207,8);
    for(const x of [-.12,.12]){
      const cup=new T.Group();bowl(cup,x,0);
      for(const o of [...cup.children]){o.position.y+=.028;g.add(o)}
    }
  });
  prop('tanchun',l=>l==='society',-.58,.58,g=>{
    smallTable(g);
    for(let i=0;i<4;i++)board(g,paper,.37,.004,.26,.05,.713+i*.004,.16).rotation.y=i*.055;
    board(g,rail,.15,.032,.106,-.12,.726,-.146);
    for(let i=0;i<2;i++)board(g,gilt,.24,.009,.009,-.05,.748,-.16+i*.02).rotation.y=.2;
    drum(g,rail,.05,.14,.216,.78,-.19);
    for(let i=0;i<5;i++)drum(g,gilt,.004,.25,.21+.012*(i-2),.872,-.19).rotation.z=(2-i)*.092;
  });
  const lamp=prop('xiangyun',l=>l==='moon',-.83,.32,g=>{
    drum(g,rail,.175,.047,0,.024,0,.2,8);
    drum(g,lacquer,.039,.64,0,.367,0,.074);
    drum(g,rail,.162,.048,0,.702,0,.119,8);
    drum(g,shade,.134,.295,0,.874,0,.134,8);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      drum(g,rail,.008,.308,.134*Math.cos(a),.875,.134*Math.sin(a),.008,6);
    }
    drum(g,rail,.087,.075,0,1.055,0,.166,8);
    drum(g,gilt,.024,.034,0,1.11,0);
  });
  const lampPos=new T.Vector3();
  return {
    change(layer){
      for(const {root,actor,visible,dx,dz} of props){
        root.visible=actor.root.visible && visible(layer);
        root.position.copy(actor.root.position);
        root.position.x+=dx;root.position.z+=dz;
      }
    },
    light(pool){
      const light=pool.at(-1);
      if(!lamp?.visible || !light.visible){shade.emissiveIntensity=0;return}
      lamp.getWorldPosition(lampPos);
      light.position.copy(lampPos);light.position.y+=1.04;
      light.intensity=2.65;
      shade.emissiveIntensity=1.5;
    },
    reset(){shade.emissiveIntensity=0}
  };
}
