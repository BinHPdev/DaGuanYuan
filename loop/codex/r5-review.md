# R10 第 5 轮评审：问题清单与修改单

基线：`loop/runs/20261218-155451`（tag「R10 r5 before」，59 个机位，控制台 0 错误）。
对照：圆明园参考帧 `research/ref_video/ymy/y01–y12`、作者工作流 `research/ref_video/ref2/`（m17、m19）、`research/look/` 目标图、`research/plan_v3.md`、`research/look/LOOK.md`、`docs/r9/README.md`。
本轮亲眼看了 27 张现状图、2 张室内图、12 张圆明园帧、4 张目标图，并吸收了三位专项评审（建筑、材质光影、植被水体镜头）的结论。

## 先说结论

1. 画面和第 4 轮验收时逐项一致（升级 three 0.187 没有改变任何一张图的分位数），所以上一轮的问题全部还在。
2. 离圆明园参考最远的五处，按影响排序：水（奶青色平板）、屋面（波纹铁皮）、树（棒棒糖加锯齿剪影）、曝光随相机高度切换、草地在斜俯视下出现砖墙状条纹。
3. 光追出片模式还没开工。并且已装的 three-gpu-pathtracer 0.0.31 **没有 WebGLPathTracer**，只有 `WebGPUPathTracer`（要用 `three/webgpu` 的 WebGPURenderer）。修改单已按这个实际接口重写。
4. 主景形制仍是最大的史实缺口：从牌坊正面看不到大观楼，plan_v3 的 L1–L7 一条都没落地。

## 量化

| 项 | 结果 |
|---|---|
| 白天 50 张图同时满足 LOOK.md 四个数（p5≥40、p50 110–140、p95≤235、饱和度 0.20–0.26） | 1 张 |
| p50 低于 110 | 29 张（w_xiaoxiang_gate 35、xiaoxiang_in 49、w_road_tree 63） |
| p50 高于 140 | zhengmen 159、zhengdian_front 141、w_daoxiang 144 |
| 饱和度过低 | roof_close 0.063、hengwu_gate 0.073、zhengmen 0.119、paifang 0.121 |
| 开阔水面亮度 | 我们 94–117、标准差 4–6；参考 m17、y08 约 40、标准差 20 |
| 帧率 | 全局 23.4、最低 25.8（cuizhang），低于预算 30。但测量时 1 分钟负载 5.7–7.9，等了 15 分钟没降到 4 以下，**不能据此下结论** |
| 加载 | 19.5 秒（plan_v3 预算 16 秒），同样受负载影响 |
| 三角面、绘制调用 | 全景 542 万、623 次，与上轮一致 |

## 问题清单

### P0（一眼出戏）

| id | 问题 | 截图 | 根因 |
|---|---|---|---|
| R5-01 | 水是不透明奶青色平板，比参考亮一倍多，几乎没有波纹明暗，倒影淡而糊 | w_pond_bank、ouxiang、qinfangting_eye、zhuijin | water.js:398–403 用写死的 lake 常量盖掉水深着色；:448 掠射反射抬到 0.68；:353 波纹坡度限 0.046；:458 倒影压到 0.35；main.js:194 空像素填亮灰蓝 |
| R5-02 | 屋面像波纹铁皮：近看只有一根根灰管，没有板瓦沟和逐片搭接；20 m 外成了带直尺线的浅灰平板 | roof_close、zhengmen_eye、zhengdian_front、w_zhengdian、yihong_in | arch.js:1360–1366 瓦沟只是约 2 cm 的 V 形；:191–193 垄线不足 8 像素时可见度降到 0.36；:544 底色纯中性灰 |
| R5-03 | 相机高度驱动曝光，同一时辰两套画面；白天图只有 1 张达标 | zhengmen（159）对 zhengmen_eye（122） | main.js:1729–1738 曝光最多乘 1.94；:1278–1289 手调 11 节点曲线 |
| R5-04 | 树冠对天空是方块锯齿剪影，冠内没有自阴影，叶色平涂 | zhengdian_front、qinfangting_eye、w_road_tree、paifang | flora.js 叶片图集 512 px 铺到数米宽、alphaTest 硬切；cards() 随机朝向方片、球面法线；main.js:1232 只有 2 倍多重采样 |
| R5-05 | 航拍像公园草坪上撒棒棒糖树：树稀、互不搭接、没有林下层，园子像沙盘 | overview、hengwu、daoxiang | flora.js:1631–1641 全园只有 110 个小树丛；:1608 天际线大树 36 棵 |
| R5-06 | 斜俯视时草地铺满错缝深绿短条，像砖墙，约 34 m 外突然消失 | qinfangzha、liaoting | grass.js:21 远档草丛贴片；:186–196 位反转格点只抖 0.21–0.79 个格距，颜色比地面深，硬截断 |
| R5-07 | 垂柳像珠帘：笔直平行的锯齿像素链，稀到透出整片天 | w_willow、w_pond_bank、w_road_tree | flora.js:959 每条柳丝贴图只有 64 px 宽；:1177 竖直平面带；数量在第 4 轮改细后没有加密 |
| R5-08 | 从牌坊正面看不到大观楼：楼只有两层、与正殿齐平；两阁在殿后，复道是落地游廊 | zhengdian_front、paifang | places/axis.js:509–520；plan_v3 L4 未落地 |
| R5-09 | 檐角是江南式尖钩，走兽像梳齿，戗脊是细圆管 | dicui、zhuijin、ouxiang、snow_longcui | arch.js:747、:782 起翘全集中在角尖；:933–957 脊半径 0.10 m、走兽是 9 cm 薄片 |
| R5-10 | 光追出片模式没有实现；现有做旧都写在 54 处 onBeforeCompile 里，路径追踪不会执行 | 无 | web/src 无 photo 目录；库只有 WebGPU 版 |

