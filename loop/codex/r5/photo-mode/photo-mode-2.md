# 修改单 photo-mode-2：出片速度不达标、柳丝和假山发白、水面萤火虫和过亮

## 工作约束（同上一单，重复一遍）
- 工作目录是独立副本 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r5-photo-mode。
- 只允许改：web/src/photo/index.js、tracer.js、convert.js、materials.js、denoise.js、sequence.js、loop/photo.mjs；web/src/main.js 只能动带 `// [photo-hook]` 的接线片段。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs；可以 node --check；不新增依赖、不做运行时下载。
- 最后回复列出改了哪些文件、每处做了什么、自评还差什么。

## 评审实测结果（第 1 单的代码，dev server 5181，无头 Chrome，WebGPU apple metal-3，1 分钟负载 14–17）
代码能跑通、能出图、控制台 0 错误，场景转换和 BVH 都正常（zhengmen_eye：434 网格 / 424 唯一几何 / 53940 实例 / 362 万三角面，BVH 3.2 s）。但：

| 测试 | 结果 |
|---|---|
| zhengmen_eye 1280×720 32 采样 | 180 秒超时，只累积了 3.9 采样（0.023 采样/秒），没出图 |
| zhengmen_eye 320×180 8 采样 | 35 s，p50 123（实时 122），gain 7.34 |
| w_pond_bank 480×270 8 采样 | 61 s，p50 101（实时 99），开阔水面 p50 101 |
| yihong_in 480×270 8 采样 | 64 s，p50 80（实时 73） |

按这个速度 1280×720×128 采样要 1.5 小时以上，离验收的 180 秒差两个数量级。

## 问题与要求（逐条）

### 1. 速度（最高优先级）
看到什么：tracer.js 的 run() 每个 requestAnimationFrame 只调一次 renderSample()，而库默认 frameBudget = 250000 路径步、adaptiveFrameBudget = true、targetFrameTime = 16 ms（见 WebGPUPathTracer.js 1554–1690、API.md frameBudget/adaptiveFrameBudget/targetFrameTime）。1280×720 一个采样约 92 万像素 × 多次反弹 ≈ 数百万路径步，要几十次 renderSample 才完成一个采样；无头 Chrome 在高负载下 rAF 还会被节流。
要改成：离线出片不受显示帧率约束。
建议做法：
- 出片时 adaptiveFrameBudget = false，frameBudget 设为 width×height×4 左右（或按 targetFrameTime 200–400 ms 自适应，二选一，实测后定），一次 renderSample 至少推进一整个采样。
- 循环不要等 rAF：用 `await renderer.backend.device.queue.onSubmittedWorkDone()`（或每 N 次 renderSample 等一次）驱动，保证 GPU 队列不堆积也不空转。只在需要刷新浮层/画布预览时（例如每 0.5 s）把结果画到可见 canvas。
- 加计时：每张图记录 setScene/BVH ms、编译 ms（第一次 renderSample 到第一个 progress rendering 的时间）、纯采样 ms、读回 + 降噪 ms、实际 samplesPerSecond（getSampleCountsAsync）、最终 frameBudget、tracer.frameTime。全部写进 renderStill 返回值，photo.mjs 写进 manifest 并在控制台打印。
- 如果打开上面两项后仍明显慢于 1 采样/秒（1280×720），用计时定位是哪一步，并检查：TSL 程序材质（瓦、铺地、三向投影）是否让每个材质单独编译出很重的分支；纹理图集是否过大（renderTextureAtlas / textureAtlas 的尺寸打印出来）；maxTransparentBounces 12 在柳丝和草丛处的开销。把定位结论写进回复。
- 禁止用降低分辨率、减少采样、renderScale < 1 或 lowResMode 来过线。

### 2. w_pond_bank 左侧垂柳的柳丝发白发灰
看到什么：实时图里柳丝是黄绿色（垂丝颜色约 #8a9a4a 一带），出片里柳丝变成灰白色细线，像枯枝结霜。右侧远处芦苇也变成白色。
要改成：柳丝、芦苇保持实时的色相和明度（允许因真实光照略有差异，但色相必须是黄绿/枯黄，不能是灰白）。
建议做法：检查 willow-strands / reed-leaf / bankSedges 等叶片卡的 color、vertexColors、instanceColor、map 的颜色空间（map.colorSpace 必须保持 SRGBColorSpace），以及实时材质在 onBeforeCompile 里乘上的季节色或 tint uniform 有没有被丢掉；丢了就在 materials.js 里把这个乘数烘进出片材质的 color。另外统计里大量材质 luminance=1，说明你的亮度检查只看了 color 白色乘数，不反映真实底色——请改成「color × map 平均色（可以在烘的时候算一次）」，并把 < 0.02 或 > 0.85 的材质名打印出来。

