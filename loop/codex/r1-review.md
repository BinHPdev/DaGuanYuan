# R10 第 1 轮评审：问题清单与修改单

评审对象：分支 visual/r9，提交 b805611（R9）。本文只列问题和修改单，没有改任何代码。

- 现状基线：`loop/runs/20261218-004456/`（48 个机位，`node loop/run.mjs --tag "R10 r1 before"`）
- 补拍的第一人称、室内、雨雪暮夜：`loop/runs/20261218-004456/fp/`（40 张 jpg，`w_*` 是步行模式人眼高度，`e_*` 是轨道模式，`room_*` 是室内）
- 对照：`research/ref_video/ymy/y01..y12.jpg`（圆明园目标质感）、`research/look/*.jpg`、`research/plan_v3.md`、`research/look/LOOK.md`、`docs/r9/README.md`

## 先说结论

R9 现在的画面是「一张发灰发白的游戏截图」，离圆明园参考帧差的不是某一个构件，而是五件全局的事，按影响排序：

1. **光和曝光做反了。** 为了凑 LOOK 的 p5 ≥ 40，把天光补得太满（`env 1.8`、`fill 0.7`、`exp 1.24`），结果黑位被抬到 59–87，檐下几乎没有影子，整幅像蒙了一层牛奶。参考帧的 p5 是 20–57，暗部是有的，只是带蓝灰细节。
2. **天空是卡通积云。** 可见天空用的是 partly cloudy 的 HDRI 贴图，天顶 `#5f6f92`，参考帧是薄云遮日的 `#9ba3ad`–`#b5bec9`。
3. **植被又亮又灰、叶片是巨型卡片。** 树叶和草的屏上中位色 `#70775c`，参考帧是 `#29301f`–`#4a5b3f`，亮了一倍。叶卡边长 2–4 米，树只有 6–8 米高。
4. **地面是一张卡其色平毯，水是乳青色。** 地面中位 `#918f77`，没有草地、裸土、落叶的分区；水 `#6d7f81`，参考帧 `#3c5043`–`#576b5a`，倒影弱，荷叶是浅色平圆片。
5. **屋面和木构是贴图不是东西。** 屋面只有檐口一排 0.85 米长的真筒瓦，后面是平面法线贴图；檐下椽头、彩画是画着圆圈方块的平面条带；朱红发粉，绿柱偏青。

另有三件要让你知道的事：

- **性能护栏已经破线**：月夜 15 fps，元宵 29，翠嶂 29（门槛 30）。
- **plan_v3 的方位修订 L1–L7 基本没做**（紫菱洲、芦雪广、凸碧山庄都在旧坐标，主山仍是 17 米，沁芳池没有，翠嶂仍约 30 米宽）。本轮先修观感，方位放第 2 轮。
- **磁盘已满**：评审途中出现 `ENOSPC`，数据盘只剩几百 MB。`loop/run.mjs` 每跑一次全量写约 98 MB 的 png。下一步让 Codex 开跑前需要先腾空间，否则截图会写失败。

## 量化对照

白天、人眼高度（步行模式）的亮度分位和平均饱和度：

| 画面 | p5 | p50 | p95 | 饱和度 |
|---|---|---|---|---|
| LOOK.md 目标 | ≥ 40 | 110–140 | ≤ 235 | 0.20–0.26 |
| 圆明园 y05（宫门） | 24 | 137 | 198 | 0.17 |
| 圆明园 y08（柳岸） | 20 | 64 | 173 | 0.30 |
| 圆明园 y10（水中楼阁） | 57 | 150 | 183 | 0.13 |
| R9 `zhengmen_eye` | 68 | 157 | 195 | 0.13 |
| R9 `zhengdian_front` | 67 | 159 | 199 | 0.13 |
| R9 `fp/w_gate_in` | 59 | 134 | 189 | 0.18 |
| R9 `fp/w_zhengdian` | 64 | 141 | 186 | 0.21 |
| R9 `fp/w_pond_bank` | 82 | 133 | 183 | 0.19 |
| R9 `wall_base` | 125 | 166 | 215 | 0.10 |

