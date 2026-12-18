# 修改单 photo-mode-1：光追出片模式（WebGPUPathTracer）

## 工作约束（先读）
- 工作目录 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r5-photo-mode 是一个独立副本（本地 git 只是快照，供评审 diff）。
- 只允许新建/修改：web/src/photo/index.js、web/src/photo/tracer.js、web/src/photo/convert.js、web/src/photo/materials.js、web/src/photo/denoise.js、web/src/photo/sequence.js、loop/photo.mjs。
- 例外：为了让评审能验收，允许在 web/src/main.js 里加「main.js 接线」一节列出的最小片段，每处用 `// [photo-hook]` 注释标记；main.js 里不得改别的任何东西。最后回复里贴出你在 main.js 加的精确片段。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由评审来做）；可以 node --check 做语法检查，可以读 web/node_modules 下的任何源码。
- 不新增 npm 依赖，不做运行时下载（包括 oidn 权重），不把 research/ 下参考帧拷进 web/。
- 实时模式不得多加载任何出片代码：web/src/photo/* 和 three/webgpu、three-gpu-pathtracer 只能经 main.js 的 import.meta.glob 懒加载链进入。
- 改完在最后回复里列出：改了哪些文件、每处做了什么、材质类别哪些已有等价物哪些还是平均色、自评哪里可能还不够。

## 艺术总监修改单（原样）

目标：给大观园加一个「光追出片模式」。实时游园不变；进入出片模式后，用路径追踪把当前机位累积成有间接光、柔影和真实倒影的静帧，并能沿导览路线输出序列合成视频。对标 research/ref_video/ref2/m17.jpg（水边亭）和 m19.jpg（EEVEE 对 Cycles）。先糙后精：先让一个机位出图，再扩材质。

先读（必须，按实际 API 写，不要凭记忆）：web/node_modules/three-gpu-pathtracer/README.md、src/webgpu/API.md、src/webgpu/WebGPUPathTracer.js、src/webgpu/nodes/PathtracerBVHComputeData.js、src/uniforms/MaterialsTexture.js、src/webgpu/materialGraphs/MaterialGraphBuilder.js；web/node_modules/three-mesh-bvh 的 README（GenerateMeshBVHWorker）。

已核实的事实（0.0.31）：
- 没有 WebGLPathTracer。入口是 import { WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu'，渲染器是 three/webgpu 的 WebGPURenderer（await renderer.init()）。README：The project requires WebGPU；只支持 MeshStandardMaterial 和 MeshPhysicalMaterial；DirectionalLight 等只在 MIS 下支持。
- 用法：await pathTracer.setScene(scene, camera)；每帧 renderSample()；maxSamples、maxBounces、filterGlossyFactor、clampDirect、clampIndirect（默认 10）、renderScale、stableNoise、pause；updateCamera/updateMaterials/updateEnvironment/reset；事件 progress（stage building/compiling/rendering/denoising，带 samples）和 complete；getSampleCountsAsync；renderTo(target,{output:'beauty'|'accumulated'})；renderAuxBuffer；setBVHWorker。
- InstancedMesh 原生支持（按实例取 getMatrixAt 和 instanceColor）；alphaTest 与全透明面会被光线跳过；TSL 节点材质的 colorNode 等可被追踪，但屏幕空间导数为 0、拿不到自定义 attribute 和 instanceIndex、顶点阶段节点被忽略。
- OIDNDenoiser 需要另装 oidn-webgpu 和权重文件，属于新依赖，本轮不用。

架构（全部在 web/src/photo/ 下，动态加载，不进主包）：
1. index.js：导出 async enter(ctx, opts)、exit()、renderStill(opts)、状态查询。ctx 由 main.js 传入（见 main.js 接线）。enter 时调用 ctx.setPaused(true) 冻结实时循环、风动和动画（floraUniforms.uTime 停住），隐藏实时画布，新建一块 canvas 和 WebGPURenderer。界面：一条浮层显示阶段、已采样数/目标、已用时间、每秒采样；控件：目标采样（默认 128，可选 32/64/128/256/512）、分辨率（跟随窗口、1280×720、1920×1080）、保存 PNG、返回游园。navigator.gpu 不存在时显示明确的中文提示并退出，不要静默回退。
2. convert.js：从实时 scene 生成一份出片场景，不改动实时场景。遍历可见 Mesh/InstancedMesh：共享 BufferGeometry（不复制顶点），新建 Mesh/InstancedMesh 指向同一几何和 instanceMatrix/instanceColor，材质换成 materials.js 给的出片材质。跳过：天空穹顶、雨雪粒子、Points、Line、Sprite、水面反射辅助物、人物名牌、UI 辅助。裁剪：保留相机视锥外扩 20% 内、距离 ≤ R 的物体，另保留相机后方 60 m 内的物体（给反射和反弹）；R 人眼机位 260 m、相机高于 20 m 时 520 m；墙外 backdrop 只留视锥内的。打印并返回统计：网格数、唯一几何数、实例数、三角面、BVH 构建耗时。BVH 用 setBVHWorker(GenerateMeshBVHWorker)。
3. 草（grass.js 用 gl_InstanceID 在着色器里算位置，没有 instanceMatrix）：在 CPU 上按同一套规则或一套近似规则，把相机 40 m 内的草丛展开成带 instanceMatrix 的 InstancedMesh，40 m 外不放草，靠地面材质。数量上限 6 万丛。
4. materials.js：出片材质工厂，按实时材质对象缓存（同一个实时材质只生成一个出片材质）。分步做，每步都能出图：
   a. 通用：把实时材质的 color、map、normalMap、roughnessMap、metalnessMap、roughness、metalness、emissive、emissiveMap、emissiveIntensity、alphaTest、side、transparent、opacity 复制到新的 MeshStandardMaterial；ShaderMaterial 一律按类别给替身，不许出现纯黑或纯白材质。
   b. 五类程序着色的等价物（现在全写在 onBeforeCompile 里，光追看不到）：灰瓦（arch.js:158–221）、铺地（pbr.js:448–535）、粉墙/青砖/虎皮石三向贴图（pbr.js triplanarPBR）、假山（rocks.js:570–690，顶点色要保留）、漆面做旧（arch.js lacquerWeather）。两条路线任选，先验证再定：路线一用 TSL 写 colorNode/roughnessNode（世界坐标三向投影加噪声，注意导数为 0、不能用自定义 attribute）；路线二用现有 WebGLRenderer 把程序色烘成可平铺的贴图（1024 或 2048，按材质缓存）。先在 zhengmen_eye 一个机位验证瓦面和铺地有垄线和拼缝，再推广。地表（terrain.js ShaderMaterial）：烘一张全园正射反照率贴图（4096，从正上方用实时渲染器关掉光照和阴影拍，或直接按着色器规则生成），作为地面 MeshStandardMaterial 的 map，roughness 1。
   c. 水：MeshPhysicalMaterial，底色取 TIMES[timeIdx].water 两色的平均再压到线性 0.02–0.04（白天约 #1c2a22），roughness 0.04–0.07，metalness 0，ior 1.33，不透明；法线用一张程序生成的可平铺波纹法线贴图（两层不同尺度叠加，世界尺度约 1.5 m 和 6 m，强度使坡度约 0.03–0.06）。倒影必须来自路径追踪本身。
   d. 叶片卡：MeshStandardMaterial，map 加 alphaTest 0.4，DoubleSide，roughness 0.8；颜色用实时材质的底色（含季节着色的平均值）。荷叶、竹叶同理。
   e. 灯笼与窗光：emissive 强度按时辰折算，暮和夜要能照亮周围（库对自发光三角形有采样）。
5. 光照与天空：环境用现有 HDRI（web/public/hdri/*_1k.hdr，按 TIMES[timeIdx].hdri 选，朝向与实时一致）。太阳二选一并在返回说明里写明选了哪种：用未裁掉太阳的 HDR 作环境（自然软影），或沿用 sky.js 裁掉太阳的环境加 DirectionalLight（查 LightsInfoUniformStruct 看平行光有没有角半径，没有就用第一种）。背景用同一张天空（scene.background），薄霾：可用库的 FogVolumeNodeMaterial 做一层很淡的体积雾，或先不做、在返回说明里记为未做。
6. tracer.js：maxBounces 8，maxTransparentBounces 12，filterGlossyFactor 0.5，clampIndirect 8，clampDirect 0 起、出现萤火虫再设到 40；stableNoise true；色调映射 AgX（renderer.toneMapping = AgXToneMapping），曝光从 ctx.exposure() 取实时值再乘一个校准系数，使同机位出片的亮度中位与实时截图相差 ≤ 15。
7. denoise.js：不引入 oidn-webgpu。达到目标采样后做一次联合双边滤波（à-trous 3 级，用 renderAuxBuffer 的反照率和法线作引导；拿不到引导缓冲就退化为按亮度加权的 5×5 双边滤波），强度可调，默认只抹掉残余噪点、不糊掉瓦垄和窗棂。保存 PNG 时可选「原始」「降噪」两张。
8. sequence.js：沿 web/src/gardenRoute.js 的 route 或 guide 的路径，按 24 fps、给定速度生成相机位姿序列；每帧 updateCamera、reset、累积 N 采样、导出。
9. window.__dgy.photo = { enter, exit, renderStill({samples,width,height,denoise}) 返回 PNG 的 dataURL 或 Blob, state() }，供脚本调用。?photo=1 时页面加载完成后自动 enter；&samples=、&size= 可覆盖默认值。

loop/photo.mjs（playwright，沿用 loop/run.mjs 的机位解析和 loop/config.json）：
- node loop/photo.mjs [--url U] --only id1,id2 --samples N --size 1280x720 → loop/photo/<stamp>/<id>.png 与 manifest.json（每张：采样数、总耗时、BVH 构建耗时、三角面、亮度 p5/p50/p95、是否降噪）。
- --path <名> [--fps 24] [--seconds S] [--samples N] [--size 960x540]：按帧输出到 loop/photo/<stamp>/frames/，再用 ffmpeg（/opt/homebrew/bin/ffmpeg）合成 mp4，合成成功后删除帧目录。默认先 960×540、16 采样预览。
- 浏览器启动参数要让无头 Chrome 有 WebGPU：channel 'chrome'，args 加 --enable-unsafe-webgpu、--use-angle=metal、--enable-gpu、--ignore-gpu-blocklist；启动后先检查 navigator.gpu 和 adapter，没有就报错退出并提示改用有头模式（--headed）。
- 资源护栏写进脚本：开始前磁盘剩余 < 15 GB 则退出；loop/photo/ 只保留最近 2 个 stamp。

## main.js 接线（只为验收，加在副本 main.js，标 // [photo-hook]）
1. 懒加载（文件不存在时也不能让 vite 报错）：const photoMods = import.meta.glob('./photo/index.js'); const loadPhoto = () => photoMods['./photo/index.js']?.();
2. 上下文：const photoCtx = { scene, camera, renderer, TIMES, get timeIdx(){ return timeIdx; }, exposure: () => renderer.toneMappingExposure, floraUniforms, setPaused(v){ photoPaused = v; }, sunDir: () => sunDir.clone(), hdriId: () => HDRI[TIMES[timeIdx].hdri], onExit(){ photoPaused = false; } };（如果出片需要更多实时状态，例如 water、gradePass 的 uniform 值、季节，加 getter 进 photoCtx，并在回复里写明。）
3. 主循环 animate 开头：if (photoPaused) return;（暂停期间不推进 uTime、不渲染、不拍倒影）。
4. 入口：if (query.get('photo') === '1') 在加载完成（#loading 隐藏、skyReady 完成，见 main.js:1785）后 const m = await loadPhoto(); if (m) await m.enter(photoCtx, { samples: +query.get('samples') || 128, size: query.get('size') }); P 面板（togglePhoto 打开的 lens 面板，main.js:1619）里加一个按钮「光追出片」，点击同样调用。模块缺失时按钮隐藏。
5. window.__dgy（main.js:1809）加 get photo(){ return photoApi; }，photoApi 在 enter 后由模块返回值赋值（renderStill 等在 enter 之前也应能用：建议 __dgy.photoLoad = async () => (photoApi = await loadPhoto()) 这样脚本可以先加载再 enter）。
6. 不进入出片模式时不得触发 './photo/index.js' 的网络请求。

## 评审补充（看了现状截图与环境后的具体要求）
环境已验证：本机 playwright 无头 Chrome（channel 'chrome' + 上面四个参数）有 WebGPU，adapter = apple metal-3，maxStorageBufferBindingSize 4 GB。机器 1 分钟负载常在 6–7，每张图预算 180 秒（含 BVH）要靠裁剪和实例化，不要靠降采样。

实时基线（同机位，1440×900，亮度 p5/p50/p95）：w_pond_bank 35/99/200；zhengmen_eye 25/122/195；yihong_in 18/73/194；dusk 17/51/160。出片同机位 p50 相差 ≤ 15。注意实时链路在 AgX 输出后还有 gradePass（main.js 约 1290–1371：分区饱和、对比、暗部 toe、暖偏、暗角）；出片要在最终 8 位输出前做一个等价的简化调色（至少饱和度、对比、toe、暗角，读实时 gradePass 的 uniform 当前值），否则色调对不上。可在 denoise.js 的后处理里一并做（CPU 或 WebGPU 都可）。

各机位现状问题与出片必须改善的点：
1. w_pond_bank（池岸望藕香榭，walk 人眼 1.62 m）：实时水面是奶青色平板（p50 约 100），红栏倒影像贴上去的。出片：开阔水面亮度中位 40–70，深色带绿，红栏、藕香榭、岸树倒影来自追踪且被两层波纹法线打碎成竖向拉长的条纹（参考 m17 下半部分）。垂柳是细丝（alphaTest 卡片），左侧柳丝和右侧荷叶不能变成实心色块或消失。
2. zhengmen_eye（正门人眼 2.6 m）：实时瓦面是均匀的灰管波纹（像铁皮），檐下和门洞里一律平灰，石狮投影是硬边。出片：瓦面要有板瓦沟、筒瓦垄的明暗交替（来自程序瓦等价物 + 追踪的自阴影），檐下由地面反光照亮、越往里越暗；柱脚、台基根、石狮底座有接触阴影；铺地石板有拼缝和色差（铺地等价物）；两只灯笼在白天不要发出刺眼白光。
3. yihong_in（怡红院院内 3 m）：实时廊下几乎全黑一片（p50 73），柱子和窗棂难以分辨；海棠是粉色团块。出片：廊下、窗棂、挂灯都应在间接光下可读，但仍明显暗于院心；红柱是暗红不发亮；海棠花卡用 alphaTest，有透光感。
4. dusk（暮色全景，相机 60 m 高 → R = 520 m）：这是航拍，物体多，必须靠裁剪和实例化在预算内完成。出片：天空暖色从 HDRI 来，水面倒出暖色天光，各院灯笼和窗光以自发光照亮周围的地面和墙（暮的 emissive 强度要够在路径追踪里看得见光晕落在地上），远山远林保留。
5. 所有机位：不得出现纯黑或纯白材质块（ShaderMaterial 替身、丢贴图、法线翻转都会造成纯黑——请在 convert 里统计每个出片材质的 color 亮度，低于 0.02 或高于 0.95 的打印警告）；不得缺建筑、地面、树；不得出现萤火虫。

工程要求：
- convert 的统计（网格数、唯一几何数、实例数、三角面、BVH 构建毫秒、裁掉多少）通过 state() 和 renderStill 的返回值给出，photo.mjs 写进 manifest。
- photo.mjs 在 manifest 里记录 uptime 1 分钟负载；> 4 时只记录不判失败。
- 机位解析请直接复用 run.mjs 的做法（看它怎么用 spot/walk/pos/target/time 设相机和时辰），可以把公共函数复制进 photo.mjs（不要改 run.mjs）。
- renderStill 要能在无头里被 page.evaluate 调用并返回 PNG dataURL（或分块返回），photo.mjs 落盘。另外请返回 raw（未降噪）与 denoised 两张。
- 所有异常都要冒泡成明确错误信息（photo.mjs 打印并写入 manifest.errors），不要吞掉。