### P1（明显）

| id | 问题 | 截图 | 根因 |
|---|---|---|---|
| R5-11 | 假山像灰色橡皮泥：冷灰、喷枪式暗斑、孔洞圆滑，没有层理和折面 | rock_close、w_gate_in、hengwu | rocks.js:237、:570–690 |
| R5-12 | 铺地是棋盘式明暗方块；桥面和蘅芜苑院心近白 | paifang、zhengmen_eye、qinfangting_eye、roof_close | pbr.js:448–535 |
| R5-13 | 虎皮石墙脚比粉墙还亮、偏粉白，墙段接缝处有黑竖线，没有返潮暗带和花瓦墙帽 | wall_base | arch.js:632–634 desat 0.6；:2443–2461 分段不连续；pbr.js:425–429 |
| R5-14 | 绿柱偏青偏亮、通体均匀；潇湘馆院门近黑，暗部全黑（p5=5） | roof_close、w_xiaoxiang_gate | arch.js:545、:613 |
| R5-15 | 六处院门全带门钉和兽面铺首（宫门等级）；门簪是无纹黄色六棱块；抱鼓石过大 | w_xiaoxiang_gate | arch.js:2524–2556 gateHouse 无条件生成 |
| R5-16 | 正殿立面平：柱和槅扇同色，灯笼影是近黑硬团，斗拱是方盒，彩画是每间重复的青底白云贴纸 | w_zhengdian、yihong_in | 实时管线无间接光（main.js:87、:177）；arch.js:2171–2177；textures.js beamPaint |
| R5-17 | 怡红院过暗：屋面近黑、砖近黑、红柱暗红（p5=18、p50=72），抱厦与正房叠成两层看不出勾连搭 | yihong_in | arch.js:136 lifted 0.077；places/east.js |
| R5-18 | 翠嶂：题字在木牌柱上，旁边有箭头指路牌；3 m 宽石板大道、两侧草坪，山石之间见天 | w_gate_in | places/axis.js:141 起；wayfinding.js:13；L7 未落地 |
| R5-19 | 牌坊柱是光面方柱，卷云是等距印花，戗石比石狮高 | paifang | places/axis.js:552–652 |
| R5-20 | 荷叶像一池绿硬币：大小相近、平、薄荷灰绿，荷区边界是圆弧 | ouxiang、zhuijin | flora.js:2473、:2558–2598 |
| R5-21 | 驳岸石等大等距排成项链，后面露一条棕色泥带，没有水线湿痕和水生植物 | qinfangzha、zhuijin、w_willow | terrain.js:580–660 |
| R5-22 | 竹竿骨白发亮像塑料管，细枝像铁丝横穿画面，林内偏暗（p50 49） | xiaoxiang_in、bamboo_close | flora.js:2161、:2196 |
| R5-23 | 芦苇是发亮的奶白色方阵，是画面里最抢眼的东西；夜里像自发光 | w_willow、w_pond_bank、night | seasonalFlora.js:10 增益 1.85；flora.js:1968 |
| R5-24 | 河面有画上去的宽深色弧带 | zhuijin | water.js:493–499 风带幅度 0.98 |
| R5-25 | 暮色树冠是同一个无彩灰，墙外林带是硬边黑块；夜景单色蓝灰 | dusk、night | flora.js:2015–2021；main.js:178–189 |
| R5-26 | 雪屋面是带直尺线的蓝白塑料板，檐口是整齐白边 | snow_longcui | snow.js:8、:127 |
| R5-27 | 墙外民居是成排白盒，田块硬边拼图，田里孤零零的圆球树 | overview、hengwu | backdrop.js:89–118、:381–486 |
| R5-28 | 镜头不像电影：步行 46° 视场（约 28 mm），常规截图无景深，一半机位是 25–30 m 斜俯视，没有贴水低机位；w_pond_bank 与 w_pond_bank_walk 完全重复 | 全部 w_* | main.js:948；loop/config.json |
| R5-29 | 秋爽斋只有一座小堂和红柱门楼（应为圆洞门、前后两座）；滴翠亭是一间歇山小屋（R9 自认未改）；蘅芜苑种了红黄花丛（原著「一株花木也无」）；紫菱洲仍是正圆石台、芦雪广未临水 | dicui、hengwu、zhuijin | places/east.js:169–183、pond.js:113、northwest.js:292–296；layout 未改（L1、L2、L6） |
| R5-30 | 帧率低于预算但测量不可信 | manifest | 需空闲时 A/B |

