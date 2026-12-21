# R10 第 3 轮评审：问题清单与修改单

基线截图：`/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/`（`node loop/run.mjs --tag "R10 r3 before"`）。完整的结构化版本在 `/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/codex/r3-plan.json`。

## 结论

基线：loop/runs/20261218-070130（R10 r3 before，59 个视点，控制台 0 错误）。代码与上一份底稿所依据的状态相同，底稿里的修改单都还没执行。按对观感的影响排序：

1. 植被没有暗部。树冠实测暗四分位 #58644e、中位 #6f7c61、亮四分位 #738064，三档同色；参考是 #2c3823 / #475538 / #687756。33–45 m 外的树是带描边的平涂团块，柳是荧光点线（中位 #777d4d，参考 #272c1d）。这是画面像游戏素材的第一原因。
2. 天空和墙外。天空是无结构灰板加一条高过树梢的灰带；墙外是绿色圆球和灰色平顶板。俯瞰镜头上三分之一是白模。
3. 屋面近远两套颜色。近景背阴屋面是藏青塑料管（#323a43），35 m 外是带茶色和紫灰云斑的浅灰平板（#7c7e7f）；正脊没有线脚。
4. 硬质铺装。中轴广场只有一块无分区的浅灰铺地，月台和踏跺是整块白盒。
5. 地面。草叶只铺到 12 m（plan_v3 自定 34 m），之外是灰绿平涂；路边有 1 m 宽的米色沙带。
6. 水。菲涅耳被压到 6%，水面不映天，是一整块深瓶绿；倒影是 0.4 倍分辨率的清晰镜像。
7. 曝光分位其实离参考不远（参考 y05 是 24/138/199，我们多数白天视角 p50 105–130）。真正的差距在局部：檐下不够深（中位 60，参考 36），高光不够亮（p95 166–190）。底稿把「整体发灰」列为第一位，本次复核后降为第 6 位。

对底稿的修正：
- 水色不在 water.js 一处。白天水色由 main.js:205–221 的补丁和 TIMES[0].water 决定，底稿却禁止 tone 包改它，又把水色派给不能碰 main.js 的 ground-water 包。现在两包各管一半，共用一组验收数。
- 水色目标改了。底稿要求开阔水面 #2a3a2e–#36483a，那只对得上 y08 的岸荫；y09、y10、y11 的开阔水面是 #5d7465 一档。
- 驳岸石、板桥木料不在 places/shore.js：驳岸在 details.js:243 与 terrain.js:304，木料在 details.js:37 与 places/pondBridges.js。ground-water 包的文件清单相应改了。
- 石灯在 main.js:566–574，归 tone 包。
- 三角形基线改用本次实测（zhedai 4.59M，底稿写的 7.44M 已过时）。
- 朱红实测中位 #683a33–#85372f，不算过饱和，底稿的「压红柱」一条撤掉，只留朱栏做旧。

Codex 自定标准里没做到的：plan_v3 的 L1、L2、L3、L5、L6、L7 都没落到 layout.json（A12）；草淡出 34 m（实际 12 m）；灰瓦 #8c8c92 与竹叶 #58634b 色值；p95 195–230。牌坊冲天式做到了。

未入包：方位修订（A12）、室内（A13）、人物重做。先把外景观感拉过线。

帧率：本次测量时 1 分钟负载 6–125（别的任务占用），读数作废，不能据此判断是否达标。

清理：本次自己的探测跑图（inside、station-review 各一次）和临时拼图已删除，loop/runs 里只新增了 20261218-070130 这一份基线。loop/runs 里还有 180 多个历史目录共约 3.4 GB，不是本次产生的，没有动。

## 问题清单

### P0：一眼就假

#### A01

- 画面：30 m 外的乔木是卡通团块：每个叶团是一块边缘带深色描边的平涂色片，细杆顶着几个圆头。树冠没有暗部：实测树冠像素暗四分位 #58644e、中位 #6f7c61、亮四分位 #738064，三档几乎同色。
- 哪里看：w_pond_bank、paifang、zhengdian_front、qinfangting_eye、overview；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/w_pond_bank.png
- 对照：参考 y05/y08 背景乔木暗四分位 #292f1d–#2c3823、中位 #454d34–#475538、亮四分位 #687756–#707959，叶团分层、轮廓破碎透天。plan_v3 4.4 植被分层；docs/r9/README 自认「树叶能辨出程序模型特征」。
- 代码根因：web/src/flora.js:1784 lodSet(...) 在 33 m（槐/榆/庭槐）或 45 m 就切到 -far 壳体；flora.js:561 cards(…far) 把卡片铺在椭球壳上，冠内无自遮挡；flora.js:292 clusterTexture 画了暗色描边；flora.js:198 bledTexture 用平均色填透明边；flora.js:109–122 foliageLit 透射项 vec3(1.0,1.05,0.85)×0.25 把背光面照亮；flora.js:1690 cardMat 默认 trans 0.25。

#### A02

- 画面：垂柳是荧光黄绿的点线。实测柳冠暗四分位 #696f43、中位 #777d4d、亮四分位 #8e9362，比相邻乔木还亮；柳丝是一串离散色点，看不到叶片。
- 哪里看：w_willow、qinfangting_eye、w_road_tree、w_pond_bank；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/w_willow.png
- 对照：参考 y08 左侧垂柳暗四分位 #11150e、中位 #272c1d、亮四分位 #5f6641，千丝成帘、内部很深。LOOK.md 平均饱和度 0.20–0.26（w_road_tree 实测 0.254 贴上限，靠的就是柳）。
- 代码根因：web/src/flora.js:872 strandTexture（叶片画成稀疏色点）；flora.js:989–990 strandMaterial（alphaToCoverage + alphaTest 0.20，2×MSAA 下成点阵）；flora.js:1748–1749 柳丝 foliageLit trans 0.25；flora.js:1761 柳 LOD 27 m。

#### A03

