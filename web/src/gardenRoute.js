// 第十七回，沿山口中心线穿过翠嶂。北桥头横跨中池出水渠，向西转入潇湘馆一侧园路。
// Spare knots near the bends keep the camera inside the 2.7 m wide rock cleft and off the balustrades.
export const route = [
  [0, 160], [0, 155], [0, 148], [0, 141], [0, 135], [0, 133],
  [-0.14, 132], [-0.62, 130.9], [-2, 128.5], [-4, 125], [-6, 121.5],
  [-7.48, 118.91], [-7.86, 118], [-7.70, 116.95], [-7, 114.5],
  [-6, 111], [-4, 104], [-2, 97], [-0.4, 91.4], [0, 90],
  [0, 86], [0, 81], [0, 76], [0, 71], [0, 66], [0, 62],
  [-0.12, 60.9], [-0.55, 60.15], [-1.3, 59.77], [-2.4, 59.7],
  [-5, 59.7], [-7.5, 59.7], [-8.5, 59.88], [-12, 61.13], [-16, 62.57], [-20, 64],
];

// Each court is entered through its gate. For a single entrance, retrace the
// approach instead of treating the rear wall as a shortcut.
const approach = route.slice(0,-1);
// Sight lines are independent of the building centres. A pause can occur
// partway along an existing edge without adding a bend to the surveyed walk.
// aim = [world x, world z, pitch in radians]. fraction is measured from the
// preceding knot, and back counts existing knots from the end of an approach.
const views = {
  zhengmen: { fraction: 0.2, aim: [0, 148, 0.21] },        // outside, before the lions
  cuizhang: { fraction: 0.61, aim: [-0.45, 127, 0.095] }, // path marker and cleft
  qinfangting: { back: 2, fraction: 0.45, aim: [0, 76, 0.14] },
  xiaoxiang: { back: 2, fraction: 0.82, aim: [-57.8, 53, 0.055] },
  daoxiang: { back: 1, fraction: 0.47, aim: [-124, 11, 0.03] },
  hengwu: { back: 4, fraction: 0.78, aim: [-111.3, -96, 0.15] },
  jiayin: { back: 3, fraction: 0.28, aim: [-25, -76, 0.115] },
  tubi: { aim: [-44, -91, -0.18] }, // across the east banquet table, towards the valley
  zhengdian: { fraction: 0.15, aim: [10, -116, 0.21] },
  paifang: { aim: [10, -84, 0.31] },
  zhuijin: { back: 4, fraction: 0.74, aim: [52, -58, 0.27] },
  xingye: { back: 1, aim: [64, -28, -0.045] },
  qiushuang: { fraction: 0.37, aim: [109, -16, 0.105] },
  yihong: { back: 1, fraction: 0.49, aim: [98, 81, 0.08] },
  longcui: { fraction: 0.42, aim: [46, 30, 0.095] },
  luxue: { fraction: 0.48, aim: [-40, -2, 0.062] },
  liaofeng: { fraction: 0.58, aim: [-78, -36, 0.08] },
  huajing: { aim: [-118, -38, 0.095] },                   // across the peonies to 牡丹亭
  aojing: { back: 1, aim: [-34.8, -59.1, 0.17] },         // oblique view along the waterside gallery
  dicui: { back: 1, aim: [20, -16, 0.18] },
  zhedai: { back: 2, aim: [-111, -78, 0.01] },
  qinfangzha: { aim: [172, -128.3, -0.31] },              // upriver over the sluice
  fengyao: { fraction: 0.24, aim: [4.5, 28.2, -0.19] },   // narrow waist and open channel
  ouxiang: { back: 2, aim: [-25.2, -35, 0.085] },         // on the bamboo bridge, before the landing
};
function stopAt(id, index) {
  const {back = 0, fraction = 1, aim} = views[id] || {};
  return {id, index: index - back, fraction, aim};
}
export const stops = [stopAt('zhengmen', 1), stopAt('cuizhang', 4), stopAt('qinfangting', 22)];
export const lanes = [];
// Arrival knots start a new walk. No paving, distance or collision ray spans a cut.
export const arrivals = new Set();
function transfer(x,z) {
  arrivals.add(route.length);
  route.push([x,z]);
}
function append(...points) {
  const lane = [route.at(-1), ...points];
  lanes.push(lane);
  route.push(...points);
}
function reach(id,...points) {
  append(...points);
  stops.push(stopAt(id, route.length - 1));
}
function visit(id,...points) {
  const start = route.at(-1);
  reach(id,...points);
  route.push(...points.slice(0,-1).reverse(),start);
}
// 西南，竹院、田塍、花架
append([-33,63],[-39,70],[-41,74],[-46,76],[-52,78],[-58,78]);
visit('xiaoxiang',[-58,73],[-58,69],[-56.6,65],[-56.6,61]);
append([-66,78],[-76,75],[-83,66],[-88,53],[-97,46],[-107,46],[-115,45]);
visit('daoxiang',[-116.5,39.3],[-117.8,34.5],[-119.8,26.5],[-121.2,21]);
append([-106,47],[-96,42],[-93,39]);
transfer(-104,-8);
reach('huajing',[-116,-11],[-131,-11],[-133,-14],[-131,-23],[-131,-28],[-130,-34],[-128,-38]);
append([-126,-47],[-123,-58],[-115.03,-66.19]);
visit('liaoting',[-109,-64],[-104,-61],[-97,-60],[-92,-62],[-91,-66]);
reach('zhedai',[-113.38,-70.49],[-110.25,-74.43],[-111,-77.45]);
append([-111.69,-80.44],[-108.53,-84.48],[-107.6,-86.91],[-107.2,-87.95],[-108.7,-87.7],[-112,-87.25]);
visit('hengwu',[-112,-89],[-112,-90.5],[-108,-91.5],[-105,-94],[-105,-101],[-110,-105]);
// 第七十五、七十六回：嘉荫堂歇脚，凸碧赏月，凹晶临水联诗。
transfer(-33,-70);
append([-26,-69]);
visit('jiayin',[-26,-71.6],[-26,-72],[-24.8,-73.2]);
transfer(-45.33,-84.95);
visit('tubi',[-45.91,-86.33],[-47.47,-90.01]);
transfer(-46.44,-61.91);
visit('aojing',[-45.55,-59.04],[-44.67,-56.18],[-42.46,-55.81],[-39.59,-56.7],[-34.82,-58.18]);
append([-44,-68],[-40.4,-70],[-33,-70],[-26,-69]);
// 省亲别墅：从月台外侧绕至后楼，不穿正殿后墙。
// Pause before the last turn to see the upper storeys across the forecourt.
const palaceViews = {
  西配殿: [2, 0.85, 0.15], 含芳阁: [2, 0.81, 0.29], 大观楼: [1, 0.21, 0.53],
  缀锦阁: [2, 0.89, 0.27], 东配殿: [0, 0.47, 0.15],
};
function palace(name, x, z, ...points) {
  append(...points);
  const [back, fraction, pitch] = palaceViews[name];
  stops.push({id:'zhengdian', index:route.length-1-back, fraction, aim:[x,z,pitch], focus:{name,x,z}});
}
palace('西配殿',-21,-102,[-18,-72],[-13,-81],[-9,-90],[-9,-96],[-10,-98],[-12,-101]);
palace('含芳阁',-15,-132,[-8.5,-105.5],[-8.5,-110.5],[-4.75,-115.5],[-4.75,-120.5],[-7,-125],[-7,-132]);
palace('大观楼',10,-138,[-3,-129],[3,-127],[10,-127]);
palace('缀锦阁',35,-132,[17,-127],[23,-129],[27,-132]);
palace('东配殿',41,-102,[27,-125],[24.75,-120.5],[24.75,-115.5],[28.5,-110.5],[28.5,-105.5],[32,-101]);
append([29,-96],[29,-90.5],[25,-90],[20,-90],[17,-93.4],[10,-93.4]);

