// Loads the AI-generated (Tripo image-to-3D) props and fits them to the requested slots.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { rock } from './arch.js';
import { rockMaterial, prepareRockGeometry } from './rocks.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = {};
// Stone props wear the shared scanned-stone shader instead of their baked (bone-white, blotchy) texture.
const ROCK = new Set(['linglong', 'shizu']);
// Stylised big-head figures read as toys next to the buildings: only loaded with ?figures=1.
export const FIGURES = new Set(['baoyu_read', 'daiyu_read', 'daiyu_burial', 'baochai_fan', 'jiamu', 'liulaolao', 'yahuan_sweep', 'yahuan_tray']);
const SHOW_FIGURES = typeof location !== 'undefined' && new URLSearchParams(location.search).get('figures') === '1';
// Carved marble pieces: the generated albedo is close to right once it is not brightened; make the
// surface matte stone (no plastic sheen) and slightly warm/aged.
const MARBLE = new Set(['paifang', 'shishi', 'bei', 'ding']);

function load(name) {
  return (cache[name] ||= loader.loadAsync(`./models/${name}.json`).then((g) => {
    const s = g.scene;
    s.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      if (ROCK.has(name)) { o.geometry = prepareRockGeometry(o.geometry); o.material = rockMaterial(); return; }
      if (o.material) {
        o.material.roughness = Math.max(o.material.roughness ?? 1, MARBLE.has(name) ? 0.86 : 0.7);
        o.material.metalness = 0; o.material.metalnessMap = null;
        if (MARBLE.has(name)) o.material.color.multiply(new THREE.Color(0.96, 0.94, 0.9));
      }
    });
    const box = new THREE.Box3().setFromObject(s);
    return { scene: s, box };
  }).catch((e) => { console.warn('prop failed', name, e); return null; }));
}

// Per-model footprint tweaks: some generated meshes need to be wider than tall.
const FIT = { paifang: { }, fang: { byLength: 9 } };
// How far each model's base is sunk into the ground (m) so nothing appears to hover.
const SINK = { linglong: 0.3, shizu: 0.15 }; // others: 0.1 m (≥ the 2–3 cm needed on sloping ground)

export async function placeProps(slots, parent) {
  const group = new THREE.Group(); group.name = 'props';
  parent.add(group);
  await Promise.all(slots.filter((s) => SHOW_FIGURES || !FIGURES.has(s.model)).map(async (s) => {
    const res = await load(s.model);
    let obj;
    if (res) {
      obj = res.scene.clone(true);
      const size = res.box.getSize(new THREE.Vector3());
      let k = s.height / size.y;
      if (FIT[s.model]?.byLength) k = FIT[s.model].byLength / Math.max(size.x, size.z);
      obj.scale.setScalar(k);
      if (FIT[s.model]?.widthOverHeight) obj.scale.x = obj.scale.z = (s.height * FIT[s.model].widthOverHeight) / Math.max(size.x, size.z);
      const c = res.box.getCenter(new THREE.Vector3());
      obj.position.set(-c.x * obj.scale.x, -res.box.min.y * obj.scale.y, -c.z * obj.scale.z);
      if (s.floating) obj.position.y -= size.y * obj.scale.y * 0.18;
      const holder = new THREE.Group(); holder.add(obj); obj = holder;
    } else {
      obj = rock(s.height / 2, 7);
    }
    obj.position.set(s.x, s.y - (s.floating ? 0 : (SINK[s.model] ?? 0.1)), s.z);
    obj.rotation.y = (s.rot || 0) - Math.PI / 2; // Tripo meshes face +x; turn them to face +z
    obj.userData.place = s.place;
    obj.userData.model = s.model;
    obj.userData.baseRot = obj.rotation.y;
    group.add(obj);
  }));
  return group;
}