- 画面：白天天空是一块无结构的灰板（上 15% 画面亮度 p5–p95 只有 163–185，中位 #a7adb4），地平线上还有一条波浪顶的灰带，高过远树，像一堵烟墙；暮色里同一条灰带更明显。
- 哪里看：qinfangting_eye、zhengdian_front、w_pond_bank、dusk；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/qinfangting_eye.png
- 对照：参考 y05 天空 p5–p95 170–199、中位 #b5bdc8，有薄云亮面、暗底和淡蓝云隙；y09/y10 是有层次的阴云。LOOK.md 第 3 节「薄霾」、远景空气透视。
- 代码根因：web/src/sky.js:186–191：cloud = smoothstep(0.36,0.64,n)，gap = base×(0.965,0.985,1.015)、veil = base×1.06，云与云隙只差约 6–9%。web/src/backdrop.js:553–554 两圈 ringStrip（r=1500 top 210 kind 1；r=600 top 52 kind 0），backdrop.js:104–105 颜色 mix(forest,uFog,haze)*0.85 比天空暗一档，于是读成灰带。

#### A04

- 画面：墙外是白模：林冠是一颗颗光滑的绿色圆球和挤出团块，民居是成片的灰色平顶板。俯瞰镜头上三分之一全是这个。
- 哪里看：overview、plan_top、daoxiang、hengwu、zhengdian；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/overview.png
- 对照：plan_v3 第 6 节航拍机位；LOOK.md 第 4 节「墙外是古城民居」。参考 y11、y12 航拍远景是连片深绿林带融进薄霾，看不到单个几何体。
- 代码根因：web/src/backdrop.js:466–467 addCanopy 用 IcosahedronGeometry(1, detail) 实例，518–520 三次调用；backdrop.js:119–150 houseGeometry 屋顶坡高只占总高 0.44、屋面色 #5a5e60 与墙色 #8a8a86 接近；backdrop.js:313–322 白天分支把屋面和墙都压成 0.57–0.62 的同一档灰，坡面明暗只剩 0.84–1.0。

#### A05

- 画面：屋面近远两套颜色。近景背阴屋面是深藏青色的塑料管（yihong_in 屋面中位 #323a43，每垄一侧一条浅灰亮边）；35 m 外切成平板，正殿屋面中位 #7c7e7f，上面是茶色和紫灰色的水彩状云斑；zhengmen_eye 右半屋面有摩尔纹。正殿正脊是一条没有线脚的灰板，吻兽是一团。檐口有六角勾头，看不到滴水。
- 哪里看：yihong_in、zhengdian_front、zhengmen_eye、roof_close、paifang；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/yihong_in.png
- 对照：plan_v3 4.1 灰瓦受光 #8c8c92、4.3「筒瓦带横向瓦节、逐瓦明度差、垄沟积灰苔」。参考 y05 灰瓦中位 #6d6e6a，中性暖灰，逐垄明暗细密，檐口是红色连檐加灰色瓦当齿线；y08 瓦面带苔色。
- 代码根因：web/src/arch.js:451 tileF = tilePBR('#5e676e') 底色偏蓝；main.js:177 fill 颜色 #8ea4cc 强度 0.25 把背阴面染成藏青；arch.js:1110–1115 roofLevel 在 24 m（小式）/35 m（大式）切到 level 0 平板；arch.js:146–159、188–189 farHall 分支的 pale×vec3(0.24,0.14,0.02) 与 stain×vec3(0.28,0.24,0.35) 带色相，是茶色和紫灰云斑的来源；arch.js:905 ridgeTube、962 wen() 正脊与吻兽；arch.js:1417–1460 勾头鼓面与滴水。web/src/textures.js:542–571 tileField/tilePBR。

### P1：明显拉低质感

#### A06

- 画面：白天反差不足。檐下和门扇是中灰褐，不够深（zhengmen_eye 檐下区域中位 60/255，w_zhengdian 66/255）；高光又不亮（全部白天视角 p95 只有 166–190）；paifang p50 161、zhengdian_front p50 146。
- 哪里看：zhengmen_eye、w_zhengdian、paifang、zhengdian_front；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/zhengmen_eye.png
- 对照：loop/config.json _exposure：p5 28–50、p50 105–135、p95 195–230。参考 y05 檐下中位 36/255（#272221），全画面 24/138/199。
- 代码根因：web/src/main.js:1225–1228 白天分支加法提亮：shadowLift 0.016–0.036、+0.05·smoothstep(0.21,0.32,y)、+0.065·smoothstep(0.54,0.76,y)；main.js:1230 air 0.099；main.js:305 白天 uToe = 0、main.js:304 uContrast = 0；main.js:176–177 exp 1.20、env 1.15、fill 0.25。

#### A07

- 画面：中轴广场和月台是近乎无缝的灰白平面（paifang 广场区域 p5–p95 141–181，饱和度 0.051）；月台和踏跺是整块白盒，没有条石缝；牌坊白石是均匀米白，云纹像印上去的，柱头像蒜头。正门前院同一种材质却有缝有色差（zhengmen_eye），因为那里另铺了御路和边石。
- 哪里看：paifang、zhengdian_front、w_zhengdian、zhengdian；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/paifang.png
- 对照：LOOK.md 第 3 节「院心是大块灰石或方砖铺地」「一切有做旧」；plan_v3 4.3 铺地、L4「码头—牌坊—月台之间满铺方石」。参考 y05 广场是深灰小方砖加浅色条石御路，两种铺装一眼分开。
- 代码根因：web/src/places/axis.js:475 整个广场只有一块 A.pavement(52,30,MAT.paving,3)，没有御路和边石；对照 web/src/places/entrance.js:174–178 前院铺了 paving + marble 御路 + stone 边条。web/src/arch.js:565 MAT.paving tint #d8d8d4 过亮；web/src/pbr.js:235、295–329 铺地缝只有 12 mm 核加滤波阴影，掠射角下消失；axis.js:423 月台是单个 BoxGeometry(34, court.top, 13.4)；axis.js:485–531 paifangMaterials、558 paifangGeometry。

#### A08

