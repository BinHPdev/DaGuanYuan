# 修改单 flora-3-1：中距离树冠暗部与透天孔洞、柳色与柳丝、竹叶网点、树干、红梅、落花与藤叶

## 工作规则（必须遵守）
- 工作目录 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r3-flora-3 是一个独立副本（Three.js + vite 的《红楼梦》大观园 3D 游园）。
- **只允许修改这 4 个文件**：`web/src/flora.js`、`web/src/plum.js`、`web/src/seasonalFlora.js`、`web/src/places/flowerWalk.js`。其它任何文件（main.js、layout.json、loop/*、其它 src）一律不准动。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由监工来做）；可以 `node --check web/src/xxx.js` 做语法检查。
- 不准新增/下载贴图。只可用仓库已有的 `web/public/tex/nature/leafset009/`、`leafset010/`（已登记 CC0）。参考帧 research/ref_video/ymy/*.jpg 只许看，绝不拷进 web/。
- 不准恢复「绿色钳制」；不准让树冠出现近黑星形团块；不准改竹子株形/密度/LOD 距离。
- 改完在最后回复里列出：改了哪些文件、每处做了什么（函数名/大致行号）、每棵树三档（近/中/远）三角形数估算、自评哪里可能还不够。

## 艺术总监修改单（原文）
目标：只看 research/ref_video/ymy/y05.jpg、y08.jpg（不许拷进 web/）。30–200 m 的乔木要像参考背景里的树：叶团分层、轮廓破碎透天、看得到枝干，最要紧的是树冠里有暗部。上一版原始单子 loop/codex/r3/flora-3-1.md 可参考，数值以本单为准。

实测差距（基线）：我们的树冠暗四分位 #58644e、中位 #6f7c61、亮四分位 #738064，三档同色；参考是 #2c3823 / #475538 / #687756。柳：我们 #696f43 / #777d4d / #8e9362，参考 #11150e / #272c1d / #5f6641。

1. LOD 三档（flora.js:170 lodSet 与 1784 调用处）。近档 0–45 m 不变；新增中档 45–160 m，用近景同一套叶团结构和主枝 tube（sides 降到 4），卡片数为近景 30–40%，单卡 0.9–1.3 m，卡片分布在体内（半径 0.25 + 0.75*cbrt(rnd)），用 broadleafTexture（flora.js:314），不用 clusterTexture 壳；远档壳体推到 160 m 外。槐、榆、庭槐现在 33 m 就切，一并改。lodSet 扩成多档，保留每棵树的阈值抖动；柳（1761）、竹（2039）、其他（2402）的调用保持原行为。
2. 树形（flora.js:561 cards）。叶团之间留空隙，上下错落 ±15% 冠高；中远档卡片向叶团中心收缩（reach ≤ 0.85 r）。60–150 m 处冠内至少 10% 像素透天或露枝。
3. 暗部。卡片法线 normalize(outward*0.6 + up*0.5 + 随机*0.2)；每张卡写 aCrownAO = 到冠表面的归一化深度，片元里漫反射和环境光都乘 mix(0.28, 1.0, ao)。foliageLit（flora.js:109–122）透射改 vec3(1.0,0.95,0.55)、强度 0.10，再乘 smoothstep(0.5,0.9,backLight)；1690 行 cardMat 默认 trans 0.25→0.10。验收数：paifang、w_pond_bank 背景树冠暗四分位 ≤ #343f2a，中位 #48563a–#56643f，亮四分位 #6a7a55–#74805c。不许整体压暗来凑数，亮四分位必须保住。
4. 描边。bledTexture（flora.js:198）改成真正的颜色外扩（最近不透明像素外扩，或 8 轮 3×3 填充）；clusterTexture（292）里的暗色 stroke 去掉。
5. 垂柳（flora.js:872 strandTexture、989 strandMaterial、1748–1749）。柳丝贴图画成连续的细枝加交错的披针形叶（叶长 6–9 cm、宽 0.8–1.2 cm，每 10 cm 枝 5–7 片），不许是离散色点；alphaToCoverage 关掉，改 alphaTest 0.45 并在生成 mip 时保覆盖率；trans 0.25→0.08；柳冠内层的柳丝乘 0.45 的遮挡。验收数：柳冠暗四分位 ≤ #2e3520，中位 #4a5230–#5a6238，亮四分位 ≤ #7c8450；远景柳不比相邻乔木亮超过 10%。
6. 竹叶网点（flora.js:163 a2c、1984）。竹叶材质关掉 alphaToCoverage，改 alphaTest 0.5 加 mip 覆盖率保持；color 0xb6d69d 压到 0x8fa87c 一档，屏上受光 #58634b（plan_v3 4.1）。竹子的株形、密度、LOD 距离不许动。
7. 树干（flora.js:1037、1063、1118、1659）。分叉处的瓶肚：主干半径在分叉点以下 0.6 m 内平滑收到各分枝截面积之和对应的半径，不许比下方主干粗；w_willow 右侧树干顶端补封口或让主枝长出去。barkTint gain 1.25/1.38 与 barkTintFor ×1.57/×1.46 下调，屏上受光 #6a6258–#857a6c、背光 #2e2a26–#3c3732；根部 0–0.5 m 压暗带苔。
8. 红梅（plum.js flowers()，flora.js:1790）。每段节间 2–3 个花簇卡，跳过率 ≤ 10%，卡 0.32–0.45 m，外瓣 #b0303c、花心 #c85560，每卡 10–12 朵含 2–3 个花苞，卡边看不出方形；确认 seasonalFlora.js 冬季不把花色洗成粉白。snow_longcui 红色像素占 1.5–4%。
9. 水面落花（flora.js:1810、2138 discMesh）。圆片改成 2–3.5 cm 的不规则瓣形，#e8c9cc，数量减到 40%，成带状聚在岸边和回水处。
10. 花廊藤叶（places/flowerWalk.js spray()）。换成仓库已有的 web/public/tex/nature/leafset009 叶片卡（color + opacity，alphaTest 0.45，DoubleSide），单片 8–14 cm；小花换成带 alpha 的五瓣花卡。

禁止：恢复绿色钳制；让树冠出现近黑星形团块；改竹子株形；动本包以外的文件；git commit。三角形每个验收视点 ≤ 基线 1.15 倍（基线：overview 5.52M、zhedai 4.59M、w_pond_bank 3.83M、w_willow 3.92M、w_road_tree 4.38M、dusk 3.65M、qinfangting_eye 6.43M），超了先减远档卡片数。回复里给出每棵树三档的三角形数。

## 监工在现状截图上看到的具体问题（before 基线，本副本刚拍）
- **w_pond_bank**：对岸山坡十几棵树是「细直杆 + 一两个圆头」的棒棒糖，冠是光滑椭球/圆团，冠内一片均匀灰绿（约 #6f7c61），完全没有暗部、看不到任何枝、没有透天孔；轮廓边有一圈深色描边。左前景柳是荧光黄绿，柳丝是由离散点排成的竖线（点线感），亮度明显高于旁边乔木。
- **paifang**：殿顶后方的树冠是圆团、浅薄荷灰绿，带水彩一样的深色描边，冠下沿与冠顶一样亮（没有上亮下暗）；左侧远处树冠成一片均匀的颗粒绿。
- **w_willow**：柳冠整体黄绿发亮，柳丝是点线；右前景大树干的上端（画面顶部偏右）是一个截断的平面/鼓包，必须补顶或让主枝伸出画面。
- **w_road_tree**：前景大树干在分叉处明显鼓肚（分叉上方比下方粗），树干受光面浅黄灰（像浅色木模型）；后方垂柳荧光黄绿、比周围乔木亮得多；背景乔木冠一律均匀中绿无暗部。
- **xiaoxiang_in**：竹叶到处是半透明的网点/抖动纹（alphaToCoverage 的 dither 纹在叶片上和天空前都很明显），竹叶整体偏浅薄荷灰绿。
- **snow_longcui**：红梅只有零星几个暗红小点，几乎读不出花；要「十數株紅梅如胭脂一般，映著雪色」，但也不要变成粉色方块团。
- 注意保持：竹子株形、近景（<45 m）树的外形不要变差。

## 实施提示
- 颜色目标是屏上 sRGB 输出值（经过 tone mapping），请顺着 broadMat / foliageLit 的整条链路推算，不要只改贴图色。
- 暗部靠 aCrownAO（体内卡更暗）+ 法线朝上朝外（顶亮底暗）实现，而不是整体降 color；亮四分位 #6a7a55–#74805c 要保住。
- 中档卡用 broadleafTexture 走新的颜色外扩 bledTexture，保证不出现深色描边。
- lodSet 改多档后请确保 dispose/visible 切换逻辑对所有档都正确，避免同一棵树两档同时显示（三角形翻倍）。