R9 的 p50 有一半机位高于 LOOK 上限 140，p5 全部高于参考帧，p95 却到不了 200。也就是亮部不亮、暗部不暗，反差比只有 2.3–3.2。

屏上取色（中位数）：

| 对象 | R9 | 圆明园参考 |
|---|---|---|
| 天顶 | `#5f6f92` | `#9ba3ad`–`#b5bec9` |
| 树叶和草 | `#70775c` | `#29301f`–`#4a5b3f` |
| 朱红柱 | `#864b4d`（正殿）、`#673336`（怡红院） | `#602927`–`#7e3934` |
| 灰瓦 | `#929087` | 目测 `#55595b` 上下 |
| 水面 | `#6d7f81` | `#3c5043`–`#576b5a` |
| 地面 | `#918f77` | 草地 `#4a5b3f`，铺地 `#8a8782` |

## 问题清单

截图路径省略前缀 `loop/runs/20261218-004456/`。

### P0：一眼假，全局可见

| # | 看到什么 | 在哪 | 违反哪条 | 代码根因 |
|---|---|---|---|---|
| I01 | 天空是饱和蓝加一朵朵积云，云边发硬，像贴片 | `zhengmen_eye.png`、`fp/w_zhengdian.jpg` | LOOK 第 3 节「柔和阳光，薄霾」；y05、y09、y10 的薄云天 | `sky.js` 可见天空直接采样 `kloofendal_48d_partly_cloudy_puresky_sky.jpg`；`main.js:204` 白天 `skyGain 1.65`，`TIMES[0].sat 0.62` |
| I02 | 画面发灰发乳，檐下没有影子，立面像被正面平光打亮 | `zhengmen_eye.png`、`fp/w_zhengdian.jpg`、`wall_base.png` | LOOK「阴影蓝灰但有细节」、p50 110–140；plan 4.5「阴影约为受光面 1/4–1/3」 | `main.js` `TIMES[0]`：`int 9, env 1.8, fill 0.7, exp 1.24`；调色 `uContrast 0.105, uToe 0.012`（`main.js:239`）；`atmosphere.js` 雾底 `base 0.12` |
| I03 | 树是浅灰绿的叶片团，叶子比人头大，没有体积阴影；花是方块碎屑，能看到粉色实心椭球 | `qinfangting_eye.png`、`fp/w_road_tree.jpg`、`fp/e_qinfang_bank.jpg`、`fp/e_yihong_lacquer.jpg` | plan 4.4「花成簇成团，不出现碎屑」；README 自认「树叶能辨出程序模型」；y08 的乔木 | `flora.js` `cards()`：卡片边长 `size * r`，r 为 2–3.6 m；`desat(color, 0.28)`；`SPEC` 里乔木树干高 4.5 m；`treeTemplate()` 的 `blob` 内核外露 |
| I04 | 全园地面是同一种卡其色，草是稀疏的稻草色片，看不出草地、裸土、苔地 | `overview.png`、`plan_top.png`、`fp/w_gate_in.jpg` | plan 3.25 地被分区、4.4「树下是裸土加落叶」；LOOK 色板 | `terrain.js:224-232` 的草色经高曝光后全部发白；`grass.js` 叶片宽而平、无贴图 |
| I05 | 屋面像塑料波纹板：檐口一排粗筒瓦，往上突然变成平面条纹；瓦色浅暖灰；雨天整面高光条 | `roof_close.png`、`fp/e_xiaoxiang_gate.jpg`、`fp/e_hengwu_gate.jpg`、`fp/e_rain_xiaoxiang.jpg` | plan 4.3「筒瓦带横向瓦节、逐瓦明度差、垄沟积灰苔」；y05、y08 屋面 | `arch.js:736` `EAVE_TILE_GEO` 只有 0.85 m 长；`roof()` 主体是 `tileF` 法线贴图；`MAT.tile` 颜色 `#5f646a` 乘亮贴图后屏上 `#929087` |
| I06 | 水是乳青色，倒影淡，荷叶是浅色平圆片贴在水面，没有立叶 | `ouxiang.png`、`dicui.png`、`fp/e_pond_s.jpg`、`fp/e_pond_ouxiang.jpg` | plan 4.1 水色「橄榄绿褐，近镜面倒影」、4.4 荷「立叶、浮叶、枯叶、莲蓬」；y08、y09、y10 | `water.js:283-284` 散射项占 0.7–0.8；`main.js` `TIMES[0].water ['#2e5a52','#5f8f78']`；`flora.js` `lotusMeshes()`、`discMesh()` |
| I07 | 帧率低于门槛：月夜 15，元宵 29，翠嶂 29 | `manifest.json` | 护栏 fps ≥ 30；plan 4.6 minFps ≥ 31 | 未定位。夜间才掉，怀疑 `atmosphere.js` 灯笼点光、`main.js` 泛光和倒影刷新 |

