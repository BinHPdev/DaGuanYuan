# 修改单 water-shore-ground-1（水体、驳岸、山石材质、地表分区）

## 工作规则（必须遵守）
- 工作目录 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r1-water-shore-ground 是《红楼梦》大观园 Three.js + vite 项目的一个**独立副本**。
- **只允许修改**：web/src/water.js、web/src/terrain.js、web/src/rocks.js、web/src/places/shore.js、web/src/snow.js。
  - 例外（仅为验收临时接线）：web/src/main.js 里**只许**改下面「main.js 临时接线」列出的几行，其余一个字都不能动。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由监工来做）。可以用 `node --check 文件` 做语法检查。
- 不改 web/src/layout.json / research/layout.json；不改水系走向；**heightAt / groundHeight / waterDepthMetric 的返回值不许变**（行走面、碰撞、草、岸石放置都依赖它们）。只改着色和新增几何。
- 不动 flora.js、arch.js、details.js（details.js 不归你，但它的岸石用的是 rocks.js 的 `rockVariants(6,'mixed',…)`，见第 4 条）。
- 贴图只用程序生成或下面已经下载好的 CC0 贴图；不要下载任何东西（沙箱无网络）。
- 全部改完后，在最后回复里列出：改了哪些文件、每处做了什么（带函数名/大致行号）、main.js 改了哪几行（给出改后的精确片段）、自评哪里可能还不够。

## 已为你准备好的 CC0 贴图（Poly Haven，已登记在 assets/CC0_SOURCES.md）
- web/public/tex/site/rock_boulder_dry/{diff,nor,orm}.jpg —— 岸石与块石、叠石岩壁（1k）
- web/public/tex/nature/forrest_ground_01/{diff,nor,orm}.jpg —— 树冠下裸土落叶（1k）
- 已有可用：web/public/tex/nature/leafy_grass、nature/brown_mud_leaves_01、site/rock_face_03、site/mossy_rock、site/lichen_rock、forest_ground_06、forest_leaves_02。
- orm.jpg：R=AO，G=粗糙度。加载方式参考 terrain.js / rocks.js 里现有贴图的写法（URL 用 import.meta.env.BASE_URL 或现有约定）。

## 目标质感
参考帧（4K「复原圆明园」影片，只看不拷）：research/ref_video/ymy/y08.jpg（岸边块石半没水、草岸压顶、暗水里清楚的建筑和岸石倒影）、y09.jpg、y10.jpg（水面镜像建筑：柱子、台基、屋顶倒影清清楚楚、略被竖向拉长）、y11.jpg（岛石：黄灰色块石棱角分明层层叠压，水色灰绿偏暗）。
**一句话目标：水暗而深、倒影清楚；岸边是咬合的块石和草皮，不是圆石堆和裸坡；山石有层理和孔洞；地面分出草地、裸土、苔地。**

## 监工看现状截图（R9）发现的具体问题
- ouxiang（藕香榭，俯视约 20–30 m）：水面整片青绿发亮（约 #3f7a73），像游泳池；几乎看不出亭子柱和屋顶的倒影；岸边是一圈卡其/米黄色裸土斜坡；左下几块灰白圆石像馒头。
- dicui（滴翠亭，低机位 9 m）：倒影有但被青绿底色冲淡、整体偏亮；前景岸坡是裸露的淡绿草坡直接插进水里，没有草皮陡坎和压脚石；岸边两块巨大圆球石（左中）。
- zhuijin（缀锦楼）：洲台四周岸石是一圈一样大小的白色圆馒头，像棉花团；右岸一串圆石"糖葫芦"；水面青绿亮；河道两岸卡其色裸坡。
- zhedai（折带桥，人眼高度 2.6 m）：桥两侧是**大面积白灰色水泥斜坡**（像混凝土渠道），这是本包最严重的病；右侧岸石是光滑圆卵石；水色青绿、倒影糊。
- liaoting（蓼汀花溆）：洞口右侧一整面灰色光滑大斜面（几十平米，毫无层理），水渠两侧也是光滑灰坡；太湖石孔洞像骷髅眼，内部不够暗；整体山石偏白亮。
- cuizhang / rock_close（翠嶂近景）：山石是浅灰白、表面像泡沫塑料圆滑团块，没有水平层理，缝隙和孔洞不够深黑；太亮（rock_close 中位 L≈133）。
- overview / plan_top（鸟瞰）：地面是一整片均匀的浅黄绿（中位亮度约 142–143），看不出草地/裸土/苔地分区；墙外也是同一种浅黄绿平铺，没有田块。

## 逐条要改（艺术总监原单 + 监工补充）