### P2（次要）

| id | 问题 | 截图 |
|---|---|---|
| R5-31 | 正门屋脊是平直方条，不是泥鳅脊（卷棚过垄脊） | zhengmen_eye |
| R5-32 | 沁芳亭桥望柱头是大号白桃球，看不出三孔桥和环池白栏 | qinfangting_eye |
| R5-33 | 稻香村院内是草坪加笔直石板路（应为夯土）；石碣字牌浮在石外 | daoxiang、w_daoxiang |
| R5-34 | 雨夜台阶上有两个过曝白斑，湿地倒影不是拉长的条 | rain_court |
| R5-35 | 步行草地是均匀深橄榄地毯，没有裸土和落叶 | w_road_tree、rock_close |
| R5-36 | 室内贴图平、拉伸：怡红院板壁纹样像放大的色块，潇湘馆窗棂像素化 | 室内抽查（已删） |
| R5-37 | 沁芳闸闸板像一块悬空的木板 | qinfangzha |

## 修改单（5 张，文件两两不相交）

| 包 | 解决 | 独占文件 |
|---|---|---|
| photo-mode 光追出片模式 | R5-10 | web/src/photo/*.js、loop/photo.mjs |
| tone-water 一套曝光、深色水面、草地条纹、镜头与机位 | R5-01、03、06、24、28、35 | web/src/main.js、water.js、terrain.js、grass.js、loop/config.json |
| roof-timber 瓦作、翼角、门钉、绿柱、雪 | R5-02、09、14、15、17、26、31 | web/src/arch.js、snow.js、places/entrance.js |
| flora-canopy 成林、树冠体积、柳、荷、竹、苇 | R5-04、05、07、20、22、23、25 | web/src/flora.js、seasonalFlora.js、backdrop.js |
| stone-axis 大观楼群、翠嶂题石、铺地、假山、墙脚 | R5-08、11、12、13、18、19 | web/src/places/axis.js、pbr.js、rocks.js、wayfinding.js |

完整的修改单正文（数值、禁止事项、验收）在本轮结构化输出的 packages 里，由循环脚本交给 Codex。

### photo-mode 要点

- 按 0.0.31 的实际接口用 `WebGPUPathTracer`：另开一块画布和 WebGPURenderer，只在 `?photo=1` 或点「光追出片」时才动态加载。
- 从实时场景生成出片场景：共享几何，材质换成等价的标准物理材质；瓦、铺地、粉墙、石、漆五类程序着色用 TSL 节点或烘成贴图重做；水换成低粗糙度深色物理材质；草按相机 40 m 内展开成真实实例。
- 库自带的 OIDN 降噪要另装 `oidn-webgpu` 和权重文件，属于新依赖，本轮不装，先用累积加联合双边滤波。是否引入由你决定。
- 验收四个机位：w_pond_bank、zhengmen_eye、yihong_in、dusk，1280×720、128 采样、每张不超过 3 分钟。

### 未入包（留到下一轮）

- 方位修订 L1（紫菱洲）、L2（芦雪广）、L3、L5、L6（沁芳池），秋爽斋、滴翠亭、蘅芜苑的形制（R5-29）。
- 驳岸石排布（R5-21，terrain.js 本轮归 tone-water，只做颜色和水线，不重排）。
- 斗拱和彩画重做（R5-16 的几何部分）、室内（R5-36）。
- 工程体检脚本 loop/health.mjs 与 AGENTS.md（循环脚本已排在下一轮）。

## 清理

本轮只新增一次全量 `loop/runs/20261218-155451`；室内抽查目录看完已删。磁盘剩余 25 GB。没有改代码，没有提交。