### P1：近看穿帮，或者说到没做到

| # | 看到什么 | 在哪 | 违反哪条 | 代码根因 |
|---|---|---|---|---|
| I08 | 方位修订没落地：紫菱洲 (52,−58)、芦雪广 (−40,−2)、凸碧 (−50,−96) 都是旧坐标；主山 17 m；没有沁芳池；鸟瞰看不出山 | `overview.png`、`plan_top.png` | plan 2.2 的 L1、L2、L3、L5、L6 | `web/src/layout.json` 未改，`water` 没有 `pools` 字段 |
| I09 | 檐下是一条画着圆圈和方块的平面色带；包袱彩画里是几个三角形 | `bamboo_close.png`、`fp/e_yihong_lacquer.jpg`、`fp/w_corridor.jpg` | checklist g-eave、g-caihua；y05、y08 檐下 | `arch.js:659` `fasciaGeometry` 加 `textures.js` `eaveTexture2`、`beamPaint`、`richBeamTexture` |
| I10 | 朱红发粉，槛窗像肉色板；绿柱偏青偏亮；门板是夸张的竖条木纹，门钉是平面多边形 | `fp/w_zhengdian.jpg`、`fp/w_xiaoxiang_gate.jpg`、`fp/w_hengwu_gate.jpg` | plan 4.1 色值表；y05 的红、y08 的绿 | `arch.js:330` `lacquerRed '#8c323d'`、`lacquerGreen '#356663'`；`lacquerWeather()` 褪色过头；`textures.js:640` `woodPBR` 木纹对比 |
| I11 | 正殿整面是同一张菱花贴图平铺，没有进深；白墙平涂 | `fp/w_zhengdian.jpg`、`wall_base.png` | checklist g-door；README 自认「共用梁架和窗格」 | `arch.js:1026` `hall()`、`latticeFor()` |
| I12 | 岸边是光滑圆石堆和裸露的斜坡，水线没有湿带；折带桥下是噪点贴图拉伸的水泥坡 | `zhuijin.png`、`fp/e_zhuijin_shore.jpg`、`zhedai.png`、`liaoting.png` | plan 4.3 驳岸三级、「水线上方 20–30 cm 湿暗带」；README 自认「蓼汀右壁过平」；y08 岸石 | `places/shore.js`、`rocks.js`、`terrain.js` 岸坡 |
| I13 | 翠嶂像堆起来的面团，层理和孔洞不够；宽约 30 m，中间缺口见天 | `cuizhang.png`、`fp/w_gate_in.jpg`、`zhengmen.png` | plan L7「约 70 m，高 6–10 m」、3.2 验收 | `rocks.js:243` `massifGeometry`；`places/entrance.js`；`layout.json` `cuizhang_hill r 18` |
| I14 | 大观楼在殿后只露两个小屋顶，不比正殿高 | `zhengdian.png`、`fp/e_paifang.jpg`、`fp/e_pond_s.jpg` | plan L4「脊高 ≥ 19 m，高出正殿 ≥ 6 m」；README 自认 | `places/axis.js` |
| I15 | 墙外是平坦的卡其色平面，上面摆着玩具小房和棒棒糖树 | `overview.png`、`overview_n.png` | LOOK「墙外是古城民居」；y11 的远景林带 | `backdrop.js` `buildCity()`、`treeCardGeometry()`；`terrain.js:235` `outsideColor` |
| I16 | 雨夜和月夜整幅单色蓝灰，竹林一片死黑 | `rain_xiaoxiang.png`（p50 = 13）、`fp/e_rain_xiaoxiang.jpg`、`fp/e_dusk_yihong.jpg`（p5 = 1） | LOOK 第 4 节「天比地亮，暖灯是唯一暖光」；`research/look/rain_xiaoxiang.jpg` | `main.js` `TIMES` 雨和夜的 `grade.satLo`、`exp`；`atmosphere.js` 灯光范围 |
| I17 | 黄昏的树冠发黄绿，水面发白，没有暖到冷的天空过渡 | `dusk.png`、`fp/e_dusk_pond.jpg` | LOOK「地平线暖光过渡到上方淡蓝，长影」 | `main.js` `TIMES[1]` |
| I18 | 室内像游戏界面：平涂色块、卡通挂画、青绿花地砖；蘅芜苑和潇湘馆几乎是空屋 | `fp/room_yihong.jpg`、`fp/room_hengwu.jpg`、`fp/room_xiaoxiang.jpg`、`fp/room_zhengdian.jpg` | README 自认「室内摆件密度」；y06、y07 | `interiors.js`、`roomLight.js` |
| I19 | 垂柳主干是僵直的 Y 形，柳条稀、色浅 | `fp/w_willow.jpg`、`fp/e_willow_bank.jpg` | plan 4.4「截干老垂柳」；y08 左侧 | `flora.js:890` `willowTemplate()` |
| I20 | 步行视角是 62° 广角，近处变形，没有景深 | `fp/w_*.jpg` | LOOK 第 2 节「35 mm 镜头」 | `main.js:698`、`:756` |
| I21 | 茅草顶是噪点贴图的平板，檐口一刀切；土墙纯色 | `daoxiang.png`、`fp/e_luxue.jpg` | plan 3.7「墙头皆用稻茎掩护」 | `arch.js` `roof()` thatch 分支；`textures.js` `thatchTexture` |
| I22 | 验收机位大多是航拍，人眼机位不到 10 个，几张还被树叶挡住半屏 | `paifang.png`、`qinfangting_eye.png` | plan 6「每景三个机位」；LOOK「人眼高 1.6 m」 | `loop/config.json` |

