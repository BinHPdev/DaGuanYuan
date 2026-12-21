import * as THREE from 'three';

// All dimensions are fractions of the figure's height in the local bind frame (+X forward).
// A long pleated overskirt covers the tray bearer's cropped hem. Each panel has its own
// radial folds, woven edge bands and a slightly asymmetric fall over the shoes.
function skirt(root, height, rich) {
  const pos = [], colors = [], indices = [];
  const cloth = new THREE.Color(rich ? '#8e2837' : '#546159');
  const trim = new THREE.Color(rich ? '#d3a45e' : '#313f43');
  const count = 96;
  const rows = [.023,.032,.036,.045,.052,.07,.13,.2,.28,.36,.395,.401,.428,.437,.466,.485,.493];
  rows.forEach((y,j) => {
    for (let i=0;i<count;i++) {
      const a = i*2*Math.PI/count, fall = (1-y/.45);
      const r = .155 + .059*fall - .082*THREE.MathUtils.smoothstep(y,.35,.5) + (.002+.008*fall)*Math.cos(24*a);
      pos.push(height*(-.09+r*Math.cos(a)),height*(y+.002*fall*Math.sin(7*a)),height*r*Math.sin(a));
      const border = j===1 || j===4 || j===11 || j===14;
      const c = border ? trim : cloth;
      const k = .95+.05*Math.sin(12*a);
      colors.push(c.r*k,c.g*k,c.b*k);
      if(j) {
        const b=j*count+i,d=j*count+(i+1)%count;
        indices.push(b-count,b,d,d,d-count,b-count);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices); geo.computeVertexNormals();
  const robe = new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.83}));
  robe.castShadow = robe.receiveShadow = true;
  root.add(robe);
}

export function wardrobe(model, head, root, height) {
  const gold = new THREE.MeshStandardMaterial({color:'#c69a52',metalness:.45,roughness:.46});
  const hair = new THREE.MeshStandardMaterial({color:'#271d1b',roughness:.68});
  const silk = new THREE.MeshStandardMaterial({color:model==='miaoyu'?'#53595c':'#983733'});
  const jade = new THREE.MeshStandardMaterial({color:'#d3e2d2',roughness:.35});
  const sphere = new THREE.SphereGeometry(1,14,10);
  const place = (mat,x,y,z,rx,ry,rz) => {
    const o = new THREE.Mesh(sphere,mat);
    o.position.set(x*height,y*height,z*height);
    o.scale.set(rx*height,ry*height,rz*height);
    head.add(o);
    return o;
  };
  if (model === 'xiangyun') {
    // A looser, rounder coiffure with a velvet ribbon at the nape.
    for (const s of [-1,1]) {
      place(hair,-.082,.17,.056*s,.042,.055,.049);
      place(silk,-.092,.115,.061*s,.018,.055,.022).rotation.x = -.5*s;
    }
  } else if (model === 'tanchun') {
    place(hair,-.041,.229,0,.05,.045,.042);
    place(jade,-.042,.218,0,.054,.008,.045);
  } else if (model === 'miaoyu') {
    skirt(root,height,false);
    place(silk,-.028,.157,0,.086,.054,.089);
    place(silk,-.087,.102,0,.045,.092,.081);
    place(silk,-.047,.198,0,.04,.025,.048);
    place(jade,.041,.173,0,.007,.008,.008);
  } else if (model === 'xifeng') {
    skirt(root,height,true);
    place(hair,-.039,.183,0,.076,.055,.068);
    place(gold,-.027,.198,0,.073,.008,.074);
    for (const s of [-1,1]) {
      place(silk,-.003,.182,s*.092,.039,.033,.039);
      place(gold,.016,.182,s*.106,.022,.021,.014);
      place(gold,.02,.134,s*.115,.002,.047,.002);
      place(jade,.02,.086,s*.115,.006,.012,.006);
    }
    for(let k=-2;k<=2;k++) place(gold,.041,.204,k*.023,.009,.035-.005*Math.abs(k),.008).rotation.x=.32*k;
  }
}
