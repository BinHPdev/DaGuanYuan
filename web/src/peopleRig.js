import { wardrobe } from './peopleWardrobe.js';
import * as THREE from 'three';

// Measurements on the eight Tripo meshes, in fractions of the original bounding height.
// The local forward axis is +X. Neck X is offset because the bounds include props and seats.
//                    neck Y, neck X, head scale, waist Y, hand plane X
const fit = {
  baoyu_read:   [0.49, -0.04, 0.60, 0.15, 0.095],
  daiyu_read:   [0.60, -0.11, 0.64, 0.30, 0.035],
  daiyu_burial: [0.78, -0.01, 0.84, 0.48, 0.09],
  baochai_fan:  [0.65,  0.02, 0.64, 0.43, 0.11],
  jiamu:        [0.60, -0.08, 0.64, 0.31, 0.12],
  liulaolao:    [0.44,  0.04, 0.55, 0.19, 0.12],
  yahuan_tray:  [0.70, -0.09, 0.64, 0.44, 0.02],
  yahuan_sweep: [0.62,  0.04, 0.63, 0.39, 0.12],
};
const smooth = THREE.MathUtils.smoothstep;

// Rig the instance, leaving its cached source, maps and UV seams untouched. Bake the
// glTF quantisation transform and placement scale into metres in the holder's frame.
export function rigPerson(root, model, height) {
  const poet = model === 'tanchun' || model === 'xiangyun';
  const hostess = model === 'xifeng' || model === 'miaoyu';
  const source = root.getObjectByProperty('isMesh', true);
  if (!source || (!poet && !hostess && !fit[model])) return () => {};
  const [neck, cx, headScale, waist, reach] = fit[poet ? 'daiyu_read' : hostess ? 'yahuan_tray' : model];
  const fan = model === 'baochai_fan', hoe = model === 'daiyu_burial';
  const tray = hostess || model === 'yahuan_tray', broom = model === 'yahuan_sweep';
  const reader = poet || model.endsWith('_read');
  const standing = tray || hoe || fan || broom;
  const stretch = (1 - (1 - neck) * headScale) / neck;
  const neckY = neck * stretch;
  const neckZ = fan ? 0.055 : hoe ? -0.01 : 0;
  const bones = [];
  function joint(name, parent, x, y, z) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x * height, y * height, z * height);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  }
  const base = joint('Root', null, 0, 0, 0);
  const spine = joint('Spine', base, cx, waist * stretch, 0);
  const head = joint('Neck', spine, 0, neckY - waist * stretch, neckZ);
  const hands = joint('Forearms', spine, reach - cx, (neck - waist - 0.13) * stretch, 0);
  const shoulder = joint('Shoulder', spine, 0, (neck - waist - 0.05) * stretch, -0.085);
  const left = joint('LeftLeg', base, cx, 0.46, -0.045);
  const right = joint('RightLeg', base, cx, 0.46, 0.045);
  const leftFoot = joint('LeftFoot', left, 0, -0.39, 0);
  const rightFoot = joint('RightFoot', right, 0, -0.39, 0);

  root.updateWorldMatrix(true, true);
  const local = root.matrixWorld.clone().invert().multiply(source.matrixWorld);
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(local);
  const geo = source.geometry.clone();
  const { position, normal } = geo.attributes;
  const pos = new THREE.Float32BufferAttribute(new Float32Array(position.count * 3), 3);
  const nor = new THREE.Float32BufferAttribute(new Float32Array(position.count * 3), 3);
  const ids = new THREE.Uint16BufferAttribute(new Uint16Array(position.count * 4), 4);
  const weights = new THREE.Float32BufferAttribute(new Float32Array(position.count * 4), 4);
  const v = new THREE.Vector3();
  let lowest = Infinity;
  for (let i = 0; i < position.count; i++) {
    const { x, y, z } = v.fromBufferAttribute(position, i).applyMatrix4(local).divideScalar(height);
    // Exclude the fan and flower hoe from neck motion even where they cross the face in profile.
    const mask = fan ? smooth(z, -0.15, -0.07) : hoe ? 1 - smooth(Math.abs(x), 0.09, 0.15) : 1;
    const skull = smooth(y, neck - 0.025, neck + 0.03) * mask;
    const width = THREE.MathUtils.lerp(hoe ? 1 : 0.93, headScale, skull);
    let px = cx + (x - cx) * width;
    // Preserve the diameter of the silk fan above the shoulder.
    const rise = fan ? THREE.MathUtils.lerp(0.91, headScale, mask) : headScale;
    let py = y > neck ? neckY + (y - neck) * rise : y * stretch;
    if (fan) py -= (1 - mask) * smooth(y, 0.51, 0.77) * 0.095;
    // The tea bearer was scanned mid-stride. Bring the shoes underneath the hips,
    // undo the toe/heel pitch, and blend the correction away at the skirt.
    let roll = 0;
    if (tray && y < 0.22) {
      const side = Math.sign(z);
      const blend = smooth(Math.abs(z), 0, 0.035);
      px += side * 0.105 * (1 - smooth(y, 0.06, 0.22)) * blend;
      roll = (side < 0 ? -0.34 : 0.82) * blend * (1 - smooth(y, 0.056, 0.087));
      const pivot = cx + (side < 0 ? -0.02 : 0.015);
      const dx = px - pivot;
      const sole = blend * (1 - smooth(y, 0.056, 0.16));
      px = pivot + dx * Math.cos(roll) - py * Math.sin(roll) + side * 0.047 * sole;
      py = dx * Math.sin(roll) + py * Math.cos(roll) + (side < 0 ? 0.004 : 0.018) * sole;
    }
    let pz = neckZ + (z - neckZ) * width;
    if (poet || hostess) {
      const above = smooth(y,neck-.03,neck+.08);
      const widthRatio = { tanchun:.89, xiangyun:1.08, miaoyu:.93, xifeng:.95 }[model];
      const coat = smooth(y,.2,.43)*(1-smooth(y,.52,.64));
      pz *= 1 + above*(widthRatio-1) + coat*(model==='xiangyun'?.12:-.04);
      // Flatten the old side buns for the close-fitting head cloth.
      if (hostess && Math.abs(pz)>.072) {
        const k = smooth(y,.79,.87)*(model==='miaoyu'?.9:.5);
        pz -= Math.sign(pz)*(Math.abs(pz)-.072)*k;
      }
      if (hostess && py<.47) {
        // Keep the underlying short skirt within the pleated over-robe.
        const limit=.187-.066*smooth(py,.05,.43);
        const ratio=Math.min(1,limit/Math.max(.001,Math.hypot(px+.09,pz)));
        px=-.09+(px+.09)*ratio;
        pz*=ratio;
      }
      if (model==='xiangyun') px += .024*smooth(y,.4,.8);
      if (model==='tanchun') px -= .013*smooth(y,.4,.8);
    }
    lowest = Math.min(lowest,py);
    pos.setXYZ(i,px*height,py*height,pz*height);
    v.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
    v.y *= width / (y > neck ? rise : stretch);
    if (roll) v.set(v.x * Math.cos(roll) - v.y * Math.sin(roll), v.y * Math.cos(roll) + v.x * Math.sin(roll), v.z);
    v.normalize();
    nor.setXYZ(i, v.x, v.y, v.z);

    if (standing && y < waist) {
      // Share vertices down the skirt seam to keep both sides of the fabric joined.
      const leg = 1 - smooth(y, 0.06, waist);
      const l = 1 - smooth(z, -0.008 - y * 0.3, 0.008 + y * 0.3);
      const foot = (tray || hoe) ? 1 - smooth(y, 0.055, 0.097) : 0;
      ids.setXYZW(i, 0, 5, 6, z < 0 ? 7 : 8);
      weights.setXYZW(i, 1 - leg, leg * l * (1 - foot), leg * (1 - l) * (1 - foot), leg * foot);
    } else {
      const body = smooth(y, waist, waist + 0.11);
      // A book or tea service travels with both wrists. The silk fan rotates from
      // one shoulder and the other sleeve retains its own drape.
      const arm = fan ? 1 - smooth(z, -0.19, -0.055)
        : hoe ? 1 - mask : smooth(x, reach - 0.075, reach + 0.045);
      const grip = arm * (1 - skull);
      ids.setXYZW(i, 0, 1, 2, fan || hoe ? 4 : 3);
      weights.setXYZW(i, 1 - body, body * (1 - skull - grip), body * skull, body * grip);
    }
  }
  // Pitch correction on the tea bearer's shoes can move the sole by about 1 cm.
  if (tray) for (let i=0;i<pos.count;i++) pos.setY(i,pos.getY(i)-lowest*height);
  geo.setAttribute('position', pos);
  geo.setAttribute('normal', nor);
  geo.setAttribute('skinIndex', ids);
  geo.setAttribute('skinWeight', weights);
  geo.computeBoundingSphere();
  if (poet || hostess) wardrobe(model,head,base,height);
  const material = poet || hostess ? source.material.clone() : source.material;
  if (hostess) {
    const dyes = new THREE.Float32BufferAttribute(new Float32Array(position.count*3),3);
    const dye = new THREE.Color(model==='miaoyu'?'#879895':'#ec5361');
    for (let i=0;i<position.count;i++) {
      const y = pos.getY(i)/height, x = pos.getX(i)/height;
      const k = smooth(y,.19,.39)*(1-smooth(y,.72,.81))*(1-smooth(x,.02,.105));
      dyes.setXYZ(i,1+k*(dye.r-1),1+k*(dye.g-1),1+k*(dye.b-1));
    }
    geo.setAttribute('color',dyes);
    material.vertexColors = true;
  }
  if (poet) {
    // Colour only the bodice and lower skirt. Leave faces, manuscripts and stools intact.
    const colors = new THREE.Float32BufferAttribute(new Float32Array(position.count * 3), 3);
    const silk = new THREE.Color(model === 'tanchun' ? '#77b4b3' : '#f87d90');
    for (let i=0; i<position.count; i++) {
      const y = pos.getY(i)/height, x = pos.getX(i)/height;
      const k = smooth(y,.13,.3)*(1-smooth(y,.65,.74))*(1-smooth(x,0,.105));
      colors.setXYZ(i,1+k*(silk.r-1),1+k*(silk.g-1),1+k*(silk.b-1));
    }
    geo.setAttribute('color', colors);
    material.vertexColors = true;
    const ornament = new THREE.Group();
    const s = model === 'tanchun' ? 1 : -1;
    ornament.position.set(-.032*height,.206*height,.051*s*height);
    const petal = new THREE.MeshStandardMaterial({color: s>0 ? '#fff2d5' : '#df6b78'});
    const bud = new THREE.SphereGeometry(.013,8,6);
    for (let j=0; j<5; j++) {
      const angle = j * 2*Math.PI/5;
      const part = new THREE.Mesh(bud,petal);
      part.position.set(.017*Math.sin(angle),.017*Math.cos(angle),0);
      ornament.add(part);
    }
    const gold = new THREE.MeshStandardMaterial({color:'#d3a55d',metalness:.36});
    ornament.add(new THREE.Mesh(bud,gold));
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(.002,.003,.19,6),gold);
    pin.rotation.x = Math.PI/2-.26*s;
    pin.position.z = -.05*s;
    ornament.add(pin);
    head.add(ornament);
  }
  const skin = new THREE.SkinnedMesh(geo, material);
  skin.name = model;
  skin.castShadow = skin.receiveShadow = true;
  skin.boundingSphere = geo.boundingSphere.clone();
  skin.boundingSphere.radius += 0.16 * height;
  source.removeFromParent();
  root.add(skin);
  skin.add(base);
  skin.updateMatrixWorld(true);
  skin.bind(new THREE.Skeleton(bones));

  const phase = model.length + model.charCodeAt(0) * 0.7;
  let speaking = 0, walking = 0, lastPhase = 0;
  return (elapsed, talking, walkPhase, headTurn = 0, layer, dt = 1/60) => {
    speaking = THREE.MathUtils.damp(speaking, talking ? 1 : 0, 6, dt);
    walking = THREE.MathUtils.damp(walking, walkPhase == null ? 0 : 1, 12, dt);
    if (walkPhase != null) lastPhase = walkPhase;
    const t = elapsed + phase;
    const breath = Math.sin(t * 1.67);
    const stride = standing ? walking * Math.sin(lastPhase) : 0;
    const lift = standing ? walking * Math.cos(lastPhase) : 0;
    const emphasis = speaking * (0.64 + 0.36 * Math.sin(2.27*t));
    const nod = emphasis * (Math.sin(5.3*t)*.043 + Math.sin(8.1*t)*.017);
    spine.rotation.z = breath * 0.009 - Math.abs(stride) * 0.025;
    spine.rotation.y = stride * 0.046;
    spine.rotation.x = lift * 0.022;
    head.rotation.y = THREE.MathUtils.clamp(headTurn, -0.49, 0.49) + Math.sin(t * 0.83) * 0.036;
    head.rotation.z = nod + 0.019 * Math.sin(1.14 * t) + (reader ? (-.055 + .185*speaking) : 0);
    head.rotation.x = 0.018 * Math.sin(t * 0.73);
    hands.rotation.z = reader ? 0.05 * Math.sin(t * 1.13) : nod * 0.4;
    hands.position.y = height * ((neck - waist - 0.13) * stretch + 0.003 * breath);
    if (reader) {
      // Track a line, lift the book and glance up to answer.
      const glance = smooth(Math.sin(t*.54),.7,.96) * (1-speaking);
      head.rotation.y += .041 * Math.sin(t*1.4) * (1-speaking);
      head.rotation.z += glance*.11;
      hands.rotation.z -= speaking*.12 + glance*.035;
      hands.position.y -= height*.018*speaking;
    }
    if (model === 'liulaolao') {
      const laugh = emphasis * Math.max(0, Math.sin(t*1.93));
      spine.rotation.z += laugh*(.066+.023*Math.sin(t*16));
      head.rotation.x -= laugh*.08;
    }
    if (model === 'jiamu') {
      head.rotation.z -= .052 * emphasis;
      head.rotation.x += .03*Math.sin(t*.6);
    }
    if (model==='xiangyun') {
      spine.rotation.z += .08 * emphasis;
      head.rotation.x += .055*Math.sin(t*1.7);
      hands.rotation.z += .09*emphasis;
    }
    if (model==='tanchun') {
      spine.rotation.z += .025;
      hands.position.y += height * .021*smooth(Math.sin(t*.72),.42,.97);
    }
    if (model==='miaoyu') {
      const offer = smooth(Math.sin(t*.69),.24,.9) * (1-speaking);
      spine.rotation.z -= .078*offer;
      head.rotation.z -= .06*offer;
      hands.position.y += height*.022*offer;
    }
    if (model==='xifeng') {
      spine.rotation.y += .14*Math.sin(t*.94)*(1-speaking);
      head.rotation.x -= .08*emphasis;
      head.rotation.z += .05 * emphasis;
    }
    if (tray) {
      // Keep the tray level as weight shifts from one foot to the other.
      hands.rotation.x = -spine.rotation.x;
      hands.rotation.z = -spine.rotation.z;
      hands.position.y += height*.014*speaking;
    }
    if (broom) hands.rotation.y = 0.23 * Math.sin(t * 2);
    if (fan) {
      const chase = layer === 'home' ? 0 : (1-speaking) * Math.max(0, Math.sin(t * 0.92)) ** 4;
      shoulder.rotation.x = (0.055 + chase * 0.18) * Math.sin(t * 2.7);
      spine.rotation.z -= chase * 0.07;
    }
    if (hoe) {
      const bow = (1-speaking)*Math.max(0, Math.sin(t * 0.7)) ** 4;
      spine.rotation.z -= bow * 0.25;
      head.rotation.z -= bow * 0.13;
    }
    if (hoe) shoulder.rotation.z = 0.017 * breath + stride * 0.025;
    left.rotation.z = stride * 0.26;
    right.rotation.z = -left.rotation.z;
    leftFoot.rotation.z = -left.rotation.z;
    rightFoot.rotation.z = -right.rotation.z;
    left.position.y = height * (0.46 + Math.max(0, lift) * 0.033 - 0.014 * stride * stride);
    right.position.y = height * (0.46 + Math.max(0, -lift) * 0.033 - 0.014 * stride * stride);
  };
}
