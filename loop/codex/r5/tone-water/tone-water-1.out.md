已完成 `tone-water-1` 的代码修改，仅改动指定的 5 个文件。未提交 Git，未启动 dev server，未运行截图脚本，也未创建 photo 目录。

## 一、修改清单

行号均为修改后的文件行号。

| 文件 | 行号 | 修改内容 |
|---|---:|---|
| `web/src/main.js` | 176、199–200、246–247 | 白天曝光设为 1.16，倒影填充色采用当前天空地平线色 × 0.55。 |
| | 736、867、895、925 | 三处步行 FOV 改为 40°，其他模式保持 38°。放宽 OrbitControls 仰角限制。 |
| | 1209、1253–1307 | 合成目标改为 4× MSAA，白天使用单套连续 Hermite 曲线，删除高度调色分支。 |
| | 1425–1487 | 取消高机位倒影距离限制，保留建筑、桥、乔木及岸石。静止高机位夜景每 2 秒刷新倒影。 |
| | 1721–1724 | 删除高度曝光补偿和动态雾距，曝光只使用天气及室内适应。 |
| | 29、1533–1560、1684–1686、1770–1775、1801 | 完成 photo-mode 懒加载、上下文、暂停、按钮、URL 和调试接口接线。 |
| `web/src/water.js` | 110–179、212–224 | 利用实际岸线距离场估算局部水面半宽，传入岸荫宽度属性。 |
| | 371–388 | 增加约 5.2 m、8.4 m 两层缓慢起伏，远处波纹保留 50%，坡度限制提高至 0.085。 |
| | 390–429 | 恢复河床、浅水、深水混合，删除固定湖色覆盖，引入随波面变化的天空反射。 |
| | 443–507 | 白天使用 Schlick F0=0.02，取消反射截断，反射乘 0.85。增强横向碎波，岸荫最大 1.2 m，风带幅度降至 0.20。 |
| `web/src/terrain.js` | 105–111、238–284 | 调整路缘土带，通过已有贴图 Alpha 通道记录乔木树脚覆盖，无新增地表采样器。 |
| | 287–305、838–845 | 统一草、土、苔分区和颜色，提高草地亮度。 |
| | 426–435、942–972 | 岸石和岸坡使用约 25 cm 湿暗带，暗化系数调整至 25%，补石根土带和树脚落叶。 |
| | 848–871 | 墙外田块采用噪声扭曲、1.5–3 m 渐变和低饱和相近配色。 |
| `web/src/grass.js` | 18–34、173–183 | 增加 far 调试开关，取消固定每九根枯黄一根，远档采用地表乘色混合。 |
| | 199–229、319–323 | 整格位置抖动、随机朝向、22–34 m 抖动淡出，俯角约 25–35° 渐隐。 |
| | 264–275、294、347–370 | 统一草叶配色，树脚退草，草高按 3.6 m 噪声变化 ±35%，枯黄概率按区域变化 3–10%。 |
| `loop/config.json` | 12、601–605 | 恢复 LOOK.md 曝光说明，删除重复机位，新增四个贴水机位和 `neian_view`。 |

## 二、机位核对

水面世界坐标为 **y=0**。使用实际 `layout.json`、地形函数和建筑平整区进行静态计算，五个机位下方河床均为 y=−1.6 m。

| 机位 | pos | target | 估算离岸距离 |
|---|---|---|---:|
| lo_ouxiang | `[-5,0.6,-23]` | `[-26,2.5,-36]` | 15.7 m |
| lo_dicui | `[7.5,0.6,-3]` | `[20,2.5,-16]` | 3.8 m |
| lo_qinfang | `[20,0.72,81]` | `[0,3.2,76]` | 4.0 m |
| lo_bank | `[5,0.65,71]` | `[13.4,2.4,65.4]` | 4.2 m |
| neian_view | `[10,2.2,-50]` | `[10,8,-116]` | >16 m |

全部使用绝对坐标 orbit 模式。实际取景距离均大于 `minDistance=8`，最大仰角约 9.83°，在调整后的控制范围内。

`lo_ouxiang` 朝现有荷塘布置方向取景，`lo_bank` 对准已有的岸柳种植位置。荷叶前景及柳枝遮挡仍需截图检查。