### P2：次要

| # | 看到什么 | 在哪 | 代码根因 |
|---|---|---|---|
| I23 | 人物是大头 Q 版，和写实目标冲突 | `yihong_in.png`、`rain_court.png` | `people*.js` |
| I24 | 汉白玉牌坊、栏板、台基太干净，没有风化和接缝 | `fp/e_paifang.jpg`、`zhengdian_front.png` | `arch.js` `MAT.marble`、`pbr.js` |
| I25 | 雪景冰面是一块块色斑，屋面雪是平白板 | `fp/e_snow_pond.jpg`、`snow_longcui.png` | `snow.js`、`water.js` |
| I26 | README 自认的滴翠亭轮廓、藕香榭连续曲廊仍未补 | `dicui.png`、`ouxiang.png` | `places/pond.js`、`places/pondBridges.js` |

## 修改单

四张单子的文件两两不相交，可以并行。共同护栏：fps ≥ 30（全量 `run.mjs` 的 min）；控制台 0 错误；不改 `layout.json`；不 `git commit`；贴图只用程序生成或 CC0 并登记 `assets/CC0_SOURCES.md`；`web/public/tex` ≤ 60 MB，`hdri` ≤ 8 MB；参考帧不进 `web/`。

### 单 A：天空、光照、曝光、后期、镜头（sky-light-grade）

