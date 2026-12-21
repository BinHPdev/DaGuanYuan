# 修改单 tone-water-1（工作包：一套曝光与调色 / 深色有倒影的水 / 去掉草地砖纹 / 35 mm 与贴水机位 / 出片模式接线）

## 工作约束（必须遵守）
- 工作目录是一个独立副本：/private/tmp/claude-501/s/495321936818/scratchpad/dgy/r5-tone-water（Three.js 0.187 + vite，代码在 web/src/*.js）。
- 只允许修改这 5 个文件：web/src/main.js、web/src/water.js、web/src/terrain.js、web/src/grass.js、loop/config.json。其他文件一律不动（不要新建 web/src/photo/ 目录，photo 模块不在本包）。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由评审来做）。可以 `node --check` 做语法检查。
- 地表着色器采样器已满 16 个，禁止再加采样器。
- 禁止：任何以 camera.position.y、俯角、视点 id 为输入的曝光、曲线、雾距、饱和度或颜色变化；改 TIMES 里非白天时辰（暮、雪、雨、夜、元宵）的参数；用降低草密度或水面分辨率换帧率。
- 改完在最后回复里列出：改了哪些文件、每处做了什么（带行号）、自评哪里可能还不够；以及 C1 的开关对照结论你无法截图验证的话写明「待评审截图确认」并告诉我怎么开关（比如一个 URL 参数或 __dgy 上的开关）。

## 评审看现状截图（before，白天）测到的数
- w_pond_bank（池岸望藕香榭，人眼高度）：开阔水面中位 #56645b、亮度 95、标准差 8.7 —— 奶青色平板，像玻璃，目标亮度 45–65、标准差 ≥ 12。红栏倒影过于完整清晰、像镜面复制，没有被波纹打碎；水色发青绿。
- ouxiang（藕香榭俯视）：水面中位 #607369、亮度 108，整片青绿奶色，几乎看不到平台与曲桥的倒影；目标不亮于 #4a5a4e、倒影可指认。
- qinfangzha（沁芳闸斜俯视）：两岸草地布满成行成列的深绿短条（像砖墙），这是 grass far 档贴片的格点排布；水面是均匀青绿平板。
- overview：湖面中位 #677c71（亮度 117），溪流中位 #595f49（亮度 90）；整体发灰发青。
- w_road_tree（人眼树下）：草地中位 #3a4028，亮度 60，太暗太脏；树脚没有裸土圈。目标 #46512f–#566138 且 p50 ≥ 78。
- 参考片（圆明园复原 y08–y11, m17）：水是暗而深的墨绿灰，远处反射天空发灰亮、近处透出深色，倒影被细波横向打碎成碎条；荷叶成片；阴天柔光。

## 艺术总监修改单（原文）
目标：整座园子只有一套曝光和一套颜色；水从奶青色平板变成参考片那种暗而深、带碎倒影的水；斜俯视的草地不再有砖墙条纹；镜头改成 35 mm 并补贴水低机位。另外按 main_js_hooks 给 photo-mode 接线。

A. 曝光与调色（main.js）
1. main.js:1729–1738：删除 toneMappingExposure 里的 (1 + 0.52*dayAerial + 0.42*midHeight)；曝光只由 weather.exp 和室内适应决定。scene.fog.far 不再乘 (1−0.94*aerial)。uAerial、uDayAerial、uGrassChroma 的高度输入全部去掉（uniform 可删或恒为 0）。
2. main.js:1278–1296 dayKnots：换成一条单调、斜率连续的曲线（AgX 之后只加一个温和的 S：暗部 toe 抬到使 p5 落在 30–45，肩部不动），不再有按高度混合的第二列，也不许出现斜率在相邻节点间跳变超过 0.25 的折线。
3. 白天 weather.exp 在 1.10 的 ±8% 内调；TIMES 里暮、雪、雨、夜、元宵的参数不动。
4. main.js:948：步行 camera.fov 46 → 40（35 mm 全画幅竖直视场约 38°，留 2° 给行走舒适），其他模式保持 38。【评审补充：main.js:890 和 :918 也写了 camera.fov = 46，一并改成 40；镜头模式 :1608 的焦距换算不动】
5. main.js:1232 合成目标多重采样 2 → 4（植被包依赖它消除树冠锯齿）。（评审会测帧率，掉帧过多会让你改回 2。）
6. main.js:194/199 dayMirror 填充色 #aab4c0 改为按当前天空地平线色乘 0.55，避免空像素反射亮天。
7. main.js:1500–1514：相机高于 28 m 时倒影里保留建筑、桥和乔木（可隐藏草和灌木）；夜景高机位倒影每 2 秒重拍一次。（这是性能分档，不算颜色分支，允许。）

B. 水（water.js）
1. :398–403 去掉写死的 lake 常量对 base 的覆盖，恢复 :375–387 按水深的河床/浅水/深水混合；深水色取 TIMES 的 water 两色（白天 #1c2a22、#34483c），浅水 0–0.6 m 透出河床并偏暖褐。
2. :448 菲涅尔用 Schlick（F0=0.02），不设 0.34/0.68 的下限或上限抬升；掠射角自然变亮即可。:458 去掉 refl ≤ 0.35 的截断，改为乘 0.85。
3. :353 slopeLimit 0.046 → 0.085，:351 远处衰减 0.2 → 0.5；加一层 4–9 m 尺度的缓慢起伏，使开阔水面亮度标准差达到 12–22。
4. :485–488 岸荫宽度取 min(1.2 m, 0.3×该处水面半宽)，shoreTint 不低于 (0.012,0.022,0.015)，不依赖相机高度；水线处在岸石和岸坡上留 20–30 cm 湿暗带（terrain.js 岸坡着色里做，亮度 −25%）。
5. :496–499 lanes 幅度 0.98 → ≤ 0.20，并乘到岸距离的遮罩使其不贴岸成带；:452 反射射线不再压平。
6. 所有 uDayAerial 相关分支删除。
目标数值（人眼高度，白天）：w_pond_bank 开阔水面中位 #2c382f–#3e4c40（亮度 45–65），标准差 ≥ 12；红栏和藕香榭倒影清晰可辨、被波纹横向打碎；ouxiang 俯视能指出藕香榭平台和曲桥的倒影，水色不亮于 #4a5a4e；overview 里溪流中位亮度不低于湖心的 0.6 倍、不成黑带；zhuijin 没有与物体无关的深色弧带。

C. 草与地表（grass.js、terrain.js）
1. 先做开关对照确认 R5-06：在 qinfangzha 机位关掉 grass.js:21 的 far 档看条纹是否消失。【评审补充：你不能截图，请加一个调试开关 `?grassFar=0`（只读 URL 参数，不影响默认），评审来对照】
2. far 档：位置抖动改为整格范围（0–1 个 pitch）加每丛随机朝向；贴片颜色与同位置地表色的亮度差 ≤ 6%；淡出从 22 m 到 34 m 渐变（用抖动透明，不要 2 m 内硬切）；相机俯角大于 35° 时该档整体淡到 0（这是几何 LOD 不是调色，允许）。
3. terrain.js:262–298、:831–836 与 grass.js:254、:330–332：草、土、苔颜色不再按相机高度混合，所有高度同一套；人眼高度草地中位 #46512f–#566138（现在 #3a4028 太暗），overview 同一片草 #4d5a36–#5e6b42，两机位逐通道差 ≤ 14。乔木树脚 1.5–2.5 m 内是裸土加落叶（plan_v3 4.4），路缘和石根有 0.3–0.6 m 的土带。
4. grass.js:33 枯黄叶从每 9 根固定 1 根改成成片分布（噪声控制，占比 3–10% 不等），草高按 2–5 m 尺度噪声 ±35% 变化。
5. terrain.js:840–858 墙外田块：相邻田块交界用 1.5–3 m 被噪声扭过的过渡，亮度差 ≤ 18，饱和度 ≤ 0.22。
6. 地表着色器采样器已满 16 个，禁止再加。

D. 机位（loop/config.json）
loop/run.mjs 的规则：`walk:true` 的机位 pos[1] 是离地眼高、并会贴地搜索落点；没有 walk、给了 pos/target 的机位走 orbit 模式、坐标是绝对世界坐标（fov 38）。贴水机位请用后者。
1. 删除重复的 w_pond_bank_walk（与 w_pond_bank 完全相同）。
2. 新增 4 个贴水低机位（相机高出水面 0.5–0.9 m，写死 pos/target，不用 walk 相对高度；坐标按实际岸线和水位微调，保证相机不在岸石里；请在 water.js / layout 数据里查到水面 y 和岸线后再定）：lo_ouxiang（约 [-4,水位+0.6,-20] 望 [-26,2.5,-36]，前景要有荷叶）、lo_dicui（约 [6,水位+0.6,-2] 望 [20,2.5,-16]）、lo_qinfang（沁芳亭下游水面望亭与桥，对标 y09 的低机位望桥）、lo_bank（岸石与柳的近景，对标 y08）。再加 neian_view [10,2.2,-50]→[10,8,-116]（plan_v3 6.1，池面看牌坊殿楼）。若 orbit 模式会把相机抬高或限制俯仰（检查 flyTo / OrbitControls 的 minDistance、maxPolarAngle、地面钳制），请保证这些机位的 pos 原样生效。
3. _exposure 说明改回 LOOK.md 的四个数（p5≥40 / p50 110–140 / p95≤235、平均饱和度 0.20–0.26），不再单列放宽值。

E. 给 photo-mode 接线（main.js）。photo 模块在本副本里不存在，必须用 import.meta.glob 保证不报错、按钮隐藏：
1. `const photoMods = import.meta.glob('./photo/index.js'); const loadPhoto = () => photoMods['./photo/index.js']?.();`
2. `let photoPaused = false, photoApi = null; const photoCtx = { scene, camera, renderer, TIMES, get timeIdx(){ return timeIdx; }, exposure: () => renderer.toneMappingExposure, floraUniforms, setPaused(v){ photoPaused = v; }, sunDir: () => 当前太阳方向(Vector3 克隆), hdriId: () => HDRI[TIMES[timeIdx].hdri], onExit(){ photoPaused = false; } };`（floraUniforms / HDRI / 太阳方向请按 main.js 里实际存在的名字接；若名字不同，用实际变量并在回复里写明）
3. animate 循环开头 `if (photoPaused) return;`（注意仍要保留 requestAnimationFrame 调度的方式不被打断——若 animate 用 setAnimationLoop 则直接 return 即可）
4. `?photo=1` 时在加载完成后 `const m = await loadPhoto(); if (m) photoApi = await m.enter(photoCtx, { samples: +query.get('samples') || 128, size: query.get('size') });`。P 面板（质量/设置面板）加「光追出片」按钮调用同一入口；`!photoMods['./photo/index.js']` 时按钮隐藏。注意已有的 `?mode=photo`/togglePhoto 是取景镜头模式，与此无关，别冲突。
5. `window.__dgy` 增加 `get photo(){ return photoApi; }`。
6. 不进入出片模式时不得请求 photo 模块（import.meta.glob 默认就是懒加载，别用 eager）。
请在回复里把 E 的最终精确代码片段原样贴出（评审要转交给 photo-mode 包）。

## 验收（评审会截图测）
代码里搜不到以相机高度或俯角为输入的曝光、调色、雾或颜色分支（grass far 档的俯角淡出与倒影性能分档除外）。zhengmen 屋面中位与 zhengmen_eye 屋面中位亮度差 ≤ 14；zhengdian 广场与 zhengdian_front 广场差 ≤ 14。zhengmen、zhengdian、xiaoxiang、ouxiang：p5 30–48、p50 100–138。overview、overview_n、plan_top：饱和度 0.20–0.28、p50 90–125。dusk、night、雪、雨的 p50 相对现状变化 ≤ 8（现状：dusk 51、night 20、snow_longcui 128、rain_pond 56）。控制台 0 错误，无 texture units 警告，三角形不超过现状 1.05 倍。
