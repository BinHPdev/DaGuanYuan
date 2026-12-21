# 修改单 sky-ground-water-1（天空云层次 / 草叶根暗梢亮 / 倒影不规则拉丝 / 日景曝光复核）

## 工作规则（必读）
- 工作目录是一个独立副本：/private/tmp/claude-501/s/495321936818/scratchpad/dgy/r6-sky-ground-water 。Three.js + vite 项目，源码在 web/src/*.js。
- 只允许改这些文件：web/src/main.js、web/src/sky.js、web/src/grass.js、web/src/terrain.js、web/src/water.js、web/src/atmosphere.js、loop/config.json。其它文件（flora.js、arch.js、pbr.js、photo*.js、layout.json 等）一律只读。
- 不能 git commit。不要启动 dev server，不要运行 loop/*.mjs 截图（截图由评审方来做）。可以用 `node --check` 做语法检查（着色器字符串内的 GLSL 请自己仔细核对括号、分号、类型：float/int 混用、vec 维度）。
- 硬禁止：任何以相机高度（cameraPosition.y、camera.position.y、camH 之类）或俯角为输入的曝光、调色、雾、颜色分支。atmosphere.js:27 的高度积分雾是物理雾，可保留；main.js 里 camH 只用于反射刷新调度、草的可见性（不是颜色）的，可以保留。
- 不得为了任何机位单独加项；不得删资产或降画质过关；三角形数不得超过现状 1.02 倍。
- 完成后在最后回复里列出：改了哪些文件、每处做了什么（带行号附近的函数名）、自评哪里可能还不够。

## 艺术总监原单（原样）
目标：天、地、水三块大面积底色回到参考片的状态，并在不引入相机高度分支的前提下把日景整体亮度拉回 LOOK。参考帧 research/ref_video/ref2/m17.jpg、research/ref_video/ymy/y08.jpg、research/look/*.jpg（可以打开看）。

1. 天空：main.js TIMES 昼景 sat 由 0.17 调到 0.28–0.32，云层 cloud 对比恢复到天空区域亮度标准差 ≥ 8、B−R 在 +10 到 +18（薄云蓝灰，不是卡通蓝）；地平线仍融进雾色。删除 sky.js:184 的 cameraPosition.y 项，改成固定值或按视线仰角。atmosphere.js:27 的高度积分是物理雾，可保留。
2. 草（grass.js）：去掉 blade *= vec3(1.36,1.49,1.16) 与 0.18 去饱和；叶片沿高度 t 做根 0.45→梢 1.0 的明暗，叶尖 15% 偏黄，逐簇亮度 ±12%、枯叶 5–8%；受光草地中位 #46512f–#566138。terrain.js 草下土色同步，树脚裸土圈保留。
3. 倒影（water.js:434–440）：把固定频率的 sin 换成两层不同尺度的值噪声（世界坐标，尺度 0.35 m 与 1.6 m，随时间平移），位移以竖直方向为主（横向幅度 ≤ 竖向 0.25 倍），幅度随到岸距离和风带变化；近岸 1.5 m 内几乎是镜面。看上去是断续的竖向拉丝，不是等幅锯齿。开阔水面中位保持 45–65、标准差 ≥ 12。
4. 曝光复核：其他包会把树冠和漆面改回正常反照率。本包在合并后的预期下只允许动 TIMES 的 exp 与 grade 曲线节点（与机位无关的一套），目标：zhengmen、zhengdian、w_pond_bank、qinfangting_eye p5 30–48、p50 105–135、p95 ≤ 230。不得为了俯瞰单独加任何项。室内适应增益保持现状。
5. loop/config.json：_exposure 说明改成与 LOOK.md 一致并注明雨雪夜例外；w_willow 机位前景补回一株柳（把 pos 挪到 [6,1.62,46] 一类能带到柳丝前景的位置，写明理由）；新增 lo_zhuijin 贴水机位（缀锦楼，水面以上 0.7 m，前景有荷）。

禁止：任何以相机高度或俯角为输入的曝光、调色、雾、颜色分支；改 flora/arch/pbr/photo；改 layout.json。

## 评审补充：现状截图实测（1440×900，sRGB 0–255）
### A. 天空 —— 现在是一整块平灰，看不出云
- w_pond_bank 天空区：亮度均值 187、标准差 6.7、B−R +7.2（rgb 184/187/191）；zhengdian_front：均值 184、标准差 4.9、B−R +6.1；lo_dicui：均值 185、std 6.4、B−R +7.6。三张图都是「一张灰纸」，只有极淡的斑。
- 参考 m17 / y08：天是浅蓝灰，云有明确的亮块和暗块（云底偏暗灰、云顶/缝隙透出浅蓝），天顶比地平线略深，地平线附近被薄霾吃掉。
- 要求：三机位天空区亮度标准差 ≥ 8（建议做到 10–14）、B−R +10 到 +18；天空均值保持在 165–195 之间，别因为提对比把天整体压暗或冲白。
- 建议做法：sky.js 昼景分支（约 166–176 行）`cloud = 0.475 + 0.16*(l-0.48) + 1.25*detail*(l-broad)` 再被 clamp 到 0.345–0.72 并只加 tint*uSat —— 局部对比系数太小且大尺度（broad）被减掉了。把大尺度云的明暗（l 本身相对全天均值的偏差）也留一部分，局部细节系数加大，云亮处偏暖白、云缝/薄处偏蓝（用 tint 或直接朝 uZenith 混），clamp 范围放宽。地平线仍按现有 `mix(uFog, c, detail)` 融进雾色。
- sky.js:184（dusk 分支）`d.y * mix(1.0, 5.0, smoothstep(15.0, 60.0, cameraPosition.y))` 删掉 cameraPosition.y 项：改成固定系数（例如 1.0）或仅依视线仰角的函数。dusk 截图 p50 相对现状变化不得超过 8。
- 主 main.js TIMES 昼景 `sat: 0.17` → 0.28–0.32。注意 onSky 里 `if (i === 0) fogC.setRGB(0.465, 0.485, 0.505)` 的雾色若天变蓝，地平线可能出现硬边，请同步考虑雾色稍偏蓝（仍低饱和）。

### B. 草 —— 现在灰绿一片、像地毯
- rock_close 受光草地中位 #5a6442、w_gate_in #5b6243（都比目标上限 #566138 更亮更灰）；wall_base #4a5539。
- rock_close 近景：叶片从根到梢几乎同一亮度，橙褐枯叶比例明显过高（目测 15–20%），而且分布均匀、像撒的；整体发灰（0.18 去饱和 + vec3(1.36,1.49,1.16) 增益造成）。
- wall_base：草沿墙方向成条成行，一垄一垄的平行带，要打散（逐簇亮度随机 ±12% 配合大尺度 patch 噪声，别让同一行同色）。
- 要求：根部暗（约 0.45 倍）→ 梢部 1.0，叶尖最后 15% 偏黄绿（不是橙）；枯叶 5–8%，用暖褐/稻草色，成小片聚集而不是均匀撒；受光草地中位落在 #46512f–#566138（三个机位都要）。
- grass.js 约 345–359 行就是颜色段：去掉 `blade *= vec3(1.36,1.49,1.16)` 和 `if (uGroundDay) blade = mix(... ,0.18)`；`blade *= (0.48+0.55*tipK)*(0.92+0.16*bh1)` 改成按 t 的 0.45→1.0，并加叶尖黄、逐簇 ±12%（按簇的 aRnd，不按 bi，避免同簇内跳色）；dryRate 下调到 5–8%。去掉增益后整体会变暗，通过基础色 blade 本身调到目标中位，而不是再乘增益。
- terrain.js 草下土色同步（草稀处露出的地面不能比草亮一截或发灰紫），树脚裸土圈保留。

### C. 倒影 —— 现在是规则锯齿
- lo_qinfang：三孔桥和栏杆的倒影是等幅等距的横向折齿（像 sin 波纹），底部那条红绿彩画倒影是规整的波浪带；lo_dicui、neian_view 的红栏/柱倒影同样是均匀锯齿；w_pond_bank 红栏倒影也是整齐的锯齿。参考 m17：红柱倒影是一条条断续的竖丝，上下拉长、左右只轻微抖动，近岸几乎镜面。
- 开阔水面现状：w_pond_bank 中位 62、std 13.8（达标，须保持）；lo_qinfang 中位 101（偏亮，倒影灰白一片），lo_dicui 62、neian_view 72。
- 要求：water.js 约 430–447 行 `bend / fine / shear` 的 sin 全部换成两层值噪声（世界坐标 p，尺度 0.35 m 与 1.6 m，随时间沿风向平移）；位移以竖直（屏幕 v 方向）为主，横向 ≤ 竖向 0.25 倍；幅度乘「到岸距离」(depth 或已有 column/edge 量) 与风带 lane/ruffle，近岸 1.5 m 内趋近 0；远处由 footprint 淡出防止走样。不要再用 gl_FragCoord 屏幕坐标做纹样（会锁屏幕、成横纹）。雨天分支（uRain）保持原逻辑或等效。
- 截图标准：找不到三个以上等幅等距的折齿；红栏、藕香榭的倒影仍认得出；daoxiang 溪流不能变成黑带。

### D. 曝光（现状）
- zhengmen p5/p50/p95 = 40/114/202；zhengdian 41/106/152；w_pond_bank 34/102/195；qinfangting_eye 50/129/194。目标 p5 30–48、p50 105–135、p95 ≤ 230。
- 也就是 w_pond_bank p50 需要略提，qinfangting_eye p5 需要略压（暗部再深一点），说明需要的是略加对比/略压暗部的曲线 + exp 微调，而不是整体提亮。只动 TIMES 昼景 exp 和 main.js 的 dayKnots（约 1273–1283 行），对所有机位一视同仁。其他包会把树冠/漆面改回正常反照率（会更亮），所以不要过冲：p50 以接近 110–120 为宜。
- dusk、night、雪、雨的 p50 相对现状变化 ≤ 8：昼景改动不要波及其它时辰（dayKnots 只对 uDay 生效，TIMES 只改昼行）。

### E. loop/config.json
- `_exposure` 现文为「昼景 sRGB 亮度 p5≥40 / p50 110–140 / p95≤235，平均饱和度 0.20–0.26。」 请改成与 research/look/LOOK.md 一致的表述（读 LOOK.md），并注明「雨、雪、夜、暮不适用此日景标准」。
- w_willow：现 pos [8,1.62,44] target [4,2,20]，截图前景没有柳。挪到 [6,1.62,46] 一类位置让前景能带到柳丝（可在 flora.js / layout.json 只读查找附近的柳树坐标，让相机在柳冠下或贴着柳枝），加一个 "_why" 字段写明理由。
- 新增 lo_zhuijin：仿照 lo_dicui 的格式 {"id","label","spot","pos","target"}。缀锦楼在 layout.json zhuijin (x 52, z -58)，水面 level 0，中池椭圆 cx 10 cz -38 rx 62 rz 32。相机 y = 0.7，放在池面上（不能在岸上或穿进石头/建筑），朝向缀锦楼，前景要有荷叶（荷叶的分布请在 flora.js 里只读查清楚，选荷叶丛在相机与楼之间的位置）。spot 用 "zhuijin"。写 "_why"。

## 验收（评审会截图检查）
- main.js、sky.js、grass.js、terrain.js、water.js 搜不到以相机高度或俯角为输入的曝光、调色、颜色分支。
- w_pond_bank、zhengdian_front、lo_dicui 天空 std ≥ 8、B−R +10~+18、地平线无硬边。
- rock_close、w_gate_in、wall_base 草：根暗梢亮、个别枯叶、中位 #46512f–#566138、不成行列。
- lo_qinfang、neian_view、lo_dicui 倒影为不规则断续竖丝；w_pond_bank 开阔水面中位 45–65、std ≥ 12。
- 四个日景机位曝光达标；dusk/night/雪/雨 p50 变化 ≤ 8。
- 控制台 0 错误，fps 不能成倍下降。
