已完成 `photo-mode-1` 的代码实现，修改范围限定在允许的 8 个文件内。

**验证结果**：全部文件通过 `node --check`，`git diff --check` 通过。未启动 dev server，未运行截图脚本，未新增依赖，未提交 Git。

按照工作约束，本轮没有实际渲染验收。画质、WebGPU 内核编译、亮度偏差和 180 秒预算仍需评审实测。

## 一、文件变更

| 文件 | 实现内容 |
|---|---|
| `web/src/photo/index.js` | 模式生命周期、暂停与恢复、进度浮层、采样与分辨率选择、PNG 保存、脚本 API |
| `web/src/photo/tracer.js` | WebGPURenderer、WebGPUPathTracer、BVH worker、HDRI、渐进采样、浮点结果读取 |
| `web/src/photo/convert.js` | 场景转换、视锥及距离裁剪、实例裁剪、屋顶细节选择、CPU 草丛、统计 |
| `web/src/photo/materials.js` | 材质缓存、五类程序材质、地表烘焙、水面、植被、灯光、远景替身 |
| `web/src/photo/denoise.js` | 亮度引导双边滤波、AgX、曝光校准、简化调色、亮度分位、双版本 PNG |
| `web/src/photo/sequence.js` | 导览路线采样、速度与帧率控制、站点起拍、路线转场 |
| `loop/photo.mjs` | Playwright 出片、机位解析、WebGPU 检查、资源护栏、manifest、ffmpeg 合成 |
| `web/src/main.js` | 最小懒加载接线、暂停、入口按钮、URL 自动进入、公开 API |

## 二、材质完成情况

| 类别 | 当前实现 | 完成程度 |
|---|---|---|
| 灰瓦 | 保留原贴图、法线和屋顶几何，TSL 增加瓦垄、搭接及色差 | 程序近似 |
| 铺地 | 世界坐标错缝、板块色差、接缝明暗 | 程序近似 |
| 粉墙、青砖、虎皮石 | 现有扫描贴图加世界坐标三向投影 | 程序近似 |
| 假山 | 保留顶点色，增加岩层、颗粒和苔色变化 | 程序近似 |
| 漆面 | 保留木纹与法线，增加底部做旧和粗糙度变化 | 程序近似 |
| 地表 | 4096² 正射烘焙现有地表着色器反照率 | 已实现 |
| 水面 | Physical 材质、IOR 1.33、双尺度波纹法线、追踪倒影 | 已实现 |
| 柳丝、花卡、竹叶、荷叶 | 保留贴图、顶点色和已有季节状态，调整 alphaTest 与双面属性 | 已实现 |
| 灯笼、窗光 | 按时辰调整自发光，窗光使用原纹理调制 | 已实现，强度待校准 |
| 草丛 | 40 m 内确定性生成，结合地形、园路、铺地和遮挡筛选 | CPU 近似 |
| 远山、远林 | 程序轮廓透明遮罩及分类底色 | 近似替身 |
| 其他 ShaderMaterial | 优先读取颜色和可用贴图，缺失时使用分类平均色 | 平均色替身 |

**太阳方案**采用保留太阳亮部的 HDRI，按 `sky.js` 的方位和天空测光方式处理，由路径追踪产生阴影和倒影。未加入体积薄霾。

降噪采用允许的 **5×5 亮度引导双边滤波**。本地 0.0.31 的 `renderAuxBuffer()` 需要已挂接并启用辅助缓冲的降噪器，本轮未引入 OIDN，也未实现三级联合 à-trous。

## 三、验收入口

页面自动出片：

```text
?photo=1&samples=128&size=1280x720
```

也可以按 P，点击「光追出片」。

脚本调用：

```js
const photo = await window.__dgy.photoLoad();

const result = await photo.renderStill({
  samples: 128,
  width: 1280,
  height: 720,
  denoise: true
});

console.log(result.stats, result.p5, result.p50, result.p95);
console.log(result.raw, result.denoised);

await photo.exit();
```

四个重点机位：

