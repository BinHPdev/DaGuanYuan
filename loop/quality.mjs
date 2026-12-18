// Reference intervals from research/look/LOOK.md. These are review cues, never
// a proxy for composition or grounds for changing the historic palette.
import {writeFile,readFile,rename} from 'node:fs/promises';
import {dirname,basename,join} from 'node:path';
const names = new Map(JSON.parse(await readFile(new URL('../web/src/layout.json',import.meta.url),'utf8')).places.map(p=>[p.id,p.name.split('·')[0]]));
const wings=['西配殿','含芳阁','大观楼','缀锦阁','东配殿'];
function title(id) {
  if(id.startsWith('palace-')) return wings[Number(id.slice(7))];
  if(/^m\d+$/.test(id)) return '入园 '+id.slice(1)+' 米';
  return (id.startsWith('stop-')?'':'近看 · ')+names.get(id.replace('stop-',''));
}
export function inspect(frame,prior) {
  const cues=[];
  if(frame.p5<40) cues.push('检查暗部层次');
  if(frame.p95>235) cues.push('检查高光细节');
  if(frame.p50<110 || frame.p50>140) cues.push('核对中间调');
  if(frame.sat<.2 || frame.sat>.26) cues.push('核对色彩');
  if(prior){
    if(Math.abs(frame.p50-prior.p50)>15) cues.unshift('亮度变化大');
    if(frame.triangles>prior.triangles*1.15) cues.unshift('检查可见几何量');
  }
  return cues;
}
export async function writeReview(dir,frames) {
  const root=dirname(dir), run=basename(dir);
  let prior;
  try {prior=JSON.parse(await readFile(join(root,'latest-daylight.json'),'utf8'))}
  catch(e){if(e.code!=='ENOENT')throw e}
  const rows=frames.map(f=>{
    const old=prior?.frames.find(x=>x.id===f.id && x.pose===f.pose);
    return {...f,title:title(f.id),cues:inspect(f,old),before:old?prior.run:null};
  });
  const json=JSON.stringify({run,frames:rows},null,2);
  await writeFile(join(dir,'daylight.json'),json);
  const sheet=rows.slice().sort((a,b)=>b.cues.length-a.cues.length).map(f=>{
    const link=(url,label)=>'<a href="'+url+'"><img loading="lazy" src="'+url+'">'+label+'</a>';
    const old=f.before?link('../'+f.before+'/'+f.id+'.jpg','上轮'):'';
    return '<article><h2>'+f.title+'</h2><div>'+old+link(f.id+'.jpg','本轮')+'</div><p>亮度 '+[f.p5,f.p50,f.p95].join(' / ')+'　饱和度 '+f.sat+'　提交三角形 '+(f.triangles/1e6).toFixed(2)+' M</p><b>'+f.cues.join(' · ')+'</b></article>';
  });
  await writeFile(join(dir,'daylight.html'),`<!doctype html><meta charset="utf-8"><title>大观园 · 日景复查</title>
<style>body{background:#faf6ee;color:#293f37;max-width:1180px;margin:3vw auto;padding:1em}article{border-top:1px solid #c9beab;padding-bottom:2em}div{display:flex;gap:1em}a{flex:1;color:#355}img{display:block;width:100%}b{color:#984332}</style>
<h1>大观园 · 日景复查</h1><p>按复查提示数量排列。亮度为画面第 5、50、95 百分位，不含界面。林荫、白墙等构图需人工判断。只对照相同机位。</p>${sheet.join('')}`);
  await writeFile(join(dir,'latest.tmp'),json);
  await rename(join(dir,'latest.tmp'),join(root,'latest-daylight.json'));
}