### 1. 水体（water.js 约 271–330 行 body colour 一段）
- 俯视近处屏上中位色要落在 **#2f3f36 – #3c5043**；掠射角（远处）反射天色。
- 菲涅尔 F0 0.02、Schlick 5 次方（现有 `fres` 已经是，保持）。
- 散射项占比从 0.7–0.8 降到 **0.25**：`deepC = mix(..., scatD, 0.8)` → 0.25，`midC = mix(..., scatS, 0.7)` → 0.25。
- 河床只在水深 **0.4 m 内**透出（bedC→midC 的过渡 `smoothstep(0.0, 1.2, column)` 改到 0–0.4；transmission 也要让 0.4 m 以下基本看不到河床：现 `exp(-3.45*column)` 在 0.4 m 还有 25%，可以加大系数到 ~6）。
- 去掉任何把水整体提亮的常数（例如 `base *= 0.9 + 0.15*vnoise + 0.08*speed` 的均值 >1、`lvl` 上限 1.2、`noMir` 分支把 fr 抬到 0.055+ 的部分请审视；无镜像时也不能让水面发白发亮）。
- 白天基准色由 main.js TIMES[0].water 传入，新值是 `['#182a22','#2f4a3a']`（见下面 main.js 临时接线）；**water.js 内部不要再对旧值做补偿性提亮**。
- 注意 main.js 里有三处 `fs.replace(...)` 依赖 water.js 着色器里的原字符串（`vec3 shallowC = vec3(0.24, 0.29, 0.2)`、`col = mix(col, vec3(0.82, 0.86, 0.82), shore * lap * 0.45);`、`vec3 foamCol = ...`），找不到就是 no-op，没关系，但不要让它们匹配到错误位置。

### 2. 倒影
- `uReflK` 生效时，倒影权重完全跟随菲涅尔，不再额外乘小于 1 的系数（例如 `mir = mix(mir, 0.5*sides, 0.32+…)` 的模糊混合可以保留但要小，`clearSky*0.72` 之类不要把建筑倒影冲淡）。目标是 y10 那样清楚的柱和屋顶倒影。
- 池面波纹法线强度 0.03–0.06（溪流可到 0.1）；倒影带轻微竖向拉长（沿屏幕竖向的小模糊，不是横向）。
- 反射目标分辨率不低于画面一半：在 main.js 改 Reflector 的 `textureWidth: innerWidth * 0.3, textureHeight: innerHeight * 0.3` → `0.5`（main.js 临时接线允许的一行）。
- ouxiang（机位离地约 20–30 m）、dicui 里要能认出建筑的柱和屋顶倒影。注意 main.js `renderReflection` 只在相机离地 < 28 m 时渲染镜像；如果 ouxiang 机位高于 28 m，允许把 main.js 中 `const low = camH < (TIMES[timeIdx].yuanxiao ? 60 : 28);` 的 28 改为 45（临时接线允许的一行），并在回复里写明。

### 3. 水线湿暗带
- 所有与水相交的物体（岸石、桥桩、台基、岸坡）在水面以上 **25 cm 内**反照率乘 **0.55**、粗糙度降到 **0.35**。
- 在 rocks.js `rockMaterial()`（岸石、山石共用）和 terrain.js 岸坡着色里按世界高度 y 实现（水面 y≈0；用 smoothstep 让 0–0.25 m 是湿带、上沿有一点不规则的毛边）。桥桩/台基不归本包文件的就算了，但岸石和岸坡必须有这道可见的湿暗带。

### 4. 驳岸（places/shore.js、terrain.js、rocks.js）
- **裸露斜坡全部盖掉**。
- 自然段：平卧的黄灰块石，单块 0.4–1.6 m，**棱角分明、互相咬合、六成重叠、半没水中，不用圆球或卵形**。
  - 实现提示：details.js 的 `buildBankRocks` 已经沿所有水边密排岸石（你不能改 details.js），它用的是 `rockVariants(6,'mixed',16)` 和 `rockVariants(6,'mixed',9)`。`'mixed'` 只有这一个调用方——请在 rocks.js 里把 `'mixed'` 改成一组新的「平卧块石」变体：横向扁平（高/宽约 0.35–0.55）、有平的层面和斜切的断面（SDF 可用 box/多面体加少量 fbm 起伏，边缘小倒角而不是圆球）、带水平层理，用 rock_boulder_dry 贴图（三平面投影）+ 黄灰基色（约 #8e8672 … #a09a88 之间，个别偏暖）。现在 'mixed' 里 2/3 是太湖石圆团、1/3 黄石——岸边看到的"馒头"就是这些。
- 土岸（岸石稀疏的段）：做**草皮压顶 + 0.3 m 的陡坎**——在 terrain.js 着色里，水线上方的一条窄坡带画成暗土/湿土的陡坎面，坎顶是草皮（暗绿、带草皮翻边的深色线）；不要现在这种淡卡其色/淡绿色的光滑坡面一直斜插进水里。（几何不能改高度，所以这是着色上的处理；如需几何，可以在 terrain.js buildTerrain 里给 terrain mesh 加子物体，但不能改 heightAt。）
- 折带桥下（zhedai 机位 -126,2.6,-82.5 看向 -111,0.7,-78 那段溪两岸）和蓼汀右壁（liaoting 洞口右侧大斜面）的**大斜面改成叠石或带层理的岩壁**：在 terrain.js 着色里，坡度大于约 25° 的岸坡统一用 rock_boulder_dry 三平面贴图做成水平层理的岩壁（层厚 0.25–0.6 m、层间暗缝、层面略突出的明暗、上沿有草/苔压顶），颜色暗黄灰，不能是现在的白灰水泥色。蓼汀右壁如果属于 massif（rocks.js），那同样用第 5 条的层理处理并压暗。
- 岸石生成继续避让紫菱洲洲台、栈桥和泊位（details.js 里的避让逻辑不动；shore.js 里紫菱洲 `buildIslet` 的那圈石头也要换成平卧块石、咬合排布，**不许侵入缀锦楼台基和栈桥**，R9 的穿插修复不能回退）。

