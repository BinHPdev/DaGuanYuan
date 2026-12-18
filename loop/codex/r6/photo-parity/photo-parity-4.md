# 出片模式修改单 photo-parity-4（第 4 轮，也是最后一轮，承接 1–3）

## 工作约束（不变）
独立副本 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r6-photo-parity；禁止 git commit；只改 web/src/photo/*.js、loop/photo.mjs、.gitignore；不改实时端运行时文件、不让实时路径请求 photo/three/webgpu、不加依赖、不降分辨率/采样；不启动 dev server、不跑 loop/*.mjs；可 node --check。结束列出改动与自评。这是最后一轮：只修下面列出的问题，不要重构已经通过的部分（曝光、水面、雾、铺地、草地、LOD alpha、序列）。

## 第 3 轮实测（0 错误，每张 27–44 秒）
已通过、必须保持：p50 差 ≤1、p95 差 ≤11、p5 ≥12；yihong_in 檐下格扇棂格清楚（latticeP50 正常）；假山 rock_close 变成中灰有斑驳；台基/阶条石有错缝和色差；水面深色倒影被波纹打碎；dusk 水面映暖天光、远景空气透视；荷叶受光 #718243（达标）。

## 本轮要修的

### 1. 岸石/置石仍是纯白光滑团块（最显眼，必须修好）
- w_pond_bank 左下近景那 6–7 块岸石：sRGB 约 220–235 的白色光滑团块，没有纹理；manifest 的 stoneAlbedo 却报 mixedBank/revetment ≈ 0.22——说明你统计的类别里不包括这些石头，或者它们的 albedo 对、但着色出了问题（例如 emissive、sheen、transmission/thickness、clearcoat、背面法线朝向导致 MIS 异常亮，或 vertex color 乘法没生效）。
- 同样的白石还出现在：yihong_in 左下太湖石置石（白色）、zhengmen_eye 门洞里的假山（白）、lo_qinfang 桥拱下的卵石堆（浅白）、dusk 河道两岸的护岸石（一串白点）。
- 要：先在 convert/materials 里按「屏幕上这些物体的 mesh 名/材质 key」定位（可以在 stats 里输出画面中 albedo 或最终亮度最高的前 10 个材质 key 及像素数，监工会读 manifest），再让它们与实时端同一材质取同一纹理与 vertex color，最终 sRGB 亮度在受光面 ≤ 180、有颗粒和暗缝。任何石类材质渲染后受光亮度明显高于同画面铺地的，在 stats 里 warn。

### 2. dusk 窗光变成冷白色
- 第 2 轮 dusk 的窗户是暖橙色灯光（与实时一致）；第 3 轮你改了「格扇窗纸与棂格分层取色」后，dusk 所有窗户变成冷白色大亮块。
- 要：dusk/夜间时辰，窗纸的发光颜色与实时端同色（暖橙，约 #ffb060 量级），白天格扇的修复保持不变。按时辰分支，不要一刀切。

### 3. 屋面苔斑的颜色与位置
- roof_close / yihong_in / zhengmen_eye：苔斑现在是鲜黄绿色的短笔触（像黄色油漆刷痕），位于筒瓦的顶上；zhengmen_eye 上是一片黄色小点。实时端是暗橄榄绿、在瓦沟里。
- 要：颜色压到暗橄榄 sRGB #5a6340–#6b7048（亮度不高于周围瓦面），只出现在筒瓦之间的瓦沟和筒瓦侧面下半部，不出现在筒瓦顶脊；斑块边缘渐隐而不是硬笔触；远看（zhengmen_eye 的距离）应该是瓦面局部偏暗偏绿，而不是黄点。
- manifest 的 roofContrast 在 w_pond_bank 报 ratio 0.21（出片 2.9 对实时 13.8）：请确认统计区域是否取对；若取对，说明远处屋面太平，需要逐片亮度差在远处也保留（不要被 mip/降噪抹掉）。

### 4. 假山尖刺仍在
- rock_close 右上角那一簇尖角三角面（白色尖刺朝外翘）第 3 轮仍在，位置和形状与第 1 轮完全相同。说明问题不是法线方向而是几何本身：这些顶点在实时端被移位/压扁（rocks.js 的顶点着色器可能按 V 通道或 bank 数据对顶点做了位移或 collapse），而出片拿的是未处理的原始 position。
- 要：读 web/src/rocks.js 中 rocks-v 材质的 onBeforeCompile / vertex shader，对出片几何在 CPU 端复刻同样的顶点变换（只在 photo 端复制，不改 rocks.js）。若确认实时端是靠 discard 隐藏，就在 convert 中剔除对应三角形。

### 5. 柳丝灰边
- w_pond_bank 左上柳树冠顶、lo_qinfang 两侧柳树顶：一圈灰白色细丝（柳丝的上半段呈灰色），与下半段的黄绿色不同。第 3 轮「提高柳丝裁切阈值」没解决。
- 可能原因：柳树枝条上段用了另一种材质/贴图区域（树枝 vs 叶），或者顶点色（vertex color）在上段为灰、实时端 shader 用风动/季节 uniform 着色而出片没有。要：与实时端同一着色规则，柳丝全长同色系。

## 验收（不变，监工会跑）
七张都出图、0 错误、≤180 秒；p50 差 ≤15、p95 ≤235、p5 ≥12；檐下能看清槛窗；水面深色倒影可认；dusk 水面暖色天光且窗光暖色；逐片瓦色差与暗绿苔斑在瓦沟；铺地拼缝；假山层理孔洞、无尖刺、岸石中灰有纹理；荷叶受光 #5f7a3e–#7a9450；无颗粒；远处空气透视。
