import {stageChapters} from './storyProps.js';
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { stories, homeScenes, exchanges, poemGuests } from './stories.js';
import { rigPerson } from './peopleRig.js';
import './people.css';

const $ = id => document.getElementById(id);
const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = THREE.MathUtils.clamp;
const settingsKey = 'dgy.people';
// The apron belongs to 凹晶馆, rotated 0.3 radians about its local origin.
function pool(x,z) {
  return [-36+x*Math.cos(.3)+z*Math.sin(.3), heightAt(-36,-62)+.55, -62-x*Math.sin(.3)+z*Math.cos(.3)];
}
const cast = {
  miaoyu: {action:'奉老君眉',angle:-2.15},
  xifeng: {action:'晓翠堂理席',angle:-1.02},
  tanchun: { action:'蕉下结社', angle:-1.05 },
  xiangyun: { action:'临水联诗', angle:-.73 },
  daiyu_read:   { action: '同读西厢', at: [148.6, 0, -109.1], angle: -0.58 },
  baoyu_read:   { action: '桃下读书', angle: 0.35 },
  daiyu_burial: { action: '携锄惜花', angle: 0.45 },
  baochai_fan:  { action: '团扇扑蝶', at: [19.48, 0.6, -5.44], angle: 0.71 },
  jiamu:        { action: '倚亭歇脚', at: [-1.28, 2, 75.55], angle: 1.13 },
  liulaolao:    { action: '簪花说笑', at: [1.28, 2, 75.55], angle: -1.13 },
  yahuan_tray:  { action: '捧茶穿院', at: [97.1, 0, 66], angle: 0 },
};
function button(label, fn, style = 'btn') {
  const b = document.createElement('button');
  b.textContent = label; b.className = style; b.onclick = fn;
  return b;
}

