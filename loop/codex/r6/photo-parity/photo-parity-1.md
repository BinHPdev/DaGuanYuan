# 出片模式修改单 photo-parity-1

## 工作约束（先读）
- 工作目录 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r6-photo-parity 是一个独立副本（本地 git 只是快照，禁止 git commit）。
- 只允许修改这些文件：web/src/photo/index.js、web/src/photo/tracer.js、web/src/photo/convert.js、web/src/photo/materials.js、web/src/photo/denoise.js、web/src/photo/sequence.js、loop/photo.mjs、.gitignore。可以在 web/src/photo/ 下新建模块文件（如 bake.js、water.js），但不得改 web/src/photo 之外的任何运行时文件（main.js、water.js、materials 等实时端文件都不许动）；photo 模块可以 import 实时端模块读取函数/常量，但不能让实时加载路径（不带 ?photo=1）请求 photo 模块或 three/webgpu。
- 不要启动 dev server，不要跑 loop/*.mjs 截图（截图由监工来做）。可以 node --check 做语法检查、可以读 web/node_modules 里的源码。
- 不得引入新依赖（oidn-webgpu 等都不行）。库接口只用 web/node_modules/three-gpu-pathtracer 0.0.31 实际导出的（WebGPUPathTracer、FogVolumeNodeMaterial 等，从 three-gpu-pathtracer/webgpu 与 three/webgpu），先读 web/node_modules/three-gpu-pathtracer/src/webgpu/API.md 与 WebGPUPathTracer.js / LightsInfoNode.js 确认参数名，不要凭记忆写。
  - 已确认的事实：DirectionalLight 没有半径；`SpotLight.radius` 是光源尺寸（软影）；`RectAreaLight.isCircular` 让面光变圆盘；`FogVolumeNodeMaterial`（density / anisotropy）是均匀参与介质，`tracer.maxFogBounces` 控制雾散射次数；tracer 会累积 aux 缓冲（见 src/webgpu 下 auxiliary 相关的 wgsl 与 compute/UnpackAuxKernel.js），可以拿来做 albedo/normal 引导降噪。
- 改完在最后回复里列出：改了哪些文件、每处做了什么、需要整合者在 main.js 的 photoCtx 补哪些字段（字段名+取值来源，并在本副本里不要改 main.js——改为在 photo 端从 ctx.scene / 可 import 的实时模块里自取；实在取不到才列出来）、自评哪里可能还不够。

## 艺术总监修改单（原样）
目标：让出片在同机位上明显好于实时截图，并排看更接近 research/ref_video/ref2/m17.jpg 与 m19.jpg 的 Cycles 一栏。现状（128 采样 1280x720，每张 21–33 秒）：zhengmen_eye p50 148 对实时 122，yihong_in 78 对 104；yihong_in 地面烧白、硬影、屋面黑白条纹；w_pond_bank 水无倒影、岸石成光滑团、草消失、荷叶过曝；dusk 水面全黑。

1. 曝光：去掉 0.7–2 的硬夹（index.js:143–152 一带与 tracer 内的 gain 计算）。改为在线性域对 32 采样预览求中位，解出使 AgX+同一 grade 后中位等于实时 referenceMedian 的增益，允许 0.25–6；再做高光保护：若 p99 线性值映射后 > 245，则按 p99 回退增益。manifest 记录 rawGain、gain、与实时的 p50 差。
2. 太阳：tracer.js:201 的 DirectionalLight 改成有角半径的光源（库支持则用其 sun/disc 参数，不支持则在 HDR 环境里画一个角直径 2.5–4°、能量守恒的太阳盘并删去平行光），使 5 m 高檐口投在地上的影子半影宽 ≥ 20 cm。阴天/薄霾版本：环境光与直射能量比约 1:1.2，影子可辨但不黑。
3. 材质等价（materials.js）：实时端程序着色的四类必须有出片等价物，烘成贴图或 TSL 节点：瓦面逐片色差与苔斑、铺地拼缝与逐块色差、假山层理孔洞（至少烘 albedo+normal）、草地（至少带噪声的底色，岸上不得裸平面）。删除单独改石材底色的 stoneAlbedo 夹取，改为从实时材质取同一 albedo；荷叶、柳、树冠的反照率与实时一致（现在荷叶过曝）。
4. 水：水面用低粗糙度（0.03–0.06）的电介质或镜面+法线扰动，法线来自与实时相同的波纹函数，颜色吸收给深色水体；能反射场景与天空。dusk 水面要映出天光。
5. 裁剪（convert.js:74–80）：不再按视锥裁；改为按距离保留 radius 内全部实例（俯瞰 520 m、步行 260 m），只对 radius 外或投影面积 < 0.5 px 的剔除。若显存或 BVH 时间不够，降远处树的 LOD 而不是删。manifest 记录保留与剔除数量。
6. 薄霾：加均匀参与介质或后处理的距离雾（与实时 fog 同色同密度），让 200 m 外有空气透视。
7. 降噪：5×5 亮度双边之外加 albedo/normal 引导（à-trous 3 级），平坦面无颗粒、瓦垄与砖缝不糊。
8. .gitignore 加 loop/photo/；photo.mjs 结束时打印输出目录，并支持 --keep 0 自动清理帧目录。
9. 库接口只用 web/node_modules/three-gpu-pathtracer 0.0.31 实际导出的（WebGPUPathTracer，three/webgpu），先读其 README 与源码确认参数名，不要凭记忆写。

禁止：改 web/src/photo 之外的运行时文件；让实时加载路径请求 photo 模块；靠降低分辨率或采样数过验收；引入 oidn-webgpu 等新依赖。

## 监工看现状截图后补充的具体问题（before：128 采样 1280x720，与实时同机位并排）
实测分位（出片 / 实时，亮度 p5/p50/p95）：
- zhengmen_eye 7/148/191 对 55/122/193（rawGain 0.49 被夹到 0.7 → 过亮）
- yihong_in 9/78/223 对 43/106/205（rawGain 3.59 被夹到 2 → 过暗，同时受光地面 ~225 接近烧白）
- roof_close 31/117/168 对 73/109/137；rock_close 3/105/165 对 43/102/142；lo_qinfang p5=4；w_pond_bank p5=18
- 也就是说：几乎每张 p5 都掉到个位数（死黑阴影），说明阴影里缺天光/地面反弹，或者环境光强度太低，不仅仅是增益问题。验收要求 p5 ≥ 12，p50 差 ≤ 15。

逐张：
1. yihong_in：前景受光铺地一片近白（~225）无纹理，影子是刀切边、纯灰黑；屋面每垄是黑白相间的条纹（瓦垄背光面死黑），檐下槛窗/格扇全黑看不到棂格；芭蕉叶饱和绿发亮；海棠是粉色片。要：地面受光 ≤ 210 且能看到石板色差与拼缝；檐下靠地面反弹照亮能看到格扇棂格；屋面是灰瓦而不是斑马纹。
2. zhengmen_eye：整体偏亮发白，铺地拼缝在但每块一样；狮子、台基白得像石膏；门里透出的假山对比过强。要：降到实时 p50 附近，汉白玉不是纯白（受光 ≤ 220），檐口影子带半影。
3. roof_close：瓦面是均匀的塑料灰波纹板，实时端有的逐片色差、苔斑（绿色块）在出片里全没有；台基/阶条石受光面一片无纹理的米白；绿柱发青发亮。要：至少与实时同等的逐片色差与苔斑，台基石有纹理/色差。
4. rock_close：假山上出现大块锯齿状纯黑多边形斑块（像阴影终止线/背面法线错误或法线翻转造成的自遮挡伪影，请查 rocks-v 材质的 side / 法线方向 / shadow terminator），岩面是光滑灰团、没有实时端那种孔洞斑点与层理；地面是平涂的灰绿平面 + 稀疏的大尺寸三角草片（实时端是密草）。要：岩面无黑色锯齿斑，有孔洞与层理，地面有带噪声的草底色和足够密的草。
5. w_pond_bank：水是平的青绿色、倒影很淡；岸石成光滑浅灰团；荷叶一片亮黄绿（过曝）；远处岸上草地裸平。要：水面深色，能认出红栏与藕香榭倒影并被波纹打碎；荷叶受光在 #5f7a3e–#7a9450。
6. lo_qinfang：水面灰白、反光像镀铬，倒影被大片天空反射盖住、近岸死黑；拱券里一片黑。要：深色水体（吸收），倒影可辨，桥拱倒影成形。
7. dusk：池塘水面几乎全黑（深蓝黑），没有映出暖色天光；乔木冠层偏黄偏亮、像塑料球；远景大地是平涂的米色，没有空气透视；树冠里有零星亮点。要：水面映出暖色天光，远景有雾化、近处树冠暗下来并与实时色调一致。
8. 全局：天空是平的灰白（可以接受阴天），但阴影普遍死黑，说明 environment 强度/天光不足或 AgX/grade 后黑位被压，请对照实时端 grade（ctx.grade）确认出片用的是同一 grade 曲线。

## 验收（监工会跑）
node loop/photo.mjs --only w_pond_bank,zhengmen_eye,yihong_in,dusk,lo_qinfang,roof_close,rock_close --samples 128 --size 1280x720：七张都出图，0 错误，每张 ≤ 180 秒。与实时同机位并排：(1) 每张 p50 与实时相差 ≤ 15，p95 ≤ 235，没有烧成纯白的地面，p5 ≥ 12；(2) yihong_in、zhengmen_eye 檐口影子有可见半影，柱脚有接触阴影，檐下被地面反光照亮且能看清槛窗；(3) w_pond_bank、lo_qinfang 水面是深色并能认出红栏、藕香榭、桥拱的倒影，被波纹打碎；dusk 水面映出暖色天光；(4) roof_close 能看到逐片瓦色差与苔斑，zhengmen_eye、yihong_in 铺地能看到拼缝，屋面不是黑白条纹；(5) rock_close 假山有层理与孔洞，岸上有草，不是光滑团块；(6) 荷叶不过曝（受光 #5f7a3e–#7a9450）；(7) 平坦面看不出颗粒，无萤火虫；(8) 远处有空气透视。manifest 里视锥外实例不再被裁（culledInstances 仅来自距离）。
另：node loop/photo.mjs --path <导览路线> --seconds 6 --size 960x540 --samples 16 能产出 mp4 且帧目录已清理；git status 不出现 loop/photo；不带 ?photo=1 时实时模式网络面板无 photo 与 three/webgpu 请求。