### 3. 前景假山石块和怡红院左下太湖石发白
看到什么：w_pond_bank 左下的岸石、yihong_in 左下的太湖石在出片里接近纯白（亮度约 200+），实时是中灰带青（约 120–150）。
要改成：石头底色与实时同量级（亮度中位差 ≤ 20），保留顶点色带来的苔色和暗缝。
建议做法：rocks.js 的材质（约 570–690 行）在着色器里用顶点色和若干 uniform 调色，出片替身要把 vertexColors 打开并把实时里的底色乘数带上；不要只用白色 color。

### 4. 水面萤火虫和过亮
看到什么：w_pond_bank 开阔水面布满孤立的白点（8 采样时满屏，来自 HDRI 太阳在低粗糙度水面上的镜面），开阔水面亮度中位 101（验收要 40–70），比实时 92 还亮。
要改成：开阔水面中位 40–70，深色带绿，红栏、藕香榭、岸树的倒影清楚、被波纹打碎成竖向条纹；无萤火虫。
建议做法：
- 按原修改单「出现萤火虫再设到 40」：clampDirect 设 40（或按实测更低），clampIndirect 保持 8。
- 水面底色压到线性 0.02–0.04 的前提下，水面本身亮度主要来自菲涅尔反射天空——人眼 1.6 m、看 30–60 m 外的水面掠射角很大，反射率会很高。请检查：ior 是否真的是 1.33 而不是更高；是否额外加了 specularIntensity/sheen/clearcoat；法线贴图坡度是否让大量法线朝向天顶亮处。可以把 specularIntensity 适当压到 0.6–0.8（物理上水比 F0 0.02 的电介质更暗的观感来自参考画面的暗环境，我们的天空比参考亮），但不要让倒影消失。
- 全局曝光不要因为水面偏亮就整体压暗：验收同时要求整图 p50 与实时差 ≤ 15。

### 5. 曝光增益 7.3 偏大
看到什么：zhengmen_eye gain = 7.34，说明物理光照（HDRI 缩放后的亮度）比实时暗 7 倍，靠后期乘回来。这会把残余噪点一起放大 7 倍，也说明天光/太阳比例可能不对。
要改成：增益落在 0.7–2 之间，主要亮度来自正确缩放的 HDRI（实时 sky.js 怎么把 HDR 缩放到 TIMES[i].sky 和太阳强度 TIMES[i].int，就让出片环境在同等物理量级）。在返回值和 manifest 里记录 gain，超过 2 打印警告。

### 6. 天空是一片平白
看到什么：三张出片的天空都是均匀的灰白（顶部 1/8 亮度中位 177–208），实时有云层层次（约 172–186）。参考 m17 的天空是有层次的薄云阴天。
要改成：背景天空要能看出 HDRI 里的云层和明暗渐变，亮度不要高于实时 15 以上。
建议做法：背景与环境分开：scene.background 可以用同一张 HDRI 但不乘曝光校准外的额外增益；如果 AgX 把天空压平了，检查是不是 background 的强度被 7 倍 gain 推到了肩部。

### 7. 饱和度
看到什么：zhengmen_eye 出片饱和度 0.113（实时 0.132），w_pond_bank 0.161（实时 0.188）。
要改成：与实时同机位饱和度相差 ≤ 0.03，不低于 0.12；manifest 里记录平均饱和度（max-min)/max 的均值。
建议做法：检查 denoise.js 里的简化调色是否在实时 gradePass 之外又额外降了饱和；gain 降下来后天空不再过曝，整体饱和也会回升。

### 8. photo.mjs 健壮性
- `node loop/photo.mjs -h`（或 --help）现在会直接开跑全部机位，请打印用法并退出。
- 第一次加载出片模块时 vite 会因为新优化依赖触发整页重载（vite.log：optimized dependencies changed. reloading），导致 page.evaluate 报 Execution context was destroyed。请在 photoLoad 前后处理：检测到导航就等页面重新就绪再重试一次。
- 超时（180 s）时也要把当前累积结果读回存成 <id>.partial.png 并写进 manifest（标记 timeout），不要两手空空。
- manifest 每张加：saturation、开阔水面区域亮度中位（如果机位配置里能给出水面区域就用，否则 w_pond_bank 固定取画面下 28%、右 65% 区域）、各阶段计时、gain、load1。

### 9. 其他（保持）
- 不要动实时场景；不要让实时模式加载出片代码。
- 降噪：本单允许继续用 5×5 亮度引导双边；如果能从 tracer 拿到反照率/法线（renderAuxBuffer 需要降噪器的话就跳过），在回复里说明拿不到的原因。