### 5. 山石材质（rocks.js makeTaihuSDF、massifGeometry、rockMaterial）
- SDF 加**水平层理**（y 向噪声频率乘 4 的层状偏移，形成横向棱和凹缝）和**脊状噪声裂隙**（ridged noise：1-|n| 的细线，雕成竖向/斜向裂缝）。
- 孔洞内部压暗，但不低于 **#2a2c2e**（用已有的腔体 AO `vRkC` 加强）。
- 主景山石（翠嶂、蘅芜苑、蓼汀，都走 massifGeometry）步长 0.2→**0.14**：调用方（axis.js 传 step 0.19、northwest.js）你不能改，所以在 massifGeometry 内部把 step 上限夹到 0.14（`step = Math.min(step, 0.14)`）。注意加载时间和三角形数会上升，若明显过大（例如单个 massif > 1.5M 三角），可以 0.16 并在回复说明。
- 基色冷灰 **#8f918f**（现 #a2a49e/#a3a49d 偏白偏亮），带暖色水锈斑、**自上而下的黑色流痕**（沿竖面的细长暗纹）、顶部和北面有苔（已有，保持但别发亮）。
- 同一视野内不出现相同轮廓：taihu 变体数量和旋转/缩放随机足够，翠嶂近景不要看到同一块石头复制。

### 6. 地表分区（terrain.js 约 222–232 行颜色常量及 buildTerrain 着色）
- 草地 **#56633c**（leafy_grass 法线加强）；树冠下裸土加落叶 **#6a5d48**（用 nature/forrest_ground_01 或 brown_mud_leaves_01）；背阴苔地 **#4a5636**；路缘踩实土 **#6e6553**。
- 15–40 m 尺度的明度起伏 **±12%**（大块的明暗斑，鸟瞰能看出来）。
- uCanopy（树冠覆盖）下压暗到 **0.55 倍**。
- 鸟瞰地面中位亮度 **<= 105**（现在 overview/plan_top 约 142）。
- 院内铺地范围（PAVE）不动。

### 7. 墙外地面（terrain.js:235 outsideColor）
- 改成**田块、土路、林地的拼块**：田块 20–40 m 见方、方向略有变化（每片田一个随机方向和颜色：麦绿、休耕土黄褐、暗绿菜地），田块之间有窄土路/田埂（暗土色细线），夹杂林地暗块；整体比园内**暗 10%**。现在墙外是一整片浅黄绿平铺。

### 8. 冰面（water.js uSnow 分支、snow.js）
- 雪天冰面去掉大块色斑（现在 drift/hgt 造成的大斑），改成均匀灰白 **#c9ced2** 加细裂纹，岸边 1–2 m 有积雪过渡。

## main.js 临时接线（只许改这些行，改完在回复里贴出改后原文）
1. TIMES[0]（'昼'）的 `water: ['#2e5a52', '#5f8f78']` → `water: ['#182a22', '#2f4a3a']`
2. TIMES[1]（'暮'）的 `water: ['#26363a', '#46585a']` → `water: ['#1a2426', '#34423f']`
3. Reflector 的 `textureWidth: innerWidth * 0.3, textureHeight: innerHeight * 0.3` → `0.5`（第 2 条）
4. （如需要）`renderReflection` 里的 `28` → `45`（第 2 条）
- 本包原则上不新增 uniform；若确需新增，放进 buildWater 返回的 material.uniforms 并给默认值，不要求 main.js 写入。

## 验收（监工会截图验）
- 机位：ouxiang, dicui, zhuijin, zhedai, qinfangzha, rock_close, cuizhang, overview, plan_top, liaoting, rain_pond。
- ouxiang、dicui 近处水面屏上中位色落在 #2f3f36–#3c5043，且能认出柱和屋顶倒影；
- 岸石和桥桩在水线上方有一道可见的湿暗带；
- zhuijin、zhedai、liaoting 里看不到裸露的卡其色或水泥色斜坡，岸石没有圆球形；
- cuizhang、rock_close 的山石有水平层理和深色孔洞；
- overview、plan_top 能分出草地、裸土、苔地，地面中位亮度 <= 105；
- 导览走面缺失和碰撞阻挡为 0（所以不能改高度函数）；fps 各机位 >= 30（不得成倍下跌），控制台 0 错误。