- 解决：I01、I02、I07、I15、I16、I17、I20、I22
- 独占文件：`web/src/main.js`、`web/src/sky.js`、`web/src/atmosphere.js`、`web/src/backdrop.js`、`loop/config.json`、`loop/run.mjs`
- 需要下载：Poly Haven HDRI `kloofendal_misty_morning_puresky` 或 `overcast_soil_puresky`（1k hdr 加 4096×1024 上半幅 jpg），替换白天的 `kloofendal_48d_partly_cloudy_puresky`。名称以站内实际为准；下不到也能做，见第 1 条的程序化路线。

要做的事：

1. 白天天空改成薄云遮日。`sky.js` 片元里对 `tSky` 加一次高 mip 采样（bias 4.5），按 0.7 混入，把积云边缘化成云幕；`uSat` 降到 0.35；`skyGain` 1.65 改 1.15。验收：画面顶部天空中位色在 `#a3adb8` 的 ΔE 10 以内，天空区域饱和度 ≤ 0.22，看不到轮廓清楚的云朵。
2. 白天光比重调。`TIMES[0]`：`int 9 → 6.5`，`env 1.8 → 1.15`，`fill` 强度 `0.7 → 0.25`，`exp 1.24 → 1.0`，`elev 42 → 38`；`sun.shadow.radius 2.5 → 4`。目标：铺地受光与阴影的亮度比 3.5–4.5 比 1，檐下 1 米内明显比墙身暗一档，阴影色相偏蓝灰。
3. 调色。白天 `uContrast 0.105 → 0.22`，`uToe 0.012 → 0.045`，`grade.sat 1.045 → 1.0`，`grain 0.015 → 0.02`。
4. 空气透视。白天 `fogS 120 → 45`，`fogD 0.0011 → 0.0016`，雾色取地平线天色。150 米外的屋顶对比度下降约三分之一，40 米内不起雾。
5. 白天数值验收（`zhengmen_eye`、`zhengdian_front`、新增人眼机位）：p5 28–50，p50 105–135，p95 195–230，饱和度 0.17–0.24。**这组数取代 LOOK.md 的 p5 ≥ 40**，请同步改 LOOK.md 之外的口径说明到 `loop/config.json` 的注释里（LOOK.md 本身不归本单）。
6. 雨、夜、暮。雨：p50 45–70，p5 ≥ 8，天空比地面亮，`satLo` 提到 0.9 让暖灯之外仍有一点冷暖差；竹林不许死黑。暮：太阳侧天空暖橙到天顶淡蓝的过渡可见，树冠不发黄绿。
7. 夜间性能。定位月夜 15 fps 的原因并修到 ≥ 30（灯笼点光数量上限、泛光半分辨率、倒影刷新间隔）。
8. 镜头。步行 `fov 62 → 46`，轨道 `50 → 38`；导览停靠时开很轻的景深（沿用已有 `BokehPass`，`maxblur ≤ 0.004`）。
9. 墙外。`backdrop.js`：围墙外 20–60 米加一圈连续的深色林带，把玩具小房遮到只露屋脊；小房屋面压到 `#5a5e60`；远处加两层蓝灰山影。
10. 机位。`loop/run.mjs` 支持 `{"walk": true}`（走 `__dgy.setWalkPose`，y 传「地面高 + 1.62」）；`loop/config.json` 新增 10 个步行人眼机位，坐标见结构化修改单。

验收机位：`zhengmen_eye`、`zhengdian_front`、`qinfangting_eye`、`overview`、`dusk`、`night`、`yuanxiao`、`rain_qinfang`、`rain_xiaoxiang`、`snow_longcui`。

### 单 B：屋面瓦作、檐口、彩画、漆色（roof-timber）

- 解决：I05、I09、I10、I11、I21、I24
- 独占文件：`web/src/arch.js`、`web/src/textures.js`、`web/src/pbr.js`
- 需要下载：无（现有 `grey_roof_tiles_02`、`wood_peeling_paint_weathered`、`concrete_floor_worn_001` 够用）

要做的事：