visit('zhengdian',[10,-97],[10,-105]);
append([7.8,-93.4]);
reach('paifang',[7.8,-90],[8,-87.5],[10,-86],[10,-77]);
append([10,-75],[22,-73],[31,-71],[39.44,-71.5]);
visit('zhuijin',[39.59,-69.27],[39.53,-63.44],[41.91,-61.36],[41.86,-55.53],[45.96,-54.46],[47.69,-55.47]);
// 东北，沿溪上溯、过闸、桃下看书
reach('qinfangzha',[46,-78],[54,-90],[66,-100],[80,-111],[98,-116],[110,-122],[126,-130],[141,-135],[157,-137],[164.65,-134.6],[163,-126.5]);
reach('gongdu',[161.35,-118.4],[156,-113],[151,-107],[148,-106]);
visit('huazhong',[156,-103],[162,-96],[164,-93],[166,-92.6]);
append([139,-104]);
transfer(112,-44);
append([99,-38],[87,-36],[82,-31]);
visit('xingye',[81,-28],[78,-28],[74,-28],[67,-28]);
append([82,-21],[85,-14]);
visit('qiushuang',[90,-14],[99,-14]);
append([85,1],[89,16],[94,29],[98,42],[98,47]);
visit('yihong',[98,50],[98,58],[98,63],[99,71]);
// 返游南岸，绕梅林、过曲桥、循竹桥西返
append([88,46],[75,41],[62,44],[50,46],[42,46]);
visit('longcui',[42,42],[42,36]);
append([34,46],[28,43],[22,29],[19,19],[22,6],[22,0]);
visit('dicui',[22,-2.5],[19,-6],[23,-9],[20,-12.5]);
reach('fengyao',[17,9],[14,22],[12.42,31.73],[4.5,30.6]);
reach('luxue',[-3.42,29.47],[-12,26],[-26,15],[-35,9],[-40,2.9]);
reach('ouxiang',[-32,2.9],[-32,-5],[-35,-8],[-34,-10],[-28,-18],[-21,-24],[-23,-31],[-26,-31.7]);
append([-32.2,-31.7],[-32.2,-36],[-33,-36],[-40,-36],[-43,-30],[-51,-28],[-54,-27],[-63,-21],[-70,-18],[-80,-18]);
visit('liaofeng',[-80,-22],[-80,-29]);
append([-75,-13],[-65,-9]);
transfer(-48,20);
append([-39,35],[-36,47],[-33,63],[-20,64]);
// Return through the same rock cleft and the central doors.
route.push(...approach.reverse());