## 三、C1 开关对照

**R5-06 条纹归因结论：待评审截图确认。**

在 `qinfangzha` 机位使用相同画质和时辰对照。

- 默认开启远档草，直接访问原 URL 或加 `?grassFar=1`。
- 关闭远档草，加 `?grassFar=0`。
- 已有其他查询参数时，追加 `&grassFar=0`。

开关在页面加载时读取，切换后需刷新。若该机位实际俯角已经超过 35°，新版远档本身已完全淡出，建议同时用稍低俯角复核归因。

## 四、E 的最终精确代码

以下片段从修改后的 `main.js` 原样摘录。

**依赖与实际变量，29、43、202 行**

```js
import { buildFlora, floraUniforms, setSeason } from './flora.js';
```

```js
import { createSky, HDRI, DUSK_HORIZON } from './sky.js';
```

```js
const sunDir = new THREE.Vector3(0, 1, 0);
```

**模块入口、上下文及设置面板，1533–1560 行**

```js
const photoMods = import.meta.glob('./photo/index.js');
const loadPhoto = () => photoMods['./photo/index.js']?.();
let photoPaused = false, photoApi = null;
const photoCtx = {
  scene, camera, renderer, TIMES,
  get timeIdx(){ return timeIdx; },
  exposure: () => renderer.toneMappingExposure,
  floraUniforms,
  setPaused(v){ photoPaused = v; },
  sunDir: () => sunDir.clone(),
  hdriId: () => HDRI[TIMES[timeIdx].hdri],
  onExit(){ photoPaused = false; }
};
async function enterPrintMode() {
  const m = await loadPhoto();
  if (m) photoApi = await m.enter(photoCtx, {
    samples: +query.get('samples') || 128,
    size: query.get('size')
  });
}
const printButton = document.createElement('button');
printButton.textContent = '光追出片';
printButton.hidden = !photoMods['./photo/index.js'];
printButton.onclick = () => {
  settings.close();
  return enterPrintMode();
};
$('quality').closest('label').after(printButton);
```

**动画循环开头，1684–1686 行**

```js
function tick() {
  requestAnimationFrame(tick);
  if (photoPaused) return;
```

原循环末尾的 `requestAnimationFrame(tick)` 已移至开头，暂停期间保留调度。

**加载完成后的 URL 入口，1770–1775 行**

```js
  Promise.resolve(skyReady).catch(() => {}).then(async () => {
    const l = $('loading');
    l.style.opacity = 0;
    setTimeout(() => (l.hidden = true), 700);
    if (query.get('photo') === '1') await enterPrintMode();
  });
```

**调试接口，1800–1801 行**

```js
window.__dgy = {
  get photo(){ return photoApi; },
```

现有 `?mode=photo`、`togglePhoto` 和焦距换算保持独立。新模块入口为 `?photo=1&samples=128&size=4k`，模块不存在时按钮隐藏。

## 五、验证与自评

**已通过静态检查**

- 四个 JS 文件均通过 `node --check`。
- `config.json` 解析成功，新增机位坐标、距离和仰角检查通过。
- `git diff --check` 通过，改动范围仅为指定五个文件。
- 非白天 `TIMES` 参数与原版逐字一致。
- 白天 Hermite 曲线逐段抽样导数范围约为 0.898–1.240，保持单调。
- 已删除 `uAerial`、`uDayAerial`、`uGrassChroma` 及相关高度补偿。
- photo 入口模拟测试通过，覆盖模块缺失、懒加载、参数传递及暂停恢复。

**可能仍需调整的地方**

1. 水面目标亮度、标准差和俯视倒影辨识度尚未实测。尤其 Schlick 在大俯角下反射较弱，`ouxiang` 是重点复核机位。
2. 草地亮度、树脚裸土范围及远档叠加后的实际亮度差需要截图测量。
3. 4× MSAA 和高机位完整倒影可能增加 GPU 开销，帧率及三角形预算尚未验证。草实例预算和水面分辨率均未降低。
4. 尚未进行浏览器 GLSL 编译、控制台、纹理单元和真实 photo 模块联调。日夜亮度分位数及其他视觉验收项均待评审实测。