1. 屋面做成真瓦。70 米内每垄一条沿屋面曲线的半圆筒瓦条（半径 0.065，垄距 0.24，沿坡每 0.3 米一道 6 毫米瓦节），垄间是下凹 3 厘米的板瓦槽；70 米外退回现有法线贴图，贴图垄距同步改成 0.24。全场三角形不超过基线的 1.15 倍。
2. 瓦色和做旧。受光面屏上中位 `#6a6e70`（ΔE 8），垄沟 `#3a3d40`；逐瓦明度差 ±8%；约两成垄有黄灰地衣斑；北坡垄沟有苔；粗糙度 0.9，雨天不出整条高光。
3. 檐口。去掉画着圆圈方块的 `fasciaGeometry` 色带，换成真的檐椽（圆，径 0.1，间距 0.24）和飞椽（方 0.07），50 米外隐藏。
4. 彩画重画。`beamPaint`、`richBeamTexture` 用 2048×256：箍头、卡子、半圆白地包袱（里面是晕染的山水，不是三角形）、青绿退晕三阶、沥粉金线（金线 metalness 0.8，roughness 0.35）。整体压暗两成、降饱和四分之一，上表面积尘。
5. 漆色。朱红反照率改 `#7c2f2b`，屏上中间调 `#7a3230`、受光 `#a04a44`，不许发粉；绿柱改 `#2f5a50`，色相约 165°；漆面木纹对比降到现在的 15%，纹宽 3–6 毫米；起皮只在柱根 30 厘米和向阳面。
6. 立面进深。70 米内隔扇的抱框和边梃做成凸出 6 厘米的真盒子，棂心贴图后 5 厘米放一层深色衬底；门钉做半球。
7. 石作做旧。汉白玉栏板、牌坊、台基：望柱头下的黑色雨痕、整体微黄、每 1.2–1.8 米一道 3–5 毫米的接缝、根部 20 厘米潮暗带。
8. 茅草。檐口加参差的草秸穗卡片，厚度 0.25 米不齐；土墙加稻茎纹和下部泥溅。

验收机位：`roof_close`、`zhengmen_eye`、`yihong_in`、`zhengdian_front`、`xiaoxiang_in`、`bamboo_close`、`daoxiang`、`rain_court`、`paifang`。

### 单 C：植被（flora）

- 解决：I03、I19、I06 的荷叶部分、I04 的草部分
- 独占文件：`web/src/flora.js`、`web/src/grass.js`、`web/src/planting.js`、`web/src/seasonalFlora.js`、`web/src/plum.js`、`web/public/tex/nature/`
- 需要下载：ambientCG LeafSet 系列里柳叶形、卵形阔叶各一套（1K，颜色、透明度、法线），编号以站内实际为准；找不到合适的就程序生成小枝贴图。

要做的事：

1. 乔木换骨架。新增槐、榆一类的高乔木：高 12–18 米，冠幅半径 4–6 米，三级分枝可见；全园 30–40 株，种在围墙内侧、山坡、殿堂背后，作天际线。
2. 叶片换尺度。每张卡片是一段带 20–40 片叶的小枝（512 贴图），边长 0.35–0.6 米，近景每株 400–900 张；删掉会露出来的实心 `blob`，改成内部暗枝叶。
3. 叶色压暗。受光屏上中位 `#4f5f3a`，背光 `#262e1f`；去掉 `desat(…, 0.28)` 的发灰和「越往上越亮」的假渐变；透光只在逆光时出现。
4. 垂柳。高 8–10 米，主干倾斜 10–20°，柳条数量加到三倍、每条宽 8–10 厘米，外层垂到离水面 0.5 米内；色 `#5b6b3a`。
5. 荷。立叶：柄高 0.4–1.2 米，叶径 0.5–0.9 米，浅碗形、边缘起伏、各自倾斜 ±25°；浮叶；一成卷边枯黄叶；少量粉花和莲蓬。成片分布，占水面 30–50%，片与片之间留出能看倒影的净水。受光 `#5f8a4a`，叶背 `#86a070`。≤ 25 万三角形，60 米外退化。
6. 花树。花瓣贴图画成五瓣花形，簇生在枝上；不许出现方块碎屑和粉色实心球。
7. 草。叶片宽 ≤ 1.2 厘米、带贴图和明暗，成丛倒伏；色 `#4f5c36`–`#5d6a3e`；只长在草地区和石根。
8. 竹。竿和叶整体压暗四分之一，去掉发黄。

