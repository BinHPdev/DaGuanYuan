# 修改单 sky-ground-water-4（最后一次，只做微调，不得动坏已达标项）

## 工作规则（同前，必读）
- 工作目录是独立副本 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r6-sky-ground-water。只允许改 web/src/main.js、web/src/sky.js、web/src/grass.js、web/src/terrain.js、web/src/water.js、web/src/atmosphere.js、loop/config.json。不能 git commit；不要启动 dev server、不要跑 loop/*.mjs；可以 node --check。
- 硬禁止：以相机高度或俯角为输入的曝光、调色、雾、颜色分支；按机位单独加项；删资产或降画质。
- 这是最后一轮，没有返工机会：每项只做小幅、可预期的改动。完成后列出改动与自评。

## 第 3 次结果（已达标，不要动坏）
- 曝光：zhengmen 37/118/204、zhengdian 39/110/155、w_pond_bank 32/106/201、qinfangting_eye 47/130/201 全部达标。dusk/night/雪/雨 p50 与基线完全一致。**TIMES exp、dayKnots 不要再动。**
- 倒影：lo_dicui、w_pond_bank 的红栏倒影已被打成不规则断续竖丝，横档成短划，不再有等幅锯齿——方向正确。w_pond_bank 开阔水面中位 61、std 14.9。
- w_willow 前景柳干与垂丝到位；lo_zhuijin 构图通过；config.json 不要再动。
- 草：rock_close #505b31 达标。fps 正常、0 错误、三角形不变。

## 微调项

### 1. 天空 B−R 偏低、zhengdian_front 云对比略不足
- 实测天空区：w_pond_bank std 10.8 / B−R +11.5；zhengdian_front std 7.6 / **B−R +9.5**；lo_dicui std 9.5 / **B−R +9.8**。要求三机位 B−R +11~+16、std ≥ 8.5（w_pond_bank 不超过 14）、天空均值 175–195。
- 做法（sky.js 昼景分支你写的 tint 段）：
  - 云缝/薄云侧 tint `vec3(-0.092, 0.015, 0.121)` 的蓝量加约 25%（例如 vec3(-0.115, 0.018, 0.150) 量级），云顶暖白侧不变；整体再给所有天空像素一个极小的公共冷偏（B−R 约 +2），不要加到地平线雾融合后的部分以外导致硬边。
  - 现在 tint 完全是常数，TIMES 昼景的 sat（0.32）已经不起作用。把 tint 乘上 (uSat/0.32) 让 sat 参数重新可控（当 sat=0.32 时结果与上面相同）。
  - groupL 的系数 0.27 提到 ~0.36，让中尺度云团明暗再明显一点；tails 的 span 限制保留，避免回到深色云缝。

### 2. 倒影：去掉硬直角的「撕裂块」，其他不变
- 截图 lo_dicui、neian_view：断裂处有不少硬边的矩形错位块（水平切口很直、像 glitch），尤其在亮色倒影（白色台基、灰墙）上明显。真实水面上断口应是软的：竖向有拖影，断口边缘有 1–3 px 的过渡。
- 做法：只做软化，不减小幅度——竖向多 tap（dy）在 |stretch| 大的地方采样数或跨度增大一点，或对位移场本身在条带方向做 smoothstep 过渡（避免 step/floor 式的条带边界）。不要改 near-bank 1.5 m 镜面、横向比例 ≤ 0.25、开阔水面亮度。

### 3. 草：开阔受光草地略亮
- w_gate_in 受光草地中位 #5b623b（目标上限 #566138），wall_base #44502b（略低于下限 #46512f）。
- 做法：上一轮你说做了 -4%，但 w_gate_in 实测几乎没变（#5c623b → #5b623b）。请检查这个调整是否真的作用在近景簇草（near/mid GRIDS）上，而不是只作用在 far 卡片；然后让受光草叶 R、G、B 都再下调约 5%。wall_base 那一侧不追。