- 画面：地面不成立。草叶只铺到相机周围 12 m，之外是一片灰绿色的平涂地面（w_road_tree、w_willow）；俯瞰草地是均匀的浅草绿（中位 #77825d）；园路两侧有 1 m 左右的米色沙带（cuizhang、xiaoxiang）；墙根是沙带接平涂绿地（wall_base）。
- 哪里看：w_road_tree、w_willow、overview、plan_top、wall_base、cuizhang；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/w_road_tree.png
- 对照：plan_v3 4.6「草淡出 ≤ 34 m」、4.4 地被「倒伏的长麦冬、杂草夹落叶、苔」「树下是裸土加落叶」。参考 y08 岸边草地中位 #43462c、暗四分位 #22291a，密实带苔。
- 代码根因：web/src/grass.js:19–20 GRIDS：near 15500 丛淡出 8–8.8 m，mid 2000 丛淡出 10–12 m，没有更远的层；web/src/terrain.js:236 grass #4c6131 / moss #41532f 两色相近，612–614 只用两层 fbm 混合；terrain.js:228–232 uCanopy 把树下压成灰绿而不是土色；terrain.js:103–112 wornShoulder 沙带宽到 1.2 m，685–686 beaten 颜色 vec3(0.1946,0.1590,0.1070) 过浅，790 行混入。

#### A09