验收机位：`qinfangting_eye`、`qinfangting`、`ouxiang`、`dicui`、`yihong`、`overview`、`xiaoxiang`、`rock_close`、`luxue`、`gongdu`。

### 单 D：水、驳岸、山石、地面（water-shore-ground）

- 解决：I06 的水体部分、I12、I13 的石质部分、I04 的地表部分、I25
- 独占文件：`web/src/water.js`、`web/src/terrain.js`、`web/src/rocks.js`、`web/src/places/shore.js`、`web/src/snow.js`
- 需要下载：Poly Haven `rock_boulder_dry`、`forrest_ground_01`（1k，打包成 diff、nor、orm）。名称以站内实际为准。

要做的事：

1. 水体变深变暗。俯视近处屏上中位 `#2f3f36`–`#3c5043`，掠射角反射天色；菲涅尔 F0 0.02；`water.js:283-284` 的散射占比从 0.7–0.8 降到 0.25；河床只在水深 0.4 米内透出。
2. 倒影。平面倒影权重完全跟随菲涅尔；池面波纹法线强度 0.03–0.06，倒影有轻微竖向拉长；能在 `ouxiang`、`dicui` 里认出建筑的柱和屋顶。
3. 驳岸。裸露斜坡全部盖掉：叠石岸用平卧的黄灰块石（0.4–1.6 米，互相咬合、半没水中，不用圆球）；土岸做草皮压顶。所有岸石和桩在水面以上 25 厘米内压暗到 0.55 倍、粗糙度 0.35。
4. 山石材质。`massifGeometry` 加水平层理（y 向噪声频率 ×4）和脊状裂隙，孔洞内部压暗；主景山石步长 0.2 → 0.14；冷灰 `#8f918f` 带暖色水锈和黑色流痕，顶部和北面有苔。
5. 地表分区。草地 `#56633c`、树下裸土加落叶 `#6a5d48`、背阴苔地 `#4a5636`、路边踩实土；15–40 米尺度的明度起伏 ±12%；树冠下压暗到 0.55 倍。鸟瞰地面中位亮度 ≤ 105（现约 142）。
6. 墙外地面。`outsideColor` 改成田块、土路、林地的拼块，整体比园内暗。
7. 冰面。雪天冰面去掉色斑，改成均匀灰白加细裂纹和岸边积雪。

验收机位：`ouxiang`、`dicui`、`zhuijin`、`zhedai`、`qinfangzha`、`rock_close`、`cuizhang`、`overview`、`plan_top`、`liaoting`、`rain_pond`。

接线提醒：白天水色的基准值在 `main.js` 的 `TIMES[*].water` 里，归单 A。单 A 把白天改成 `['#182a22', '#2f4a3a']`、暮 `['#1a2426', '#34423f']`；单 D 在 `water.js` 内部不要再依赖旧值做提亮。

## 留给第 2 轮

- 方位修订 L1–L7（I08、I13 的宽度、I14 的楼高），需要动 `layout.json` 和 `places/axis.js`、`places/entrance.js`。
- 室内（I18）：`interiors.js`、`roomLight.js`。
- 人物写实化（I23）、滴翠亭和藕香榭形制（I26）。

## 评审方法上的两点说明

- 没有跑完整的 `station-review.mjs`（96 张）。改为自写脚本用步行模式在 10 个点拍人眼高度，另拍 5 处室内和雨、暮、雪、月夜、元宵各一到两张，都在 `fp/` 下。
- `fp/e_xiaoxiang_gate.jpg`、`fp/e_hengwu_gate.jpg`、`fp/e_yihong_court.jpg`、`fp/e_daoxiang.jpg` 这几张轨道模式的相机被抬到了屋顶上方，不是人眼视角，只用来看屋面近景；`fp/w_yihong_court.jpg`、`fp/w_daoxiang.jpg` 的落点分别进了室内和墙体里，不作为问题依据。
