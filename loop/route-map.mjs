// Export the same metre coordinates as the in-game guide, including the palace wings.
import {readFileSync,writeFileSync} from 'node:fs';
import {route,stops,arrivals} from '../web/src/gardenRoute.js';
const layout=JSON.parse(readFileSync(new URL('../web/src/layout.json',import.meta.url)));
const path=pts=>pts.map(([x,z])=>(650+x*3.3).toFixed(1)+','+(620+z*3.3).toFixed(1)).join(' ');
const dist=[0];
route.slice(1).forEach(([x,z],i)=>dist.push(dist[i]+(arrivals.has(i+1)?0:Math.hypot(x-route[i][0],z-route[i][1]))));
const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1760" height="1210" viewBox="0 0 1760 1210">',
'<rect width="1760" height="1210" fill="#f6f1e4"/>',
'<g font-family="Songti SC, STSong, serif" fill="#224338"><text x="58" y="77" font-size="46" letter-spacing="5">大观园 · 全园步行图</text>',
'<text x="1240" y="73" font-size="23" text-anchor="end">北 ↑　　正门起讫　　步行 '+(dist.at(-1)/1000).toFixed(2)+' 公里</text>',
'<rect x="56" y="125" width="1188" height="990" fill="#e0e5cc" stroke="#7c8269" stroke-width="4"/>',
'<text x="1300" y="75" font-size="30">沿途停靠</text><text x="1690" y="74" text-anchor="end" font-size="20">累计米数</text>'];
for(const h of layout.hills)svg.push('<circle cx="'+(650+h.x*3.3)+'" cy="'+(620+h.z*3.3)+'" r="'+h.r*3.3+'" fill="#72835c" opacity=".17"/>');
const pond=layout.water.pond;
svg.push('<ellipse cx="'+(650+pond.cx*3.3)+'" cy="'+(620+pond.cz*3.3)+'" rx="'+pond.rx*3.3+'" ry="'+pond.rz*3.3+'" fill="#9bbebd"/>');
for(const s of layout.water.streams)svg.push('<polyline points="'+path(s.pts)+'" stroke="#9bbebd" stroke-linejoin="round" stroke-width="'+s.width*3.3+'" fill="none"/>');
for(const p of layout.places.filter(p=>p.w))svg.push('<rect x="'+(-p.w*1.65)+'" y="'+(-p.d*1.65)+'" width="'+p.w*3.3+'" height="'+p.d*3.3+'" transform="translate('+path([[p.x,p.z]])+') rotate('+(-p.rot*180/Math.PI)+')" fill="#e7dcc6" stroke="#9e9078" stroke-width="2"/>');
const breaks=[0,...arrivals,route.length];
for(const i of arrivals)svg.push('<polyline stroke="#806448" stroke-dasharray="6 6" stroke-width="3" fill="none" points="'+path(route.slice(i-1,i+1))+'"/>');
for(let k=1;k<breaks.length;k++)
for(const [stroke,width] of [['#fffbef',10],['#a04d37',4]])svg.push('<polyline stroke="'+stroke+'" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+width+'" fill="none" points="'+path(route.slice(breaks[k-1],breaks[k]))+'"/>');
for(const [i,{id,index,focus}] of stops.entries()){
  const p=focus||layout.places.find(p=>p.id===id),y=141+i*32;
  const title=p.name.split('·')[0];
  svg.push('<g transform="translate('+path([route[index]])+')"><circle r="16" fill="#244b41" stroke="#faf6e9" stroke-width="2"/><text y="6" text-anchor="middle" fill="white" font-size="17" font-family="sans-serif">'+(i+1)+'</text></g>');
  svg.push('<g transform="translate(1300,'+y+')" font-size="21"><text fill="#a04d37">'+String(i+1).padStart(2,'0')+'</text><text x="57">'+title+'</text><text text-anchor="end" x="390">'+Math.round(dist[index])+'</text></g>');
}
svg.push('<text x="56" y="1179" font-size="20">红线步行，虚线转场，单门院落原路退出。水系和建筑轮廓为示意，编号对应自动漫步站点。</text></g></svg>');
writeFileSync(new URL('../docs/r3/route.svg',import.meta.url),svg.join('\n'));