- 画面：水是深瓶绿的一整块，不映天（ouxiang 水面中位 #2d3e30，w_pond_bank 开阔水面 #36473a）；倒影是低分辨率的清晰镜像，边缘有锯齿；沁芳桥右侧水面有一簇白色平行弧线；驳岸石垫在一片米色土坡上，没有湿暗带和水草。
- 哪里看：w_pond_bank、ouxiang、qinfangting_eye、zhedai、overview；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/w_pond_bank.png
- 对照：参考 y09/y10 人眼高度开阔水面中位 #5d7465–#647674（映天的灰绿），y11 航拍 #537271，只有 y08 岸荫下是 #1c291e；倒影被水波拉成水平丝。plan_v3 4.1 水 #728596–#969875、4.3「水线上方 20–30 cm 湿暗带」。
- 代码根因：web/src/water.js:343 fr = mix(fres, min(fres,0.06), nearView*lvl) 把俯视菲涅耳压到 6%；water.js:314 skyGain；web/src/main.js:205–221 白天补丁再把 skyGain 压到 (0.43,0.51,0.39)/(0.23,0.26,0.21)、knee 0.024；main.js:177 water [#22352c,#3d5546]。main.js:1255–1256 反射 RT 只有 0.4 倍分辨率、multisample 0；water.js:330–334 倒影扰动 ruv 只留 (0.15,0.42) 倍。白弧线疑为 water.js:375–382 泡沫或 web/src/dynamics.js:489–495 鱼吻水环（opacity 0.2、#b9c4c2），需 Codex 开关确认。岸坡颜色在 web/src/terrain.js:776–790（shoreK、vergeC、beaten）；驳岸石在 web/src/details.js:243 buildBankRocks 与 terrain.js:304 buildRevetment。

#### A10

- 画面：雪天屋面是白色细条纹板，没有积雪厚度和雪檐；墙帽也是同样的条纹；红梅只有枝头零星红点。
- 哪里看：snow_longcui；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/snow_longcui.png
- 对照：research/yuanwen/ch049.txt「十數株紅梅如胭脂一般，映著雪色」；LOOK.md 第 4 节雪：「冷灰白配朱红和红梅点缀」。
- 代码根因：web/src/snow.js:12 snowify 只在片元里换颜色，屋面法线仍是瓦垄，所以成条纹；arch.js:1208 snowOverhang 0.024 m 太薄。web/src/plum.js flowers()（plum.js 共 101 行）花卡小且稀；flora.js:1790 梅花 cardMat。

#### A11

- 画面：竹叶上有一层网点（屏门状抖动），竹叶和竹竿是发白的薄荷灰绿；竹后的檐下出现一条黄色横带。
- 哪里看：xiaoxiang_in、w_xiaoxiang_court、rain_xiaoxiang；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/xiaoxiang_in.png
- 对照：plan_v3 4.1 竹叶 #58634b；参考 y07 窗外竹叶边缘干净。
- 代码根因：web/src/flora.js:163 a2c()、flora.js:1984 竹叶材质 alphaToCoverage + alphaTest 0.3、color 0xb6d69d；web/src/main.js:1153 主 RT 只有 2×MSAA，alpha-to-coverage 只有 3 级覆盖率，所以成网点。

#### A12

- 画面：plan_v3 2.2 的方位修订大多没有落到 layout.json：紫菱洲仍在 (52,−58)（L1 要求约 (−8,−13)）；芦雪广仍在 (−40,−2)（L2 要求 (−41,−15) 临水）；凸碧仍在 (−50,−96)（L3）；zhushan 仍 h17 r42（L5 要求 h24 r46 加余脉）；water 没有 pools（L6 沁芳池）；cuizhang_hill 仍 r18（L7 要求山屏宽约 70 m）。牌坊已改成四柱三间冲天式，这条做到了。
- 哪里看：overview、zhuijin、luxue、cuizhang；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/overview.png
- 对照：research/plan_v3.md 2.2 表 L1–L3、L5–L7 及 2.5 改动清单。
- 代码根因：web/src/layout.json 与 research/layout.json（两者逐字节一致，已核对）places[zhuijin|luxue|tubi]、hills、water。本轮不入包：先把观感拉过线，方位改动牵动路网与导览，单开一轮。

#### A13

- 画面：室内像平涂布景：墙面和地面无材质，怡红院地毯是高饱和青绿，挂画是扁平卡通人物，蘅芜苑近乎空房，正殿柱子是均匀亮红。（node loop/inside.mjs 复拍 xiaoxiang、yihong、hengwu、zhengdian 四间后亲眼看过，探测图已按护栏删除；可用同一命令重拍。）
- 哪里看：yihong_in；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/yihong_in.png
- 对照：参考 y06、y07 室内：窗光有方向，木器有包浆和高光，织物有纹理，浅景深。docs/r9/README「室内摆件密度…需另作近景对照」。
- 代码根因：web/src/interiors.js（1135 行）与 web/src/roomLight.js。本轮不入包。

#### A14

- 画面：帧率未证实。本次基线 59 个视点里多数低于 30 fps（全局 16.4、最低 11.9），但测量时 1 分钟负载在 6–125 之间，是别的任务（Blender、ffmpeg）占用，不能据此下结论。draw call 偏高：qinfangting_eye 707、plan_top 701、overview 695、rain_court 682、zhengmen_eye 597。
- 哪里看：overview、rain_court、zhengmen_eye；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/overview.png
- 对照：护栏 fps ≥ config.fpsBudget（30）；plan_v3 4.6 minFps ≥ 31、global ≥ 45。
- 代码根因：web/src/main.js:1382 条件 now − reflLast.capturedAt < 500 使静止镜头每 500 ms 重拍一次倒影；main.js:1371 changed 里的 renderer.shadowMap.needsUpdate 可能长期为真。loop/run.mjs:97、138 每视点只采一次 fps，manifest 不记录负载。

### P2：细节

#### A15

- 画面：假山表面是均匀的米色碎斑，像迷彩；洞口够深，这点成立。
- 哪里看：rock_close、cuizhang、hengwu_gate；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/rock_close.png
- 对照：LOOK.md「石面苔斑水渍」；plan_v3 4.3 山石「横向层理加孔洞」。
- 代码根因：web/src/rocks.js:572 lichen_rock 扫描贴图全表面混入；rocks.js:686–702 苔的 habitat/mossN 只弱依赖朝向。

#### A16

- 画面：板桥和折带桥的桥面、桥桩是均匀浅肉色，看不出板缝和水渍；朱栏是均匀的一档红（受光 #a44d44、中位 #85372f），没有褪色和积尘。
- 哪里看：w_willow、w_pond_bank、ouxiang；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/w_willow.png
- 对照：LOOK.md「漆面褪色起皮」；参考 y05 朱栏顶面发灰、柱头绿漆有磨损。
- 代码根因：web/src/details.js:37–67 oldWoodMat 底色 (101,85,69) 在 exp 1.2 下发肉色，无板缝；web/src/places/pondBridges.js:31 plank()、71 pondBridge、179 foldedBridge；朱栏材质 web/src/arch.js:548 MAT.redRail 与 271–315 lacquerWeather。

#### A17

- 画面：沁芳桥头的风灯是棕色方盒加四棱锥顶，立在一根方石柱上，白天像未完成的占位体。
- 哪里看：qinfangting_eye、rain_qinfang；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/qinfangting_eye.png
- 对照：plan_v3 4.3、LOOK.md 做旧；参考 y05 小品都有线脚。
- 代码根因：web/src/main.js:566–574：BoxGeometry(0.34,0.46,0.34) 灯箱、ConeGeometry(0.3,0.2,4) 顶、BoxGeometry(0.24,1.55,0.24) 柱。

#### A18

- 画面：白天验收截图里有 Q 版大头人物；稻香村的鸡是低模多面体。它们干扰写实度判断。
- 哪里看：qinfangting_eye、yihong_in、rain_court；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/qinfangting_eye.png
- 对照：用户本轮目标质感（写实）；docs/r9/README 自认「人物皮肤能辨出程序模型特征」。
- 代码根因：loop/run.mjs 截图时没有关闭人物的开关；web/src/main.js:1649 setupPeople 默认开启；鸡在 web/src/dynamics.js。人物重做不在本轮。

#### A19

- 画面：花廊藤叶是低模三角片，花是几片色块；折带桥下水面漂着白色圆片，看起来像白色的睡莲叶而不是落花。
- 哪里看：w_yihong_court、zhedai；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/w_yihong_court.png
- 对照：参考 y04、y08 近景植物是真实叶形；第二十三回落花意象。
- 代码根因：web/src/places/flowerWalk.js spray() 的叶片与花实例；web/src/flora.js:1810 discMesh(buckets.petals, '#f3b6c2', 0.12, …)、flora.js:2138 discMesh。

#### A20

- 画面：暮色里树冠被抬成灰白，没有剪影；地平线同样有灰带。
- 哪里看：dusk；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/dusk.png
- 对照：LOOK.md 第 4 节黄昏；research/look/dusk.jpg 目标图 p5 6、p50 49。现状 35/82/136。
- 代码根因：web/src/main.js:1238 if (uDusk) c += vec3(0.079,0.084,0.093)*(1.0 − smoothstep(0.23,0.50,l))。

#### A21

- 画面：两个门前步行机位被门扇挡住：画面大半是平涂的孔雀绿门板和放大的门钉。
- 哪里看：w_hengwu_gate、w_xiaoxiang_gate；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/w_hengwu_gate.png
- 对照：plan_v3 第 6 节机位：门前应看到门内景。
- 代码根因：loop/config.json 第 596、598 行机位 pos 落在门扇开启范围内；门扇与门钉在 web/src/arch.js:2352–2377。

#### A22

- 画面：前景树干在分叉处鼓成一个瓶肚；w_willow 右侧树干顶端有一个缺口状截断面；树皮偏浅灰黄。
- 哪里看：w_road_tree、w_willow；/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan/loop/runs/20261218-070130/w_road_tree.png
- 对照：参考 y08 树干灰褐、分叉自然收细。
- 代码根因：web/src/flora.js:1037、1063、1118 主干与节瘤（barkTint gain 1.25/1.38）；flora.js:1659 barkTintFor 柳 ×1.46。

## 修改单

四张单子的可写文件两两不相交；main.js 只归 tone-sky-reflect。

### tone-sky-reflect：天空云层与地平线、墙外林带和民居、暗部与高光、水色映天、倒影分辨率与缓存、风灯、跑图记录负载

- 对应问题：A03、A04、A06、A09、A14、A17、A18、A20、A21
- 可写文件：`web/src/main.js`、`web/src/sky.js`、`web/src/atmosphere.js`、`web/src/backdrop.js`、`loop/run.mjs`、`loop/config.json`
- 需要的 CC0 贴图：Poly Haven kloppenheim_03_puresky（天空 jpg，4096×1024，242 KB）。已下载在 loop/codex/r3/kloppenheim_03_puresky_sky.jpg，登记行在 loop/codex/r3/cc0_line.txt；尚未拷入 web/public/hdri，也未写进 assets/CC0_SOURCES.md，由监工带入。
- main.js 接线：本包拥有 main.js。其他包若需要接线会把 import 和调用行写在回复里，由本包或整合者落到 main.js。
- 验收视角：zhengmen_eye、qinfangting_eye、w_pond_bank、w_zhengdian、zhengdian_front、paifang、overview、plan_top、ouxiang、dusk、night、yuanxiao、snow_longcui、rain_zhengmen、w_hengwu_gate、w_xiaoxiang_gate

**修改单正文**

目标：只看 research/ref_video/ymy/y05.jpg、y08.jpg、y09.jpg、y11.jpg（不许拷进 web/）。薄云天光，天空有云的亮面和暗底；地平线没有灰带；墙外是连片林带，不是圆球和灰板；檐下够深、白石够亮；水面映天。基线图在 loop/runs/20261218-070130/。上一版原始单子 loop/codex/r3/tone-sky-reflect-1.md 可参考，数值以本单为准。

1. 天空（web/src/sky.js:174–191）。白天可见天穹改采样 web/public/hdri/kloppenheim_03_puresky_sky.jpg（Poly Haven CC0，4096×1024 上半球；监工从 loop/codex/r3/ 拷入并登记）。照抄 162–173 行非白天分支的 tSky 采样写法。去饱和到 0.45–0.55；亮度压缩 mix(mean, l, 0.5)；d.y < 0.12 渐混 uFog；太阳亮斑对齐场景太阳方位（az 40）并 clamp。光照仍用 kloofendal_misty_morning HDR，不换。验收数：画面上 15% 天空区域 p95−p5 ≥ 28/255（现 22），中位在 #aab4c0–#b8c0ca，能指出云的亮面、暗底和淡蓝云隙。
2. 远山与林线（web/src/backdrop.js:553–554、104–105）。相机高度 < 12 m 时，两圈 ringStrip 的顶不超过地平线上 1.5°，超出部分 discard；白天颜色与同高度天空亮度差 ≤ 8/255；顶部轮廓用低频 fbm，不要规则波浪。暮分支同样处理。
3. 墙外林冠（backdrop.js:466–520 addCanopy）。IcosahedronGeometry 圆球换成每丛 3–5 个错位、压扁（y 0.45–0.65）、非等比、互相重叠 30–50% 的叶团，顶面用世界坐标噪声调亮度 ±15%，轮廓破碎；颜色暗四分位 #2c3823、中位 #475538。draw call 增加 ≤ 3，三角形 ≤ 现有三组的 1.5 倍。
4. 墙外民居（backdrop.js:119–150 houseGeometry、313–322 白天分支）。屋顶坡高提到总高的 0.5 以上（坡度约 27–30°），屋面 #55595c、墙 #8f8a82，两者亮度差 ≥ 30/255；白天分支里坡面明暗范围从 0.84–1.0 放到 0.6–1.0；60% 以上的房子被林冠遮到只露屋脊。overview 上缘不许再读成平顶灰板。
5. 调色（web/src/main.js:1221–1233）。删掉 0.05*smoothstep(0.21,0.32,y) 和 0.065*smoothstep(0.54,0.76,y)；shadowLift 上限 0.036→0.012，y < 0.10 不加；air 0.099→0.04。之后加 c = mix(c, c*c*(3.0-2.0*c), 0.18)。main.js:305 白天 uToe 0→0.03。main.js:176–177：exp 1.20→1.14，env 1.15→1.0，fill 强度 0.25→0.16、颜色 #8ea4cc→#a3adbd（背阴面不许发藏青）。这些是起点，以下面分位数为准。
6. 暮（main.js:1238）：加法提亮减到 vec3(0.03,0.032,0.036)，树冠成深色剪影，地平线暖橙保留。
7. 水色（main.js:205–221 与 177 行 water）。白天 skyGain 从 (0.43,0.51,0.39)/(0.23,0.26,0.21) 提到约 (0.66,0.72,0.66)/(0.40,0.44,0.40)；knee 0.024→0.06；water 改 ['#1c2a22','#34483c']。ground-water 包会同时放开 water.js:343 的菲涅耳上限，两边共同的验收数：w_pond_bank 开阔水面中位 #4f6358–#66786c，ouxiang/overview 水面中位 #45594f–#5a6e62，岸荫和荷叶下仍是 #1c291e–#2e3d30。
8. 倒影（main.js:1255–1256、1360–1390）。reflectionScale 0.4→0.6，multisample 0→2（或保持 0 但对倒影采样做 2×2 模糊）；去掉 1382 行的 500 ms 强制重拍，白天静止不重拍，只在 changed、移动、转向时重拍，走动隔帧，夜间静止每 16 帧。检查 1371 行 shadowMap.needsUpdate 是否长期为真，必要时改显式脏标记。
9. 风灯（main.js:566–574）。方盒换成：石柱加柱础和柱头线脚（八角，0.22 m 径）；灯室四面木框糊纸（框 0.03 m，纸面内缩），攒尖顶带宝珠和四条垂脊。材质用现有 MAT.marble 和 MAT.beamPlain，不新增贴图。
10. 人物开关。main.js 加只读 URL 参数 people=0（不改默认游玩行为），loop/run.mjs 默认带上，--people 才显示。
11. loop/run.mjs：每视点采两次 fps（各 1500 ms，间隔 200 ms），取较高值写 fps，另写 fpsReads 与 load1；manifest 顶层加 loadavg、loadavgEnd；开始时 loadavg[0] > 4 写 noisy: true 并在控制台告警。字段只加不减。
12. loop/config.json 第 596、598 行：w_xiaoxiang_gate、w_hengwu_gate 的 pos 沿视线后退 2.5 m，让门扇不贴脸；其余机位不动。

禁止：改 fpsBudget；用参考帧做贴图；动本包以外的文件；git commit。

**验收标准**

白天 zhengmen_eye、qinfangting_eye、w_pond_bank、paifang、zhengdian_front：p5 24–45，p50 105–135，p95 190–225；zhengmen_eye 檐下区域（画面 x 8–40%、y 34–56%）中位 ≤ 45/255。天空上 15% 区域 p95−p5 ≥ 28，能指出云的亮面和暗底，地平线没有高出树梢的灰带。plan_top 墙外数不出圆球；overview 上缘没有平顶灰板。w_pond_bank 开阔水面中位 #4f6358–#66786c，倒影边缘无锯齿。dusk p50 55–75，树冠是剪影。night p50 18–26；雪、雨 p50 相对基线变化 ≤ 10。静止镜头 calls：zhengmen_eye ≤ 600、zhedai ≤ 540、w_pond_bank ≤ 380、qinfangting_eye ≤ 620。manifest 含 loadavg；loadavg < 4 时每个视点两次读数的较高值 ≥ 30；errors 0。白天截图里没有人物。两个门前机位能看到门内。

### flora-3：中距离树冠有暗部和透天孔洞、柳色与柳丝、竹叶网点、树干、红梅、落花与藤叶

- 对应问题：A01、A02、A10、A11、A19、A22
- 可写文件：`web/src/flora.js`、`web/src/plum.js`、`web/src/seasonalFlora.js`、`web/src/places/flowerWalk.js`
- 需要的 CC0 贴图：无（用仓库已有的 leafset009、leafset010）。
- main.js 接线：无。
- 验收视角：paifang、zhengdian_front、w_pond_bank、overview、yihong、xiaoxiang、xiaoxiang_in、w_xiaoxiang_court、w_road_tree、w_willow、qinfangting_eye、zhedai、dicui、dusk、snow_longcui、w_yihong_court、rain_xiaoxiang

**修改单正文**

目标：只看 research/ref_video/ymy/y05.jpg、y08.jpg（不许拷进 web/）。30–200 m 的乔木要像参考背景里的树：叶团分层、轮廓破碎透天、看得到枝干，最要紧的是树冠里有暗部。上一版原始单子 loop/codex/r3/flora-3-1.md 可参考，数值以本单为准。

实测差距（基线 loop/runs/20261218-070130/）：我们的树冠暗四分位 #58644e、中位 #6f7c61、亮四分位 #738064，三档同色；参考是 #2c3823 / #475538 / #687756。柳：我们 #696f43 / #777d4d / #8e9362，参考 #11150e / #272c1d / #5f6641。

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

可用现成贴图：web/public/tex/nature/leafset009、leafset010（已登记）。不许新下载贴图。

禁止：恢复绿色钳制；让树冠出现近黑星形团块；改竹子株形；动本包以外的文件；git commit。三角形每个验收视点 ≤ 基线 1.15 倍（基线：overview 5.52M、zhedai 4.59M、w_pond_bank 3.83M、w_willow 3.92M、w_road_tree 4.38M、dusk 3.65M、qinfangting_eye 6.43M），超了先减远档卡片数。回复里给出每棵树三档的三角形数。

**验收标准**

paifang、zhengdian_front、w_pond_bank 背景乔木：能指出至少三层叶团和露出的枝干，轮廓内有透天孔洞，没有圆头和深色描边；树冠暗四分位 ≤ #343f2a、中位 #48563a–#56643f、亮四分位 #6a7a55–#74805c。overview 每个树冠有受光面和背光面。w_willow、qinfangting_eye 柳丝是连续枝叶不是点线，柳冠中位 #4a5230–#5a6238。xiaoxiang_in 竹叶没有网点。w_road_tree 树干分叉不鼓肚，w_willow 没有截断面。snow_longcui 红梅一眼可见，红色像素 1.5–4%。zhedai 水面没有圆片。w_yihong_court 藤叶不是三角片。三角形 ≤ 基线 1.15 倍；fps ≥ 30（负载 < 4 时测）；errors 0。

### roof-paving-stone：屋面近远统一成中性灰瓦、正脊与檐口、中轴铺地分御路与院心、白石风化、积雪厚度、朱栏做旧

- 对应问题：A05、A07、A10、A16
- 可写文件：`web/src/arch.js`、`web/src/pbr.js`、`web/src/textures.js`、`web/src/snow.js`、`web/src/places/axis.js`、`web/src/places/entrance.js`
- 需要的 CC0 贴图：可选，合计 ≤ 4 MB，由监工用 scripts/fetch_cc0.py 下载并登记 assets/CC0_SOURCES.md：ambientCG 一套 1K 方砖（PavingStones 系列，color/normal/roughness）用于院心；Poly Haven 一套 1K 陶瓦（roof_tiles 类）只取粗糙度和法线。程序贴图能过验收就不下载。
- main.js 接线：预期不需要。若积雪需要新的 uniform 或季节切换时的调用，优先复用 snow.js 现有导出（snowUniform、snowifyScene）；确要新增时把 import 行和调用行写在回复里，交给 tone-sky-reflect 包接到 main.js。
- 验收视角：paifang、w_zhengdian、zhengmen_eye、zhengdian_front、zhengdian、yihong_in、roof_close、bamboo_close、xiaoxiang_in、snow_longcui、rain_court、w_pond_bank

**修改单正文**

目标：只看 research/ref_video/ymy/y05.jpg、y08.jpg（不许拷进 web/）。灰瓦是中性暖灰，逐垄有细密明暗和积尘，檐口是一条红色连檐加灰色瓦当齿线；广场是深灰方砖，中间一条浅色条石御路；台基条石有缝和水渍。基线图在 loop/runs/20261218-070130/。

1. 屋面颜色统一（arch.js:451 tileF、104–190 tileWeather、textures.js:542–571）。
   - 底色 #5e676e（偏蓝）改中性暖灰 #66686a 一档。屏上受光屋面中位 #74777a–#8c8c92（plan_v3 4.1），背阴屋面中位 #44474a–#55585b，色相一致，B−R ≤ 8/255。现状 yihong_in 背阴屋面是 #323a43（藏青），zhengmen_eye 受光是 #797c7d，差太远。
   - 每垄侧面的浅灰亮边压掉：tileWeather 里 specular 0.035→0.02，垄背与垄侧的亮度差 ≤ 25%。
   - 远景平板（arch.js:1110–1115 roofLevel 的 level 0，24 m / 35 m 之外）：垄的明暗写进 albedo，一间 ≥ 20 垄在 mip 后仍可辨，60 m 处不许成一片平灰，也不许有摩尔纹（zhengmen_eye 右半屋面现在有）。近远切换处屏上亮度差 ≤ 6/255。
   - arch.js:146–159、188–189 farHall 分支：pale × vec3(0.24,0.14,0.02) 和 stain × vec3(0.28,0.24,0.35) 带色相，是正殿屋面茶色和紫灰云斑的来源。改成中性：只做明度 ±6% 的低频变化和沿坡向的雨痕（坡底略暗），不改色相。
2. 正脊与吻兽（arch.js:905 ridgeTube、962 wen）。正殿、正门、配殿的正脊加线脚：下层当沟、中层混砖两道、上层筒瓦盖脊，总高 0.4–0.5 m，侧面能看出三层；吻兽有张口吞脊的轮廓和背上的剑把，不是一团。垂脊收头清楚。zhengmen_eye 现在的取景裁掉了屋脊，不用为它改机位。
3. 檐口（arch.js:1417–1460）。勾头保留圆形瓦当面（现在是六角，segments 加到 10 以上）；勾头之间补滴水（如意形垂尖，垂下 6–8 cm）；瓦口下加一条连檐 #7a2a22，高 5–6 cm。全部实例化，60 m 外退成带齿形 alpha 的灰色齿线。
4. 中轴广场（places/axis.js:475）。现在只有一块 A.pavement(52,30,MAT.paving,3)。照 places/entrance.js:174–178 前院的做法拆成三种：院心方砖（0.48 m 见方，错缝，屏上中位 #8a8880）；中间御路条石宽 4.2 m（0.6×1.5 m 条石，屏上中位 #a8a59c，比院心亮一档）；御路两侧各一条 0.34 m 的深色牙子石。月台（axis.js:423 的单个 Box）顶面铺方砖，四周压面条石宽 0.5 m，立面分三皮条石有竖缝；踏跺每级是分块条石。
5. 铺地缝与污迹（arch.js:565 MAT.paving、pbr.js:235、295–329）。tint #d8d8d4→#b9b7b0；缝宽 8–10 mm，缝色比砖面暗 30%，写进 albedo，20 m 处仍能数出缝；块间亮度 ±6%；墙根、柱础、踏跺根 0.3–0.5 m 内压暗一档。验收数：paifang 广场区域（画面 x 7–93%、y 72–98%）p95/p5 在 1.35–1.6（现 1.28），中位 ≤ 150/255（现 167）。zhengmen_eye 前院不许退步。
6. 白石（axis.js:485–531 paifangMaterials、558 paifangGeometry，arch.js:544–546 MAT.marble）。底色 #c9c5bb 一档；加竖向雨痕（自顶向下的暗条，宽 2–6 cm，不透明度 ≤ 25%）、柱脚 0.4 m 泥污、雕纹凹处积尘压暗 20–30%（云纹要有 3–5 mm 的法线起伏，不能只是印色）。牌坊柱头改成云板加蹲兽或莲瓣柱头，不许是蒜头球。屏上 p95 ≤ 222，不许回到粗黑大理石纹。
7. 积雪（snow.js:12 snowify、arch.js:1208 snowOverhang）。雪天屋面法线不能再跟着瓦垄走：雪权重 > 0.5 的片元把法线混向坡面法线的 85%，只留垄的浅起伏；垄沟略暗；snowOverhang 0.024→0.08 m 并做圆角雪檐；正脊、垂脊、墙帽顶上加雪帽。雪面 #e4e8ec，阴影处偏蓝灰。snow_longcui 屋面不许再读成白色条纹板。
8. 朱栏做旧（arch.js:548 MAT.redRail、271–315 lacquerWeather）。顶面和横杆上沿积尘变浅发灰（向 #9a8f88 混 25%），柱脚 0.3 m 发暗，朝阳面褪色比例从 0.16 提到 0.3；整体中位保持 #7e3a33–#8c3f38，不许发橙。
9. 脊兽发白：yihong_in 右侧脊兽改到与脊同档深灰 #55595c。

可选贴图由监工下载（见 cc0_assets）。程序贴图能过验收就不用。

禁止：动 main.js、flora、terrain、water、layout.json；git commit。三角形每个验收视点 ≤ 基线 1.15 倍（基线：zhengmen_eye 5.09M、paifang 2.24M、zhengdian_front 2.19M、yihong_in 2.46M、roof_close 2.21M、snow_longcui 2.36M）；勾头滴水必须实例化并带距离裁剪。回复里写明实际改动的函数和行号。

**验收标准**

yihong_in 背阴屋面中位 #44474a–#55585b，zhengmen_eye 受光屋面中位 #74777a–#8c8c92，两者 B−R ≤ 8；zhengdian_front 正殿屋面能看出细密垄线，没有茶色或紫灰云斑，没有摩尔纹；檐口是红色连檐加灰色齿线，近景能看到圆勾头和滴水；正殿正脊侧面能看出三层线脚。paifang、zhengdian_front：广场能数出砖缝，御路与院心一眼分开，广场区域 p95/p5 1.35–1.6、中位 ≤ 150；月台立面有条石缝。牌坊白石能指出雨痕、柱脚泥污、凹处积尘，p95 ≤ 222，柱头不是蒜头。snow_longcui 屋面是连片的雪，有雪檐，不是条纹板。w_pond_bank 朱栏顶面发灰、柱脚发暗。三角形 ≤ 基线 1.15 倍；fps ≥ 30（负载 < 4 时测）；errors 0。

### ground-water：草铺到 34 m、地表三区、路边土带、岸坡与水草、菲涅耳映天与倒影拉丝、假山苔按朝向、旧木桥面

- 对应问题：A08、A09、A15、A16
- 可写文件：`web/src/terrain.js`、`web/src/grass.js`、`web/src/water.js`、`web/src/rocks.js`、`web/src/details.js`、`web/src/dynamics.js`、`web/src/places/pondBridges.js`、`web/src/places/shore.js`
- 需要的 CC0 贴图：无必需项。用仓库已有的 web/public/tex/nature/forrest_ground_01、brown_mud_leaves_01、leafy_grass。
- main.js 接线：预期不需要。grass.js 若因新增 far 层需要改 buildGrass 的返回值或每帧 update 的签名，保持现有签名不变优先；确要新增调用时把 import 行和调用行写在回复里，交给 tone-sky-reflect 包接到 main.js。
- 验收视角：w_pond_bank、w_willow、w_road_tree、zhedai、qinfangting_eye、ouxiang、dicui、overview、plan_top、xiaoxiang、cuizhang、rock_close、wall_base、liaoting、w_daoxiang

**修改单正文**

目标：只看 research/ref_video/ymy/y08.jpg、y09.jpg（不许拷进 web/）。岸边是密实的暗绿草地带苔和杂草；驳岸石直接入水，石缝里有水草；开阔水面映着天，岸荫下暗而深，倒影被水波拉成水平丝。基线图在 loop/runs/20261218-070130/。

保留：圆角叠石驳岸的石头形状成立，不要动坏。

1. 草的覆盖（grass.js:19–20 GRIDS）。现在 near 15500 丛淡出 8–8.8 m、mid 2000 丛淡出 10–12 m，12 m 外没有草。plan_v3 4.6 的预算是淡出 ≤ 34 m、草叶总数 ≤ 230k。改成三层：near 0–10 m（约 9000 丛 × 8 叶）；mid 8–20 m（约 4000 丛，每丛改 5 片更宽更高的叶）；far 18–34 m（约 3000 张草簇卡，每张 0.5–0.8 m 宽、0.25–0.4 m 高，用程序草簇贴图，alphaTest）。层间用抖动淡入淡出交叠 2 m。草叶根部暗、叶尖亮，高度 6–18 cm 有变化，加 15% 的枯黄叶。
2. 地表三区（terrain.js:236、612–614、228–232）。
   - 草地：屏上中位 #4d5a36–#5e6b42（现俯瞰 #77825d 太浅太匀），10–30 m 尺度有 ±8% 明暗和偏黄偏青漂移。草叶覆盖不到的地方底色与草同档，不露灰。
   - 树下（uCanopy 遮罩）：现在是灰绿平涂。改成深褐裸土加落叶，#4e4636 一档，用仓库已有的 web/public/tex/nature/forrest_ground_01 和 brown_mud_leaves_01 做细节，贴图尺度 2–3 m 一个重复，20 m 外仍看得出斑驳。
   - 苔地：北墙根 3 m 内、水边 2 m 内，#3f4d33 一档。
   overview、plan_top 上能指出三种区，没有圆斑。
3. 路边（terrain.js:103–112 wornShoulder、685–686 beaten、790）。米色沙带从约 1.2 m 收到 0.2–0.5 m，宽度随噪声变化；beaten 从 vec3(0.1946,0.1590,0.1070) 压到约 vec3(0.105,0.088,0.062)；边缘被草不规则咬进去。俯瞰不能读出一条浅色镶边。wall_base 墙根的沙带同样处理，并长出贴墙的杂草丛。
4. 岸坡（terrain.js:776–790 shoreK、vergeC、cutSoil、beaten；details.js:243 buildBankRocks；terrain.js:304 buildRevetment）。w_pond_bank 左下、qinfangting_eye 右侧的驳岸石垫在一片米色土坡上。先查清这片颜色来自哪一项，再改成：水线以上 0.2–0.3 m 是湿暗带（岸土和石头压暗 35%、粗糙度降到 0.35）；岸土是深褐湿泥 #4e463a；水线以下石头快速沉入水色。
5. 水草（places/shore.js:30–100 gardenPlants 可复用）。沿自然驳岸每 3–6 m 一丛菖蒲或芦苇类叶丛（细长叶卡，高 0.4–1.0 m，随机疏密），石缝里有；颜色比草地略暗。实例化，全园新增三角形 ≤ 15 万。栏板岸和码头不种。
6. 水面（water.js）。
   - 343 行 fr = mix(fres, min(fres,0.06), nearView*lvl)：上限 0.06 放到 0.22，让俯视和中等视角也映天；314 行 skyGain 相应调整。tone-sky-reflect 包会同时放开 main.js 里白天的 skyGain 和 knee。共同验收数：w_pond_bank 开阔水面中位 #4f6358–#66786c，ouxiang、overview 水面中位 #45594f–#5a6e62，岸荫和荷叶下 #1c291e–#2e3d30。
   - 330–334 行倒影采样：ruv = uv + (ruv − uv) * vec2(0.15, 0.42) 太弱。按法线扰动倒影 UV，水平方向强于垂直方向约 3:1，随距离加大；人眼高度下桥栏倒影应是断续的水平丝，不是清晰镜像。
   - 白色弧线：qinfangting_eye 桥右侧一簇白色平行弧线。先分别关掉 water.js:375–382 泡沫和 dynamics.js:489–495 鱼吻水环确认来源；泡沫只留在闸口和跌水 2 m 内，不透明度 ≤ 0.25、边缘柔化；水环不透明度 ≤ 0.08 或改成法线扰动。
   - 不许改 main.js 的倒影拍摄逻辑。
7. 假山苔（rocks.js:572、686–702）。lichen_rock 浅斑的权重乘上朝向和高度：法线 y > 0.6 的顶面和朝北面多，垂直受光面少（≤ 15% 覆盖）；悬挑下加竖向雨痕暗条；洞内保持现在的深度。rock_close 不许再是全表面均匀迷彩。
8. 木桥（details.js:37–67 oldWoodMat，places/pondBridges.js:31 plank、71 pondBridge、179 foldedBridge）。底色 (101,85,69) 压到 (86,72,58)，屏上受光 #7a6a56 一档；桥面按 0.18–0.24 m 宽分板，板间 5–8 mm 暗缝写进几何或 albedo，每块板亮度 ±7%；板端和桩脚水线上 0.3 m 有水渍压暗和青苔。
9. 鸡（dynamics.js:657 起）：稻香村的鸡是低模多面体，本轮只把法线改平滑并加一张羽色渐变，不重做模型。

禁止：动 main.js、flora.js、arch.js、layout.json；改水域和道路的平面位置（node loop/guide.mjs 走面不能断）；git commit。三角形每个验收视点 ≤ 基线 1.15 倍（基线：w_willow 3.92M、w_pond_bank 3.83M、w_road_tree 4.38M、zhedai 4.59M、overview 5.52M、qinfangting_eye 6.43M）；草叶总数 ≤ 230k。回复里写明岸坡米色的实际来源和白弧线的实际来源。

**验收标准**

w_willow、w_road_tree：前景到 30 m 看不到灰绿平涂地面，草被连续；树下是深褐土加落叶。overview、plan_top：草地中位 #4d5a36–#5e6b42，能指出草地、树下土、苔地三种区，路边没有浅色镶边。w_pond_bank、qinfangting_eye：驳岸石下没有米色土坡，水线上有湿暗带，石缝里有水草。w_pond_bank 开阔水面中位 #4f6358–#66786c，桥栏倒影是水平丝；ouxiang 水面中位 #45594f–#5a6e62。qinfangting_eye 水面没有白色硬弧线。rock_close、cuizhang：浅斑集中在顶面和背阴面，垂直受光面干净。w_willow 桥面能数出木板。node loop/guide.mjs 缺失 0、阻挡 0；控制台没有 [terrain] 警告；三角形 ≤ 基线 1.15 倍；fps ≥ 30（负载 < 4 时测）；errors 0。