```bash
node loop/photo.mjs \
  --only w_pond_bank,zhengmen_eye,yihong_in,dusk \
  --samples 128 \
  --size 1280x720
```

导览预览：

```bash
node loop/photo.mjs \
  --path route \
  --fps 24 \
  --seconds 5 \
  --samples 16 \
  --size 960x540
```

静帧输出包含 `<id>.png`、`<id>.raw.png` 和 `manifest.json`。序列成功合成 `route.mp4` 后删除帧目录。

## 四、main.js 精确接线片段

### 1. 补充现有 flora 导入

```js
import { buildFlora, setSeason, floraUniforms } from './flora.js'; // [photo-hook]
```

### 2. 在 `togglePhoto()` 后添加

```js
// [photo-hook]
let photoPaused = false, photoApi;
const photoMods = import.meta.glob('./photo/index.js');
const loadPhoto = () => photoMods['./photo/index.js']?.();
const photoCtx = {
  scene, camera, renderer, TIMES, get timeIdx(){ return timeIdx; },
  exposure: () => renderer.toneMappingExposure, floraUniforms,
  setPaused(v){ photoPaused = v; }, sunDir: () => sunDir.clone(),
  hdriId: () => HDRI[TIMES[timeIdx].hdri], onExit(){ photoPaused = false; },
  get grade(){ return gradePass.uniforms; }, get median(){ return frameStats().p50; },
  backdrop, walkMap, get rain(){ return rain; }, get snowfall(){ return snowfall; }
};
async function photoLoad() {
  const m = await loadPhoto();
  if (m) photoApi = m.bindPhoto(photoCtx);
  return photoApi;
}
if (photoMods['./photo/index.js']) {
  const button = document.createElement('button');
  button.className = 'btn primary';
  button.textContent = '光追出片';
  button.onclick = async () => (await photoLoad()).enter();
  lens.append(button);
}
if (query.get('photo') === '1') {
  const observer = new MutationObserver(async () => {
    if (!$('loading').hidden) return;
    observer.disconnect();
    await skyReady;
    const m = await loadPhoto();
    if (m) photoApi = await m.enter(photoCtx, { samples: +query.get('samples') || 128, size: query.get('size') });
  });
  observer.observe($('loading'), { attributes: true, attributeFilter: ['hidden'] });
}
```

额外传入了 `grade`、`median`、`backdrop`、`walkMap`、`rain`、`snowfall`，用于调色、曝光测量、裁剪、导览和天气粒子排除。

### 3. `tick()` 开头添加

```js
  if (photoPaused) { requestAnimationFrame(tick); return; } // [photo-hook]
```

实际主循环采用自行调度的 `tick()`，暂停期间保留 RAF 调度，以保证退出后能够恢复。

### 4. `window.__dgy` 对象开头添加

```js
  get photo(){ return photoApi; }, photoLoad, // [photo-hook]
```

原有对象成员全部保留。

## 五、自评与待验收风险

- **画质尚未实测。** 五类程序材质已经有追踪侧近似实现，瓦垄、拼缝、柳丝覆盖率和灯光照明效果需要看实际截图。
- **曝光校准尚未验证。** 已按实时画面 p50 搜索校准系数，序列锁定曝光，尚不能确认四个机位均满足 ±15，也不能确认水面中位亮度达到 40–70。
- **性能尚未验证。** 暮色航拍的 BVH、纹理图集、TSL 编译和 GPU 内存占用是主要风险。
- **场景隔离有一项必要处理。** BVH worker 会重排索引，因此共享原始顶点属性，另外创建独立索引和几何容器，保护实时场景。
- **长序列可能出现细节切换。** 实时植被已有机位相关的实例压缩，序列大幅转向或移动时会刷新场景快照，细节连续性仍需检查。
- 薄霾、完整实时着色器等价效果、法线与反照率联合降噪尚未完成。

建议评审优先检查 `zhengmen_eye` 的瓦面与铺地，再检查 `w_pond_bank` 的水色、柳丝和真实倒影。