export function setupPeople({ group, camera, mode, keys, setWalkPose, renderer }) {
  const actors = [];
  // Each costume has its own proportions and rig. Clone the unbound base first.
  for (const [id,base,height] of [['tanchun','daiyu_read',1.34],['xiangyun','daiyu_read',1.25],
    ['miaoyu','yahuan_tray',1.62],['xifeng','yahuan_tray',1.69]]) {
    const template = group.children.find(o => o.userData.model === base);
    if (!template) continue;
    const guest = template.clone(true);
    const ratio = height / template.userData.height;
    // Scale the model, not the holder, so bone offsets remain in metres.
    for (const child of guest.children) {
      child.scale.multiplyScalar(ratio);
      child.position.multiplyScalar(ratio);
    }
    Object.assign(guest.userData,{model:id,height});
    group.add(guest);
  }
  for (const [id, role] of Object.entries(cast)) {
    const root = group.children.find(o => o.userData.model === id);
    if (!root) continue;
    if (id === 'miaoyu') root.position.set(45.5,heightAt(45.5,35.3)+.08,35.3);
    if (id === 'xifeng') root.position.set(101,heightAt(101,-11)+.08,-11);
    if (id === 'tanchun') root.position.set(101, heightAt(101,-17.55)+.08, -17.55);
    if (id === 'xiangyun') root.position.set(...pool(3.2,3.72));
    if (role.at) root.position.set(...role.at);
    if (id === 'daiyu_read') root.position.y = heightAt(root.position.x, root.position.z);
    if (id === 'yahuan_tray') root.position.y = heightAt(97.1, 66) + 0.08;
    root.rotation.y = role.angle - Math.PI / 2;
    const pose = rigPerson(root, id, root.userData.height);
    root.traverse(o => { if (o.isMesh) o.userData.noSnow = true; });
    const story = id === 'daiyu_read' ? {
      ...stories.daiyu_burial, place: '沁芳闸桥边', chapter: '第二十三回',
      quote: stories.baoyu_read.quote, appearance: '手捧书卷，与宝玉同坐桃花下。',
      greeting: '你也来瞧这本书？且等一等，我还差两行呢。',
      choices: [{ ask: '花落到书上了，怎么办？', reply: '拿这绢袋接了去，别叫人踏了。', follow: [
        {ask: '不如随水漂去？',reply: '这里的水倒干净，流出去又怎么说呢？我有个收花的去处。'}] }],
    } : stories[id];
    actors.push({ id, role, root, pose, story, time: 0, turn: 0,
      original: { role, story, position: root.position.clone() } });
  }
  const stage=stageChapters(group,actors);
  const layers = {
    scenes: ['原著片段', ['baoyu_read','daiyu_burial','baochai_fan','jiamu','liulaolao','yahuan_tray','tanchun','xiangyun','miaoyu','xifeng']],
    home: ['日常起居', ['baoyu_read','daiyu_read','baochai_fan','yahuan_tray','tanchun','miaoyu']],
    reading: ['第二十三回 · 宝黛共读', ['baoyu_read','daiyu_read']],
    flowers: ['第二十七回 · 葬花与扑蝶', ['daiyu_burial','baochai_fan']],
    visit: ['第四十回 · 刘姥姥游园', ['jiamu','liulaolao']],
    society: ['第三十七回 · 海棠诗社', ['tanchun','baoyu_read']],
    moon: ['第七十六回 · 凹晶联诗', ['xiangyun','daiyu_read']],
    feast: ['第四十回 · 晓翠堂开宴', ['xifeng','liulaolao']],
    tea: ['第四十一回 · 栊翠奉茶', ['miaoyu','jiamu']],
    off: ['纯园景', []],
  };
  let layer = 'scenes', visible = true;
  try { const saved = localStorage.getItem(settingsKey); if (Object.hasOwn(layers,saved)) layer = saved; } catch {}
  const params = new URLSearchParams(location.search);
  if (Object.hasOwn(layers,params.get('layer'))) layer = params.get('layer');
  if (params.has('figures')) layer = params.get('figures') === '0' ? 'off' : 'scenes';
  const panel = document.createElement('dialog');
  panel.id = 'encounter'; panel.setAttribute('aria-labelledby', 'enc-title');
  const talk = button('', () => converse(near), 'btn primary');
  talk.id = 'talk'; talk.hidden = true;
  const line = document.createElement('aside');
  line.id = 'scene-line'; line.hidden = true;
  $('app').append(panel, talk, line);
  let elapsed = 0, lastShadow = 0;
  const menu = button('人物设置', showMenu);
  menu.id = 'b-people'; $('tools').append(menu);
  let active = null, near = null;
  function display(value) {
    layer = value;
    selection.value=value;
    lastShadow = 0;
    line.hidden = true;
    elapsed = 0;
    visible = layer !== 'off';
    for (const a of actors) {
      const { id, root, original } = a;
      root.visible = layers[layer][1].includes(id);
      a.time = a.turn = a.voice = 0;
      a.resume = null;
      a.role = original.role;
      a.story = original.story;
      root.position.copy(original.position);
      const h = layer === 'home' && homeScenes[id];
      if (h) {
        a.role = h;
        const [x,z] = h.at;
        root.position.set(x,heightAt(x,z)+(['miaoyu','tanchun','baoyu_read'].includes(id) ? .08 : .045),z);
        a.story = { ...original.story, place:h.place, chapter:h.chapter || '第十七回 · 园景', quote:h.quote, greeting:h.greeting,
          appearance:id === 'daiyu_read' ? '在潇湘馆竹影下坐读。' : original.story.appearance,
          choices: [{ask:h.ask,reply:h.reply,follow:[{ask:h.follow,reply:h.answer}]}] };
      }
      if (layer === 'feast' && id === 'liulaolao') {
        a.role = {action:'举箸取笑',angle:-2.12};
        a.story = poemGuests.feast;
        root.position.set(101,heightAt(101,-9.25)+.08,-9.25);
      }
      if (layer === 'tea' && id === 'jiamu') {
        a.role = {action:'入庵品茶',angle:-1.05};
        a.story = poemGuests.tea;
        root.position.set(45.5,heightAt(45.5,33.65)+.08,33.65);
      }
      if (layer === 'society' && id === 'baoyu_read') {
        a.role = { action:'限韵咏海棠', angle:-2.09 };
        a.story = poemGuests.society;
        root.position.set(101,heightAt(101,-15.75)+.08,-15.75);
      }
      if (layer === 'moon' && id === 'daiyu_read') {
        a.role = { action:'对月续句', angle:-1.82 };
        a.story = poemGuests.moon;
        root.position.set(...pool(3.2,5.15));
      }
      // Keep the two hostesses turned three-quarters towards the visitor lane.
      a.hostess = id==='miaoyu' || id==='xifeng';
      root.rotation.y = a.role.angle - Math.PI / 2 + (a.hostess?Math.PI:0);
    }
    stage.change(layer);
    renderer.shadowMap.needsUpdate = true;
    near = null; talk.hidden = true;
  }
  const selection=$('scene-layer');
  for(const [id,[title]] of Object.entries(layers))selection.add(new Option(title,id));
  selection.onchange=()=>{
    display(selection.value);
    try{ localStorage.setItem(settingsKey,layer) }catch{}
  };
  display(layer);
  panel.onclose = () => { active = null; keys.clear(); };
  panel.onclick = e => {
    const r = panel.getBoundingClientRect();
    if (e.target === panel && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) panel.close();
  };
  function open(title, chat) {
    keys.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    panel.classList.toggle('chat', chat);
    panel.innerHTML = '<h2 id="enc-title"></h2>';
    $('enc-title').textContent = title;
    panel.prepend(button(chat ? '告辞' : '收起', () => panel.close(), 'btn leave'));
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
  }
  function showMenu() {
    open('园中人物', false);
    panel.insertAdjacentHTML('beforeend', '<label class="row">游园内容<select id="people-layer"></select></label><p><small id="people-note"></small></p>');
    const select = $('people-layer');
    for (const [id,[label]] of Object.entries(layers)) select.add(new Option(label,id));
    select.value = layer;
    select.onchange = () => {
      display(select.value);
      try { localStorage.setItem(settingsKey, layer); } catch {}
      showMenu();
      $('people-layer').focus();
    };
    $('people-note').textContent = !visible ? '已隐去人物和对话，保留园景、花鸟与时辰。' :
      (layer === 'scenes' ? '不同回目的情景分置园中。' : layer === 'home' ? '按居所拟写的日常小景。' : '按回目选取的情景。') + '点选人物前往，走近按 E 或点交谈。';
    const list = document.createElement('div');
    for (const a of actors) {
      if (!a.root.visible) continue;
      const b = button('', () => visit(a), 'option');
      b.dataset.person = a.id;
      b.innerHTML = '<strong>' + a.story.name + '</strong>' + a.role.action + '<br><small>' + a.story.place + '</small>';
      list.append(b);
    }
    list.className = 'cast-grid';
    panel.append(list);
  }
  function visit(a) {
    panel.close();
    $('card').hidden = true;
    const { x, y, z } = a.root.position;
    const dir = a.root.rotation.y + Math.PI / 2;
    let px = x + 2.45 * Math.sin(dir), pz = z + 2.45 * Math.cos(dir);
    let floor = heightAt(px, pz);
    if (layer === 'reading') {
      px = x + (a.id === 'baoyu_read' ? 0.3 : -0.3); pz = z + 2.55;
      floor = heightAt(px, pz);
    }
    if (a.id === 'xiangyun' || layer === 'moon') {
      [px,floor,pz] = pool(1.1,a.id === 'xiangyun' ? 4 : 4.9);
    }
    if (a.id === 'tanchun' || layer === 'society') {
      px = 98.65; pz = z; floor = heightAt(px,pz)+.08;
    }
    if (a.id === 'daiyu_burial') {
      px=x-2.1; pz=z+1.27; floor=heightAt(px,pz);
    }
    if (a.id === 'baochai_fan' && layer !== 'home') floor = 0.6;
    if (a.id === 'jiamu' || a.id === 'liulaolao') { px = 0; pz = 77.45; floor = 2; }
    if (a.id === 'xifeng' || layer === 'feast' || a.id === 'miaoyu' || layer === 'tea') {
      px = x - 2.35; pz = z; floor = heightAt(px,pz) + .08;
    }
    if (a.id === 'yahuan_tray') { px = 99.6; pz = z - 0.45; floor = heightAt(px, pz); }
    setWalkPose(px, floor + 1.6, pz, x, y + a.root.userData.height * 0.67, z);
  }
  function converse(a, node = null) {
    if (!a || !visible || mode() !== 'walk') return;
    active = a;
    a.voice = clamp((node?.reply ?? a.story.greeting).length / 5, 1.6, 8);
    if (node) a.resume = node;
    const s = a.story;
    open(s.name, true);
    panel.insertAdjacentHTML('beforeend', '<small>' + s.place + ' · ' + s.chapter + '</small><p aria-live="polite">' + (node?.reply ?? s.greeting) + '</p>');
    for (const choice of (node ? node.follow ?? [] : s.choices)) {
      panel.append(button(choice.ask, () => converse(a, choice), 'option'));
    }
    if (!node && a.resume) panel.append(button('接着上回说 · ' + a.resume.ask, () => converse(a, a.resume), 'option'));
    if (node) panel.append(button('另问一事', () => converse(a), 'option'));
    const cue = exchanges[layer];
    if (cue) {
      const partner = actors.find(b => b !== a && b.root.visible);
      if (partner) {
        const swap = button('问问' + partner.story.name, () => converse(partner), 'option');
        swap.dataset.partner = partner.id;
        panel.append(swap);
      }
    }
    panel.insertAdjacentHTML('beforeend', '<details><summary>对白为拟写 · 展开原文与形象考据</summary><blockquote>' + s.quote + '</blockquote><small>' + s.appearance + '</small></details>');
    panel.querySelector('.option')?.focus({preventScroll:true});
  }
  addEventListener('keydown', e => {
    if (document.querySelector('#garden-options[open],body.photograph')) return;
    if (!panel.open && near && e.code === 'KeyE' && !e.repeat) { e.preventDefault(); converse(near); }
  });
  const v = new THREE.Vector3(), ahead = new THREE.Vector3();
  function update(dt) {
    if (!visible) return;
    camera.getWorldDirection(ahead);
    let best = Infinity, next = null;
    const scene = exchanges[layer];
    let speaker = null, pair;
    line.hidden = true;
    if (scene && actors.filter(a => a.root.visible).length === 2 && !panel.open && mode() === 'walk') {
      pair = actors.filter(a => a.root.visible);
      const middle = v.copy(pair[0].root.position).lerp(pair[1].root.position, 0.5);
      middle.y += 1;
      middle.sub(camera.position);
      if (middle.length() < 6 && middle.normalize().dot(ahead) > 0.45) {
        elapsed = (elapsed + dt) % 28;
        const cue = scene[Math.floor(elapsed / 5.5)];
        if (cue && elapsed % 5.5 < 5) {
          speaker = cue[0];
          const text = '<small>情景拟写 · ' + pair.find(a => a.id === speaker).story.name + '</small><br>' + cue[1];
          if (line.innerHTML !== text) line.innerHTML = text;
          line.hidden = false;
        }
      } else elapsed = 0;
    }
    for (const a of actors) {
      const { root, role, id } = a;
      if (!root.visible) continue;
      const p = root.position;
      v.copy(camera.position).sub(p);
      const d = Math.hypot(v.x, v.z);
      const pause = active === a || (mode() === 'walk' && d < 3.4);
      if (!pause) a.time += dt;
      let phase = null;
      if (id === 'yahuan_tray') {
        // Carry tea along a clear strip of paving, pausing and turning at either end.
        const t = a.time % 24, forward = t < 12, leg = t % 12;
        const progress = Math.min(leg / 8, 1);
        p.z = 66 + 6 * (forward ? progress : 1 - progress);
        p.y = heightAt(p.x, p.z) + 0.08;
        if (leg < 8 && !pause) phase = leg * 2 * Math.PI * 0.85;
        if (d < 15 && !pause && leg < 8 && a.time - lastShadow > 0.25) {
          renderer.shadowMap.needsUpdate = true;
          lastShadow = a.time;
        }
        const heading = (forward ? 0 : Math.PI) + Math.PI * THREE.MathUtils.smoothstep(leg, 10, 12);
        const goal = (pause ? Math.atan2(v.x, v.z) : heading) - Math.PI / 2;
        root.rotation.y += turn(goal - root.rotation.y) * (1 - Math.exp(-6 * dt));
      }
      if (d > 55) continue;
      const forward = root.rotation.y + Math.PI / 2 - (a.hostess?Math.PI:0);
      const yaw = Math.atan2(v.x, v.z) - forward;
      const other = speaker && (pair[0] === a ? pair[1] : pair[0]).root.position;
      const partner = other && turn(Math.atan2(other.x-p.x,other.z-p.z)-forward);
      const target = speaker ? clamp(partner,-.48,.48) : pause ? clamp(turn(yaw), -0.53, 0.53) : 0.12 * Math.sin(a.time * 0.65 + role.angle);
      a.turn = THREE.MathUtils.damp(a.turn, target, 5, dt);
      a.voice = Math.max(0, a.voice-dt);
      a.pose(performance.now() / 1000 + role.angle, (active === a && a.voice > 0) || id === speaker, phase, a.turn, layer, dt);
      if (mode() !== 'walk' || d > 3.8 || Math.abs(v.y - 1.6) > 1.45) continue;
      v.y -= root.userData.height * 0.72;
      const alignment = -v.normalize().dot(ahead);
      const cost = d + (1 - alignment) * 5;
      if (alignment > 0.48 && cost < best) { best = cost; next = a; }
    }
    near = next;
    talk.hidden = !near || panel.open;
    if (near) {
      const text = '与' + near.story.name + '交谈 · E';
      if (talk.textContent !== text) talk.textContent = text;
    }
  }
  const episodes={reading:'baoyu_read',flowers:'daiyu_burial',visit:'liulaolao',society:'tanchun',feast:'xifeng',tea:'miaoyu',moon:'xiangyun'};
  function perform(id){
    if(!Object.hasOwn(episodes,id))return;
    const actor=actors.find(a=>a.id===episodes[id]);
    if(actor){display(id);visit(actor);}
  }
  return { update, perform, stage, get layer() { return layer; }, get busy() { return panel.open; } };
}
