# loop 迭代日志

## iter 0：基线（v0.1）
- 状态：v0.1 只有大体样子。用户反馈“鸟瞰像泥巴玩具”，缺元妃省亲的匾联，缺动态元素。
- 基线 run：见 `loop/runs/` 中第一个 stamp（截图不入库）。
- 主要缺口（按权重）：g-ridge, g-eave, g-caihua, g-plaques, g-couplets, g-water-flow, g-veg, zd-guen, pf-text, qz-fall, yh-caihua …

## iter 1 — v0.2（2026-10-07）
- 建筑细节：瓦当滴水檐口、椽子、正吻/戗脊/走兽、斗拱、雀替、倒挂楣子、隔扇门/槛墙槛窗、柱础、踏跺、每间一盏纱灯、漏窗；回廊改绿柱（86 版北京大观园）
- 省亲别墅：顾恩思义殿（元妃题匾及联，第十八回）+ 月台两陛、大观楼/缀锦阁/含芳阁、配殿；灰瓦不设琉璃；牌坊'省亲别墅'及次额'芳岸''玉津'、背面'国恩家庆'
- 情节场景：宝黛共读（23 回）、黛玉葬花（23/27 回）、滴翠亭宝钗扑蝶（27 回）
- 植被：树冠改为叶簇卡片 + 枝干；动态：流水/跌水、风摆、落花、蝴蝶、锦鲤、鹅鸭鸡、萤火；元宵灯海模式
- 驳岸湖石、自动桥梁、庭院方砖、石子甬路、地面细节纹理
- 报告：loop/runs/20261007-174434/report.html（32 视角，0 错误，fps ≥ 55）
- 剩余差距：建筑和玺/苏式彩画仍偏简化；室内陈设缺失；人物仅三处；屋顶无屋面曲率细节（勾头滴水几何）；怡红院后院蔷薇架、潇湘馆后院小退步仍粗糙

## iter 2 — 2026-10-07 18:05
- 目标：qf-3（石桥三港·兽面衔吐）、lt-cave（水泻出石洞）、zm-plain（正门并无朱粉涂饰，修复 v0.2 回退）
- 改动：places.js 沁芳桥改为三孔白石拱桥 + 六处兽面吐水 + 两端石磴；蓼汀花溆新建港洞（拱洞岩体、叠石、萝薜垂帘、上游面'蓼汀花溆'匾灯），该处不再自动生成桥；正门用本色木隔扇/槛窗/楣子、水磨砖群墙、去灯笼、中间开间敞开（arch.js 新增 unpainted/openCenter 选项与本色木材质）
- 证据：before loop/runs/20261007-174434/  after loop/runs/20261007-180421/（关键视角：zhengmen_eye、qinfangting_eye；另侧视 shots/v2/cam_18_2.5_86_0_0.5_76.png、cam_-120_4_-82_-100_1.5_-73.png）
- 指标：fps 60/60.2，errors 0
- 未完成/部分：三港两侧小孔被岸土遮住，只见中孔；港洞岩体仍偏低多边形
- 剩余缺口（按权重）：hw-rock 视角需重设（相机落在藤蔓里）、g-caihua 和玺彩画、zd 铜鹿铜鹤、yh 后院蔷薇架、xx 后院小退步

## iter 3 — v0.3 真实度大改（2026-10-07 18:34）
- 室内（interiors.js + 14 件 AI 家具）：潇湘馆、秋爽斋、蘅芜苑（雪洞一般）、怡红院（玻璃大镜、多宝格、雕空隔断）、稻香村、顾恩思义殿，均依原著第17/18/40/41回摘录（research/interiors.md）；中间开间门扇内开，可走进屋
- 建筑（arch.js/textures.js）：筒瓦法线浮雕与勾头、龙形正吻/垂兽/走兽/仙人、红山花博缝、木纹与旧漆、墙面污渍雨痕、世界坐标砖石；和玺/苏式/旋子彩画与五种棂格按景点选用；门钉门簪抱鼓石
- 自然（rocks.js 等）：SDF 体素生成带孔洞的太湖石/黄石、连续湖石驳岸；垂柳 440 条柳条随风摆；52 尾锦鲤（八种花色、身体摆动、成群避岸）；荷叶荷苞、水面深浅与湿岸
- 渲染：MSAA + GTAO 环境光遮蔽 + 夜间泛光 + 天空环境光照，画质开关
- 修复：合批保留顶点色（太湖石不再发黑）、近地面标注限距、蘅芜苑异草改为叶簇
- 证据：before loop/runs/20261007-180421/ after loop/runs/20261007-183253/
- 剩余缺口：芭蕉叶仍显塑料感；室内需夜间灯光；部分建筑屋面仍偏平；人物数量少

## iter 4 — 2026-10-07 19:15
- 目标：yh-jiaotang（芭蕉写实）、hw-rock（蘅芜苑入门视角重设，验证大玲珑山石迎面遮挡）、夜间窗纸透灯光
- 改动：flora.js 芭蕉改为假茎 + 9 片拱垂叶（中脉、平行脉、风撕裂口贴图）；arch.js setWindowGlow（窗纸/隔扇随夜色发暖光，元宵最亮）；loop/config.json hengwu_gate 视角移至门内；柳条底色压暗、去高光
- 证据：loop/runs/20261007-190854/（yihong_in、hengwu_gate、night、yuanxiao）
- 指标：fps 41.1/45.4，errors 0
- 未完成：月夜下柳条仍呈灰白斑点（非高光、非后处理所致，原因待查）；芭蕉叶偏窄

## iter 5 — 2026-10-07 19:45
- 目标：月夜柳条白斑（iter 4 遗留）、芭蕉叶偏窄、zd 顾恩思义殿前铜鹿铜鹤（refs.md：殿前左右各有一对铜鹿、一对铜鹤）
- 改动：定位到柳条材质 alphaToCoverage 是白斑来源（关掉后正常，改用 alphaTest 0.35）；芭蕉叶宽 0.85–1.05 m；AI 生成铜鹿/铜鹤（tonglu/tonghe）置于月台；散置湖石不再落在建筑基址内；泛光改半分辨率（夜景 29.9 → 42.5 fps）
- 证据：loop/runs/20261007-194227/（全量）、loop/runs/20261007-194406/（夜景复测）、shots/v3/cam_-2_7_-90_8_3_-104.png（月台铜鹿铜鹤）
- 指标：fps min 42.5（修后慢视角）/ 全量 global 41.9，errors 0
- 剩余缺口：怡红院后院蔷薇架、潇湘馆后院小退步、和玺彩画近看偏糊、人物偏少

## iter 6 — 2026-10-07 20:10
- 目标：yh 后院"满架蔷薇、宝相"、花灌木写实（蔷薇/牡丹/芍药/荼蘼/木香由实心球改为叶簇+花簇）、蔷薇不再溢出院墙
- 改动：places.js 怡红院后院两排竹架（立柱、横杆、顶部竹条），蔷薇沿架攀爬与覆顶；flora.js 五种花灌木改为 SPEC 叶簇卡片（blossom 贴图、按花色着色、随风摆）
- 证据：loop/runs/20261007-200924/、shots/v3/cam_110_9_56_98_1_62.png（怡红院后院）、shots/v3/huajing.png（荼蘼架·牡丹亭）
- 剩余缺口：潇湘馆后院"两间小小退步"与墙下泉流的近景检查；和玺彩画近看偏糊；人物偏少

## iter 7 — 2026-10-07 20:42
- 目标：xx 潇湘馆"墙下忽开一隙，得泉一派……绕阶缘屋至前院，盘旋竹下而出"；和玺/苏式彩画近看发糊；人物偏少（第四十回刘姥姥游园）
- 改动：places.js 潇湘馆泉流改为后墙下水口 + 卵石沟 + 蜿蜒水带（CatmullRom），绕屋入前院、盘旋竹下；arch.js 额枋彩画按开间重复（perBay），每间一幅；AI 生成贾母、刘姥姥（一头插花），坐于沁芳亭栏杆榻板，layout 注明第四十回原文
- 证据：loop/runs/20261007-204051/、shots/v3/cam_-57_26_57_-57.5_0_56.png（潇湘馆泉流）、cam_4_6.5_-104_10_6.5_-110.png（彩画）、cam_4_4.5_83_0_2.5_76.png（沁芳亭贾母刘姥姥）
- 剩余缺口：更多日常人物（丫鬟、婆子）；泉流动画；室内夜间灯光

## iter 8 — 2026-10-07 21:11
- 目标：性能余量（上轮最慢 32.2 fps，夜景鸟瞰）；潇湘馆泉流动起来；夜间室内灯火
- 改动：main.js 阴影图改为按需更新（太阳不动：时辰切换、道具/家具加载完成时刷新），夜景鸟瞰 32 → 54 fps；places.js 泉流贴图沿水流滚动（animatedTextures）；interiors.js setInteriorLight（夜间灯具×2.2、元宵×3，室内补光×1.6）；柳条 alphaTest 回调到 0.12，远处垂柳不再只剩枝干
- 证据：loop/runs/20261007-211022/、loop/runs/20261007-210948/overview.png（远景垂柳）、night.png
- 剩余缺口：更多日常人物（丫鬟、婆子）；元宵夜船灯；冬雪场景（第四十九回）

## iter 9 — 2026-10-07 21:45
- 目标：第四十九回"琉璃世界白雪红梅"——雪景时辰；红梅不覆雪；冬季隐去蝴蝶、落花、荷叶
- 改动：新增 snow.js（共享 uSnow，按世界法线朝上程度把屋面、地面、山石、树冠混合为雪色；树叶 0.55、枝干 0.7、红梅 0 覆雪）、飘雪粒子随相机；main.js 新增"雪"时辰；dynamics.js 冬季隐藏蝴蝶与落花；loop/config.json 新增 snow_longcui 视角，time 改用名称（避免插入新时辰后序号错位）；README 加雪景两图
- 证据：loop/runs/20261007-214037/（snow_longcui.png）、docs/images/snow.jpg、snow_plum.jpg
- 指标：fps 55.7/59.9，errors 0（33 视角）
- 剩余缺口：芦雪广"四面都是芦苇掩覆"雪中芦花；池面结冰；更多日常人物；元宵船灯

## iter 10 — 2026-10-07 22:43
- 目标：冬季池面结冰；元宵"船上亦系各种精致盆景诸灯"（第十八回）；日常人物（第四十九回"丫鬟婆子正在那里扫雪开径"）
- 改动：water.js 雪景时池面与溪流结冰（淡蓝灰、裂纹、不透明），沁芳闸与港洞急流处不冻；main.js 元宵时两只棠木舫挂灯；AI 生成扫雪丫鬟（芦雪广前）与捧茶丫鬟（怡红院月洞门外）；gen_assets.py 防止 Tripo 空返回写出 0 字节模型
- 证据：loop/runs/20261007-224501/、shots/v3/snow_-10_25_10_10_0_-40.png（结冰）、yuanxiao.png、cam_-34_3.5_14_-44_1.2_5.png（扫雪丫鬟）、day_96_3_103_101_1.4_97.png（捧茶丫鬟）
- 指标：fps 52.3/51.2，errors 0（33 视角）；首次运行 Node 进程异常退出（未复现），重跑通过；该次加载 19.1s 为 dev server 冷编译，复测 7.0s（loop/runs/20261007-224940/）
- 剩余缺口：雪中芦花；人物仍静止；室内人物

## iter 11 — 2026-10-07 22:58
- 目标：芦雪广"四面都是芦苇掩覆"（雪中芦花）；人物静止感；室内人物（第十七回"若能月夜坐此窗下读书"）
- 改动：textures.js 芦苇贴图重画（细秆、窄叶、发丝状芦花，去掉实心椭圆，消除"灰板"感），三面交叉卡片；places.js 芦雪广四面布芦苇；snow.js 新增 allFaces 覆雪（芦花雪中整体泛白）；props.js/main.js 人物待机动画（呼吸、轻微转身，扫雪丫鬟挥帚）；黛玉移入潇湘馆明间读书，从门外可见
- 证据：loop/runs/20261007-225502/、shots/v3/day_-30_14_22_-40_1_-2.png 与 snow_-30_14_22_-40_1_-2.png（芦雪广昼/雪）、day_-58_2.0_57.5_-57.3_1.3_52.4.png（潇湘馆黛玉）
- 指标：fps 48.6/53.3，errors 0（33 视角）；加载 10.9s（冷编译），复测 8.1s（上轮 7.0s，≤1.5 倍）
- 剩余缺口：芦苇近看仍有交叉片痕迹；人物走动；其它室内人物（宝钗于蘅芜苑、宝玉于怡红院）

## iter 12 — 画面质感（对照 littleprince.dev）（2026-11-22）
- 目标：地面平涂、天空单调、颜色过饱和（霓虹竹叶）、树冠卡片感、水面奶白
- 改动：新增 grass.js（相机周围 76 m 方块内 30 万草叶 + 1.2 万野花，GPU 实例化、风吹；按地形高度/石子路/湿岸/顶视遮挡图避开建筑、铺地、桥、驳岸石；雪景和高空鸟瞰时隐藏）；天空改为带云层（fbm）、地平线雾带、日轮、夜间星空；色调映射 ACES → AgX + 调色 pass（S 曲线、饱和、冷暗暖亮、暗角）；树冠卡片用树冠球面法线、双面叶不再翻转法线；竹叶贴图降饱和；水面反射真实天空渐变、水体加深；地面基色偏橄榄；石材/汉白玉加脏污；雾起点 260 → 160 m
- 证据：before loop/runs/20261122-191141/ after loop/runs/20261122-192115/（gongdu、qinfangting_eye、xiaoxiang、ouxiang）
- 指标：fps global 49.2 / min 35.5（上轮全量 min 55 左右；草地视角约 40），errors 0（33 视角）
- 剩余缺口：草叶不进 GTAO；水面无建筑倒影（可加半分辨率平面反射）；阴影图一张盖全园，近景偏软；夜景天空几乎看不到星

## iter 13 — 真实感重做（对照 The Abduction / three.js）+ 方位对齐原著（2026-11-27）
- 目标：材质像玩具（平涂程序贴图）、园地是草坪、树木稀疏；缺湿润/雾/倒影这类氛围；若干景点方位与原著不符
- 改动：
  - 材质：新增 pbr.js，墙/青砖/槛墙/方砖/汉白玉/石作/石子路换成 Poly Haven CC0 扫描 PBR（三平面世界坐标贴图 + 法线 + 粗糙度/AO，scripts/fetch_cc0.py 下载）；太湖石叠加扫描石材的颜色和法线；园地改为扫描落叶苔藓/泥土 + 原有种植色调，路面换方砖石板
  - 氛围：atmosphere.js 高度雾（替换 three 的 fog chunk，雾随高度变薄，雾积在水面和低处）；新增「雨」时辰（第四十五回）：雨丝、全园湿润（材质变暗变亮滑、平地积水近镜面）、池面雨点涟漪、灯笼与窗灯点亮、相机附近 4 盏跟随灯笼的点光源；后期加胶片颗粒和镜头色差
  - 倒影：池水与溪流加半分辨率平面倒影（Reflector，仅高画质、相机离地 28 m 以内）
  - 植被：均匀撒树改为 95 片树丛 + 林下灌木、路边灌木带、园墙脚灌木；山上林木加密
  - 方位（据 research 审计，原文已逐条 grep 核对）：怡红院转 180°（院门朝北迎沁芳闸来路，后院临青溪、背倚大山，第十七回）；栊翠庵移到山西麓山脚（第四十九回）；暖香坞移到藕香榭以西、正门朝南（第五十回）；蘅芜苑东移贴主山西坡与西溪（第十七回「穿牆而過」、第四十回）；蓼汀港洞上加土山（第十七回「從山上盤道」）；芦雪广旁加小山（第四十九回「傍山臨水」）；删除无原文依据的南墙后门
  - 性能：草叶 30 万 → 23 万
- 证据：before loop/runs/20261122-192115/  after loop/runs/20261127-184153/（全量 38 视角）、loop/runs/20261127-184354/（降草后复测）；新视角 rain_qinfang / rain_xiaoxiang / rain_zhengmen / rain_pond / plan_top
- 指标：全量 fps global 41.4，errors 0；降草后最差视角 rain_qinfang 31.1 fps（≥30）
- 剩余缺口：竹子仍是平面卡片（竹竿无节无色差）；屋瓦和木构仍是程序贴图；晴天天空偏卡通蓝、池水偏青；湿地面只有点光高光，没有建筑倒影（可加 SSR）；云步石梯、蜂腰板桥、嘉荫堂、潇湘馆引泉沟未建

## iter 14 — v2 第 1 轮：四包并行写实化（光照天空 / 建筑材质 / 植被地面 / 山石水体场地）整合（2026-11-27）
- 目标：用户反馈"AI 感严重、不像真实"。对照 The Abduction 的物理曝光、扫描级材质、雾中剪影和灯具光池重做；补原著要素
- 改动（四个沙箱包合入主树，均未提交）：
  - A 光照/天空/后期（main.js、atmosphere.js、snow.js，新增 sky.js、backdrop.js）：Poly Haven CC0 HDRI 做 IBL 和可见天空（昼 kloofendal_48d_partly_cloudy_puresky / 暮 belfast_sunset_puresky / 雨雪 kloofendal_overcast_puresky / 夜 qwantani_night_puresky，web/public/hdri 6.3MB）；昼太阳方位改到东南（az 40），坐北朝南的立面受光；阴影视锥跟随相机，normalBias 0.1；远景三层剪影（屋脊/树线/西山）加雾中平原；雨夜 8 盏 2700K 灯笼点光加 2 盏门口溢光，去掉圆形光斑精灵；色差关闭；GTAO 改读主通道深度、半分辨率；Bloom 半分辨率；pixelRatio ≤1.5；反射 0.3 倍，水不在视野时不渲染
  - B 建筑材质（arch.js、textures.js、pbr.js）：1024 程序瓦面加世界空间做旧（逐瓦明度、垄沟苔尘、顺坡水痕）；朱红降到 #6e2a22，柱脚褪色泥溅；彩画降饱和加烟尘；窗棂两层（棂条镂空、窗纸后退 4.5 cm，夜间只窗纸发光、约 1/3 不亮）；虎皮石改扫描乱石砌；粉墙加返潮和雨痕；修正 canvas 颜色空间 bug 和 WET_APPLY 不生效的 bug；新增 wetRefl，积水处采样水面平面反射
  - C 植被/地面（flora.js、grass.js、terrain.js）：竹改为分节竹竿（上下色差、顶部弯垂）加披针叶簇，带近/远 LOD；树皮用扫描贴图，树冠卡片 alphaToCoverage，加背光透射；柳条改细长；花树改为粉白花加绿叶；去掉地表条纹，树下落叶泥土、路边踩实土带；地形自己处理雪；墙外地面延伸到 ±1500 m，墙外约 75 丛杂树
  - D 山石/水/场地（rocks.js、water.js、places.js、props.js、details.js、layout.json×2、loop/config.json）：翠嶂弃用悬空 GLB，改为太湖石叠成的落地石屏，中间留羊肠小径，"曲徑通幽處"刻在镜面白石上（ch017"迎面一帶翠嶂擋在前面""見白石峻嶒""其中微露羊腸小徑"）；cuizhang_hill 从 7 m 降到 1.4 m，layout note 已写；石材改灰白/青灰加扫描岩面、苔和水线；水体按菲涅尔、暗茶绿、岸边见底；白沫只留在闸口；Q 版人物默认关闭（?figures=1 打开）；竹桥/竹篱改枯竹材质；新增云步石梯（ch040"順著雲步石梯上去"）和潇湘馆引泉沟（ch017"開溝僅尺許…繞階緣屋"）；新增 7 个近景视角
  - 整合者修复：
    - flora.js windify 用 hasOwnProperty 检测 onBeforeCompile，被 pbr.js 的原型访问器绕过，竹竿和树冠的自定义着色全部丢失（竹竿变红），已改为同时检测 `__obc`
    - main.js 反射渲染期间先把 wetRefl.k 置 0，防止 GL 反馈环；中画质下也置 0
    - places.js 正门台基的彩画带换成 xifancaoTexture 石雕（B 的 hook）
    - dynamics.js 沁芳闸槛石旋转修正为跨溪，并改用 MAT.stone（D 定位）
    - main.js 昼/暮水色改回 D 调过的基准，避免和 water.js 内部压暗叠加后成黑水
    - water.js 河床、岸边倒影、茶色、白沫这些不受光的常量按 uShallow 亮度缩放（夜里溪水不再发黄光）
    - pbr.js 积水粗糙度下限 0.07→0.16、湿膜 0.14→0.22（灯下不再出现圆形 bloom 光球），雾色掠射光泽减半（湿草地不再像结霜）
  - 素材：fetch_cc0.py 支持 group/id、nature/site 分辨率、HDRI 输出 `<id>_1k.hdr` 和 `<id>_sky.jpg`；CC0_SOURCES.md 已对账；web/public/tex 30MB，hdri 6.3MB
- 证据：before loop/runs/20261127-203132/，after loop/runs/20261127-220912/（45 视角：原 38 个加新增 bamboo_close / roof_close / wall_base / rock_close / rain_court / hengwu_steps / xiaoxiang_gou）；整合中间检查 20261127-215921、220306、220423、220755、220834
- 指标：fps global 17.4→60，min 13.9→33.9（cuizhang），errors 0；最慢的几个视角 cuizhang 33.9、night 38.2、rain_qinfang 38.7、rain_xiaoxiang 38.9、dicui/liaoting 39
- 剩余缺口：
  - 荷叶仍是亮绿平片
  - 夜景俯瞰机位高于 28 m 反射上限，水面没有灯影
  - 翠嶂几块高石形状重复，有点像石林
  - 怡红院瓦面有淡淡的逐瓦方格
  - 墙外是平原加稀疏杂树
  - 柳树干偏暗
  - 芦苇没有重做
  - 沁芳亭桥边白柱灯形状怪
  - 嘉荫堂、蜂腰板桥未建

## iter 15 — v2 第 2 轮：对比/远景/夜雨灯具 + 屋瓦棂格灯笼 + 地被草树柳荷 + 叠山水面石作新景 整合（2026-11-27 23:00）
- 目标：继续去"AI 感"——白天去灰加接触阴影、远景改雾中街巷树带、湿屋面去方格、真实棂格和灯笼、园内恢复"佳木蘢蔥"、翠嶂改连续叠石山屏、高机位水面反天光；补原著要素嘉荫堂（ch075）、蜂腰扳橋（ch049）
- 改动（四个沙箱包合入主树，未提交；合入前备份在 scratchpad/backup-r2/）：
  - A 光照/远景（main.js、atmosphere.js、backdrop.js）：TIMES 加 fogS（雾起始 120 m）/bd/env/fill/fogCool/wk；昼 haze 0.55→0.28；grade 对比 0.18 加 toe；GTAO 半径 1.3；两级阴影（近 4096 跟随 ±60 m + 远 2048 静态全园，改 lights_fragment_begin）；setFog() 打包雾起点；高机位水面天光回退；backdrop 重写为墙外约 1000 栋实例化硬山民居 + 槐柳树卡约 1960 + 远树线/西山着色器噪声剪影 + 灰绿田垄平原；沁芳亭加 4 盏宫灯和桥头 4 盏风灯；元宵 bloom 0.3、阈值 1.4
  - B 建筑（arch.js、textures.js、pbr.js）：筒瓦真实半圆截面、顺垄长条明度、世界空间垄沟积灰苔；湿瓦压平搭接法线、WET_RMIN 0.3（湿屋面无方格网）；檐口勾头滴水实例几何；灰塑脊加圆脊帽；latticePattern 重写（步步锦/灯笼锦/冰裂纹/龟背/万字/正搭斜交菱花/套方，棂条 1.7 cm），素面裙板；瓜棱竹骨红纱灯与六角宫灯；台明踏跺圆角 + edge 磨损、铺地 joints 苔痕；WET_SHEEN_K/WET_RMIN 宏、粗糙面掠射光泽衰减
  - C 植被/地面（flora.js、grass.js、terrain.js，新增 CC0 tex/nature/leafy_grass）：地被改低饱和绿、裸土缩小、水岸湿泥带；terrain 定义 WET_SHEEN_K（草/土 0.1）雨天只变暗；草根深梢亮、加宽叶片、岸边莎草；树冠加 core 暗心、冠幅上调；墙外 20~120 m 约 1000 株树带；垂柳条加长近地、灰褐细干；杏/桃/海棠花色调色板（ch017"幾百株杏花，如噴火蒸霞一般"）；荷叶波状浅碟、立叶/浮叶/枯叶、莲蓬花苞；芭蕉叶鞘假茎、中脉和撕裂
  - D 山石/水/场地（rocks.js、water.js、places.js、details.js、dynamics.js、layout.json×2、loop/config.json）：rocks.js massifGeometry（叠石块层 + 洞壑 + 小径切口），翠嶂 3 段山体 + 6 立峰（8 变体非均匀缩放）+ 贴石细藤；镜面白石改自然形；water.js uSkyZenith/uSkyHorizon（uSkyTop/uSkyHor 为别名）、天光散射体色、风纹；details.js 条石砌筑 kit（masonry/stoneArchBridge），自动拱桥改券脸石+望柱栏板；沁芳闸闸槽石柱、旧木闸板、绞关石；沁芳亭桥白柱怪件移除；新增嘉荫堂（-26,-77，大主山东南麓、面南）和蜂腰板桥（4.5,30.6），note 含回目与可 grep 引文；新增视角 jiayin、fengyao（共 47）
  - 整合者修复：
    - main.js 删掉对 uSkyZenith/uSkyHorizon 的线性色赋值（与随后 uSkyTop/uSkyHor 别名的 sRGB 赋值重复，以后者为准）
    - 首次全量 minFps 24.9（rock_close/cuizhang/rain_qinfang/night < 30）。逐包二分：C 约 -5 fps、A/D 各 -2~-3。处理：grass N_BLADE 300k→230k、FADE [24,37]→[22,34]；垂柳近模条数 1000→800；树丛 125→110、散树 320→290
    - CC0_SOURCES.md 追加 leafy_grass 行；fetch_cc0.py 登记 'nature/leafy_grass' 1k；web/public/tex 31MB
- 证据：before loop/runs/20261127-220912/，after loop/runs/20261127-230019/（47 视角；关键：overview、zhengmen_eye、cuizhang、rain_qinfang、yihong_in、ouxiang、roof_close、jiayin、fengyao、yuanxiao）；首次全量 20261127-225303；二分/探针 225548、225638、225720、225757、225849、225937
- 指标：fps global 60→46.9，min 33.9→30.9（cuizhang；night 31.1、rock_close 32.8、rain_qinfang 33），errors 0；加权满足度自评 7/10
- 剩余缺口：
  - 近景草仍是一根根深色尖刺（cuizhang、jiayin 前景），jiayin 草下地面发白
  - 正门前广场地面仍偏卡其、平
  - 墙外 terrain 裙边仍是卡其色，overview 远处平原发黄；墙外民居俯视像灰盒子
  - fps 余量很小（cuizhang 30.9），下一轮加东西前需先做 LOD/合批
  - 狮子/香炉底座接触阴影仍偏弱（GTAO 屏幕空间法线弱）
  - 怡红院海棠花卡颗粒感明显；柳帘中距离透、噪点
  - 竹子未动；Q 版人物仍默认关闭

### 2026-12-12 · R3 第一人称与园中人物

[问题、修复、机位与遗留项](../docs/r3/README.md)。首轮人物检查发现曲桥穿石、横栏和草过高；第二轮复拍后追加日常与分回演绎，六位角色和移动端交谈通过。路线初拍发现桥北立石阻路，统一散石和铺路路径数据后复拍通过。复验样本为 guide-1797054034340、people-1797054177942，精选截图随版本保存。

## R4 · 2026-12-12

- 基线 20261212-233452。第一轮 20261212-233846 调整建筑分区、台明柱础、植栽和水体。第二轮 20261212-234246 收窄挡景竹丛、调整宫灯和雨景反射。
- 全线 guide-1797090046006，人物 people-1797090119109。52 个日景机位，32 站通行，12 处多时辰复拍无渲染错误。
- 最低帧率由 22.2 提至 25.4。雨景、元宵、桥头与初始全景仍待优化。[对照和复查记录](../docs/r4/README.md)。

## R10 第 1 轮整合 · 2026-12-18（未提交）

- 目标：向「复原圆明园」影片帧（research/ref_video/ymy）靠拢——阴天薄霾天光、扫描级瓦木、真实树形、暗深水面。四包在 scratchpad 隔离副本中各经 4 轮 Codex（gpt-6.3-astra）实现、Opus 评审后合入主树。合入前备份：scratchpad/dgy/backup-r1/（20 个文件，相对路径保持）。
- 合入：
  - sky-light-grade（main.js、sky.js、atmosphere.js、backdrop.js、loop/config.json、loop/run.mjs；新增 HDRI kloofendal_misty_morning_puresky 1k + sky.jpg，CC0 Poly Haven）：昼改珠灰蓝薄云天、阴影 5×5 PCF 蓝灰、曝光 ×0.92 加高光肩、灯笼点光 8+2→4+2、GTAO 采样 12→8、走面 fov 46、导览站点 Bokeh；新增 10 个 w_* 走面机位（共 58）
  - roof-timber（arch.js、textures.js、pbr.js）：筒瓦条通檐到脊、圆椽方飞椽只彩端头、勾头滴水、RoofRange LOD（onBeforeRender/onBeforeShadow），红柱 #7a3230 / 绿柱 #2f5a50 附近，去粉去青
  - flora（flora.js、grass.js、plum.js、seasonalFlora.js；新增 ambientCG LeafSet009/010）：小叶片卡、远 LOD 簇卡、柳丝帘、荷叶成片含立叶枯叶、36 株高槐榆、草 ≤140k 不透明
  - water-shore-ground（water.js、terrain.js、rocks.js、places/shore.js、snow.js；新增 Poly Haven rock_boulder_dry、forrest_ground_01）：水色压暗、驳岸实例化叠石、墙外田块
  - main_js_hooks：TIMES[0].water ['#182a22','#2f4a3a']、TIMES[1].water ['#1a2426','#34423f']（sky 包已带）；Reflector 0.3→0.5 与 resize scale .3→.5（water 包要求，整合者补入）
  - CC0_SOURCES.md 手工合并三包新增行（HDRI 第 5 条、ambientCG 一节、两套 Poly Haven）；fetch_cc0.py 登记 rock_boulder_dry、forrest_ground_01 和 HDRI misty_morning。web/public/tex 31→36 MB，hdri 7.1 MB。layout.json 未改，两份 cmp 一致。
- 首次全量（20261218-023407，在 fengyao 截图超时中断；余下视点 024559/025721 补拍）发现的整合问题，开修改单 loop/codex/r1/integrate/integrate-1.md 交 Codex 在主树修（1 轮，exit 0，只改 backdrop.js、main.js、arch.js、rocks.js）：
  1. 破图：overview / plan_top / dusk 墙外变成「灰雾海 + 漂浮树冠碎片」，田地锯齿撕裂（sky 包第 4 轮按相机距离 250–600 m 雾化，相机本身就在 300 m 外）→ 改为高空按到园墙矩形的水平距离 250–550 m 淡出，相机 12–25 m 过渡到平视空气透视，按实例整体淡出。复看：林带、田块、屋顶连续，无碎片。
  2. cuizhang 600→1043 calls、rain_pond 361→631、yihong_in 229→391（两次独立运行一致）→ 根因：相机静止时仍周期性重绘平面镜面反射（约 509 calls）。改为非夜间静止镜头复用反射缓存，移动、转向、光照变化时重拍。修后 534 / 327 / 207，均低于基线。注意：stats 是静止帧；走动时反射每帧重绘的成本仍在，fps 实测才是准的。
  3. 加载慢、截图超时：buildPlaces 9.3 s → 4.5 s（假山距离场收紧、太湖石几何 Worker 预生成、窗棂纹理延迟生成）；计时可从 __dgy._dbg.buildMs 读取。
- 证据：基线 loop/runs/20261218-004456/；after 全量 loop/runs/20261218-031547/（58 视点，tag "R10 r1 after"，--diff 基线，errors 0，load 22 s）；fps 复测 20261218-032312、20261218-032510；guide-1797535180037（missing 0、blocked 0、dry 0、conflicts 0）。
- 指标：031547 global 42.2、min 5.1；zhengmen_eye…zhuijin 一段连续低帧是别的任务抢 GPU（load 8–15）。两次复测后所有视点至少一次 ≥30 fps（cuizhang 39、paifang 38、qiushuang/ouxiang/w_yihong_court/w_daoxiang 60）。另外 57/58 视点三角形数都低于基线，例如 zhengmen 7.15→2.92M、jiayin 8.97→1.99M。机器空闲时仍需整轮复测。
- 抽看（Read）：overview、plan_top、dusk、zhengmen、zhengmen_eye、cuizhang、night、rain_pond、dicui、xiaoxiang、yihong_in、snow_longcui、zhedai、w_xiaoxiang_gate、w_pond_bank、xiaoxiang_in、w_gate_in、yuanxiao、roof_close、w_yihong_court、rain_xiaoxiang。均无破图。
- 遗留（交下一轮 Fable 规划）：
  - 墙外林带在 plan_top/overview 中是亮绿团块，卡通感强
  - 正门前广场铺地黑白对比过强，像棋盘
  - 驳岸石是卡其色硬棱方块，像纸箱（w_pond_bank、zhedai），zhedai 背景假山有墨渍状大斑，水面浮着粉白圆片
  - zhengdian_front / paifang 的 p50 为 135/151，偏亮；sat 0.11–0.17 处于低边
  - 牌坊雨痕看不出来（places/axis.js 白石材质未动）
  - 暮天仍偏灰，缺暖橙到淡蓝的过渡
  - 高树天际线不明显；荷叶只覆盖池面约 24%（受 layout 荷区限制）
  - arch.js 新代码压缩成一行一行、几乎不留空格，可读性差，需要整理

## R10 第 2 轮整合（2026-12-18，整合者 Opus，不 commit）
- 合入四包（副本 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r2-<id>/，每包 4 轮 Codex，单据存 loop/codex/r2/<id>/）。逐文件 diff 确认四包改动互不重叠、没有越出 owned_files；不涉及 main_js_hooks（只有 expose-sky-far 改 main.js）、新贴图、CC0_SOURCES 和 layout.json（两份 cmp 一致）。
  - expose-sky-far：main.js、sky.js、atmosphere.js、backdrop.js、loop/config.json（新视点 w_pond_bank_walk）。日间曝光调整（exp 1.20），雾按相机高度递减，gradePass 改单调曲线，fbm 云，林带加密，暮色剪影改冷灰紫，倒影静止时 ≤500 ms 重拍，并加 waterInView 遮挡判断。
  - ground-shore-rock：terrain.js、grass.js、rocks.js、places/shore.js、water.js。驳岸改圆角、倾侧、混尺寸叠石；假山孔洞有深度，加了苔藓/地衣；地面分区；路边踩实土带（terrain.js 用正则改 paths.js 的 PATH_GLSL，匹配失败会 console.warn）。
  - roof-stone-snow：arch.js、pbr.js、places/axis.js、snow.js、textures.js。坡面分三档、瓦当有纹、脊兽改灰陶、白石加缝和雨痕、雪瓦去掉斑马纹。
  - flora-2：flora.js、plum.js、seasonalFlora.js。树冠去掉绿色钳制，加 54 株高槐/榆，两级分叉的花枝，柳木改中性灰褐，竹子降饱和，叶卡 304k→284k。
- 备份：/private/tmp/claude-501/s/495321936818/scratchpad/dgy/backup-r2/（18 个文件，相对路径不变）。
- 证据：全量 loop/runs/20261218-050602/（59 视点，tag "R10 r2 after"，--diff 20261218-031547），errors 0；global 39.8，min 10.4（预算 30）。低帧复测 20261218-051521。guide：missing、blocked、dry、conflicts 全部为空。
- fps 不达标，无法归因：主树 5173（合入后）与基线副本 5191（备份文件）交替 A/B 两轮（051744、051845、051947、052044，load 5–6.5）。两边同一视点在 10–60 fps 之间来回跳，没有一边稳定领先。例如 w_xiaoxiang_gate 基线 18/54、合入 17/34；zhengmen 基线 17/55、合入 60/24。机器上仍有别的任务抢 GPU。没有回退任何包，需在空闲机器上整轮复测。
- 已知性能代价：有水的镜头在倒影重拍那一帧 draw calls 升高（zhengmen_eye 596→860、zhedai 525→825、w_pond_bank 360→590、qinfangting_eye 479→713、w_xiaoxiang_gate 476→742）。原因是 expose-sky-far 改成静止时每 500 ms 重拍倒影，取代了 R1 整合时的「静止复用缓存」，相当于回退了 R1 的修复，下一轮要处理。
- 抽看（Read）14 张：overview、zhengmen_eye、w_pond_bank、yihong、dusk、paifang、w_road_tree、snow_longcui、cuizhang、zhedai、xiaoxiang_in、rain_zhengmen、w_xiaoxiang_gate、plan_top。均无破图。
- 遗留（交下一轮规划）：
  - 天空整体是平的冷灰，云的层次弱（overview、paifang、w_pond_bank）。
  - w_pond_bank 水面仍偏青绿，倒影过于清晰像镜面。
  - zhedai 水面浮着大量白色/粉白圆片（flora.js 的花瓣 disc，归 flora 包，本轮没做）。
  - paifang 广场铺地发白，几乎没有拼缝色差；zhengmen_eye 铺地仍像规则的棋盘（entrance.js / pbr.js）。
  - yihong、paifang 的树冠仍是棉花团或棒棒糖，墙外林带在 plan_top 中是圆鼓包。
  - 柳丝偏黄绿（w_road_tree、w_pond_bank）；雪景瓦面平整、像波纹板（snow_longcui）。
  - xiaoxiang_in 竹叶前景偏灰青，透出的院墙过亮。
  - yihong p50 和 overview p5 未进 LOOK 区间。
  - 牌坊柱脚泥痕、yihong_in 右侧脊兽发白，这两项未解决。

## R10 第 3 轮整合（2026-12-18，整合者 Opus）
- 合入四包。副本在 /private/tmp/.../dgy/r3-<id>/，每包跑了 4 轮 Codex（gpt-6.3-astra），单据和回复存在 loop/codex/r3/<id>/。逐文件 cmp 确认：四个副本的基底与主树 HEAD 一致，四包改动互不重叠，都没有越出 owned_files。
  - tone-sky-reflect：main.js、sky.js、backdrop.js、loop/run.mjs、loop/config.json。改动：薄云阴天天穹（新增 CC0 贴图 web/public/hdri/kloppenheim_03_puresky_sky.jpg，已登记 assets/CC0_SOURCES.md）；单调 Hermite 调色曲线；白天和黄昏水面的 shader patch；墙外林带和民居处理；灯笼重建；URL 参数 people=0；run.mjs 增加 load1/noisy 字段，并默认 people=0。
  - flora-3：flora.js、plum.js、seasonalFlora.js、places/flowerWalk.js。树冠分近/中/远三档，冠内分层压暗，柳丝改连续叶串，红梅改五瓣小花，分叉处半径单调不增，竹叶去网点。
  - roof-paving-stone：arch.js、pbr.js、textures.js、snow.js、places/axis.js、places/entrance.js。瓦面沟影、瓦当与滴水的齿线、三层正脊、广场分出御路/方砖/路缘、台明分层、莲瓣柱头、雪檐与雪帽。副作用：snow.js 的 bindRainShadows 在下雨时暂停太阳阴影重绘。
  - ground-water：terrain.js、grass.js、water.js、rocks.js、details.js、dynamics.js、places/pondBridges.js、places/shore.js。去掉岸坡米灰色（根因是高光叠加 1.10 乘子）；删掉三港泡沫白弧线；倒影加横丝；草叶变细长，墙根长出杂草带；桥面改为木板。
- 备份：/private/tmp/.../dgy/backup-r3/（24 个文件，相对路径不变）。layout.json 未改，两份 cmp 一致。
- 整合问题与处理：
  1. ground-water 把 water.js 的 fresnel 上限从 0.06 改到 0.22，main.js 的 `patch('min(fres,0.06)')` 因此匹配不上。整合者改为 `patch('min(fres,0.22)', 'min(fres, uGardenWater ? 0.085 : 0.22)')`，白天保留 0.22，黄昏保留 0.085。修改后 5 处 patch 全部命中。
  2. 两包都压暗了水面，效果叠加后白天水面低于目标：w_pond_bank #4b5854、ouxiang #415345、overview #405647。修改单 loop/codex/r3/integrate/integrate-1.md 交 Codex 处理，只调 main.js 的 uDayWater 分支（base 系数、openSky 阈值、fr 下限）。修后 #576861 / #4e6255 / #4e6755，均在 LOOK 区间内。
  3. 对比 HEAD 工作树和合并后的控制台输出，发现两类新增警告。逐包二分确认来源：(a) ground-water 给地面 shader 加了 uGroundCover，采样器数到 17，超过 GPU 上限 16，45 s 内约 1100 次 `Trying to use 17 texture units`；(b) flora-3 在 flora.js 灌木叶处调用 `cardMat(..., outer ? 'far' : 'near')`，字符串被当成材质参数展开，报 `'0'..'3' is not a property`。修改单 integrate-2.md 交 Codex 处理：把 ground cover 打包进 uCanopy.b（terrain.js、grass.js），并删除多余参数（flora.js）。修后两类警告均为 0，画面无可见变化。
- 证据：基线 loop/runs/20261218-070130/；after 全量 loop/runs/20261218-100627/（59 视点，tag "R10 r3 after"，--diff 070130），errors 0，global 51.3，min 39.7（预算 30）。测时 load1 5–8，整轮 noisy:true，fps 只作参考。guide：missing、blocked、dry、conflicts 全部为空。
- 主要读数（100627）：zhengmen_eye L 25/122/194；paifang 39/147/199；zhengdian_front 31/140/198；w_pond_bank 29/97/199；dusk 12/50/166，暮色池面 #6a6461；snow_longcui 118；三角形最多 5.55M（overview/plan_top）。
- 抽看（Read）18 张：overview、w_pond_bank、zhengmen_eye、dusk、paifang、roof_close、w_road_tree、snow_longcui、rain_court、night、qinfangting_eye、yihong_in、zhedai、xiaoxiang_in、wall_base、plan_top、rock_close，以及合并后的 w_pond_bank 复看。均无破图。
- 遗留（交下一轮规划）：
  - paifang 和 zhengdian_front 的 p50 为 147/140，仍高于 ≤135。大片素铺装约 150–165，需要压 Hermite 曲线 0.5–0.65 段，或降低铺装反照率。
  - 暮色池面是一整块灰紫色，几乎看不出倒影；暮色路面发白。
  - plan_top 和 overview 墙外林带仍是成排的大鼓包；墙外民居在 overview 中完全看不见。
  - w_pond_bank 背景树冠的 q25 和中位比目标亮约 3–4 级；paifang 背景树冠 q75 偏黄。
  - 吻兽是浅灰卡通轮廓，嘴是黑方块，与正脊的深灰不一致。牌坊雨痕很淡。下雨时没有太阳阴影，湿铺装偏亮，缺拼缝。
  - 林下土面积偏小，w_road_tree 树脚看不到土。倒影横丝偏弱。zhedai 倒影的横向条带有些像数字故障。
  - 地面 shader 的采样器正好 16 个，没有余量，再加贴图必须先打包。

## R10 第 4 轮整合（2026-12-18，整合者 Opus）
- 合入四包。副本在 /private/tmp/.../dgy/r4-<id>/，每包跑了 4 轮 Codex（gpt-6.3-astra），单据和回复存在 loop/codex/r4/<id>/。逐文件核对：四个副本的基底与主树 HEAD 逐字节一致，四包改动互不重叠，没有越出 owned_files。没有新增贴图，layout.json 未改（两份 cmp 一致）。
  - tone-ground-water：main.js、terrain.js、grass.js、water.js。白天 grade.sat 1.06→0.96；提高黄昏、元宵、月夜的曝光；水面着色全部收进 water.js，删掉 main.js 里的 onBeforeCompile 字符串 patch；新增 uDayAerial 空气透视；沁芳亭风灯重建；夜间倒影只在 camH<28 时每 16 帧重拍。包内验收未全过：w_willow 饱和度 0.209，低于 0.22。
  - roof-ridge：arch.js、snow.js。区分大式和小式屋顶；小式脊端做平，大式正吻小而带倒角；正脊三道线脚由几何做出；瓦垄按屏幕像素宽度淡出；雪檐和脊上雪帽。包内验收通过。
  - paving-stone-rock：pbr.js、rocks.js、places/axis.js。铺地逐块色差和低频斑；牌坊积尘、苔和雨痕；假山颗粒恢复。包内验收未全过：墙根 0.4 m 返潮暗带看不出来；w_zhengdian 的 p95/p5 只有 1.35。
  - flora-backdrop：flora.js、backdrop.js。墙外分出树林、田块、村落和夹道；远林做成低矮林带；树干单调收细，分叉处连续；柳丝改细；竹叶暗部带绿。包内验收通过。
- 备份：/private/tmp/.../dgy/backup-r4/（11 个文件，相对路径不变）。
- 整合问题：无冲突，没有调用 Codex。另用 Chrome 开日间、雨、雪、月夜各 25 s 收集控制台：只有既有的 Canvas2D willReadFrequently 提示，没有 texture units 超限，也没有材质参数警告。
- 证据：基线 loop/runs/20261218-100627/；after 全量 loop/runs/20261218-123708/（59 视点，tag "R10 r4 after"，--diff 100627），errors 0，global 37.3，min 32（预算 30）。三角形和 draw calls 与基线基本相同（tris ×0.97）。guide：missing、blocked、dry、conflicts 全部为空。
- fps 注意：基线 global 51.3，本轮 37.3，而几何量没变，可能是新 shader 开销（fwidth 瓦垄、铺地斑、水面空气透视），也可能是负载。合入前等负载等了 15 分钟，1 分钟负载一直在 5.4–9.1；测时 load1 5.8，结束时 8.1，整轮 noisy:true，所以不据此下结论。最低几项是 cuizhang 32、w_gate_in 33.2、zhedai 33.3，离预算只有 2–3 fps，下一轮应在空闲机器上做 A/B。
- 主要读数（123708）：w_willow sat 0.200；w_pond_bank 35/100/200、sat 0.189；w_zhengdian 19/111/191；w_daoxiang p50 143。
- 抽看（Read）14 张：overview、zhengmen_eye、w_pond_bank、dusk、yihong_in、snow_longcui、roof_close、rock_close、night、w_willow、yuanxiao、paifang、rain_zhengmen、xiaoxiang_in。均无破图。
- 遗留（交下一轮规划）：
  - 柳和水岸的饱和度偏低：w_willow 0.200、w_pond_bank 0.189。
  - 墙根和台基根部的返潮暗带看不出来；牌坊雨痕偏淡。
  - overview 远处地平线是一块平的灰白雾，墙外民居墙身偏白。
  - roof_close 晴面瓦偏银灰，像金属；绿柱仍偏青。
  - 静止的夜间航拍（camH≥28）倒影不刷新，灯笼倒影会停在缓存帧上，直到相机移动。
  - fps 余量变小（见上），需要在空闲机器上复测。

## R10 第 5 轮整合（2026-12-18，整合者 Opus）
- 合入五包。副本 /private/tmp/.../dgy/r5-<id>/，每包 4 次 Codex（gpt-6.3-astra），单据与回复在 loop/codex/r5/<id>/。逐文件核对：五个副本的基底与主树 HEAD 逐字节一致，改动不越出 owned_files，互不重叠。没有新增贴图，layout.json 未改（两份 cmp 一致）。
  - photo-mode（新增 web/src/photo/*.js 六个模块 + loop/photo.mjs）：three-gpu-pathtracer 光追出片模式（WebGPU、BVH、TSL 材质换算、5×5 亮度引导双边降噪、路线序列出 mp4）。包内验收通过（附注：太阳用裁切 HDR+平行光致阴影偏硬；曝光增益 0.7–2 硬钳；暮色田块偏米灰；无体积雾；无 à-trous 联合滤波）。
  - tone-water（main.js、water.js、terrain.js、grass.js、loop/config.json）：去掉所有随相机高度/俯仰变化的曝光、曲线、雾、色彩分支，改为按距离的雾；倒影横丝打碎、开阔水面中位 53；远档草去条纹；步行 fov 40°；新增 lo_ouxiang / lo_dicui / lo_qinfang / lo_bank / neian_view 五个低机位。包内验收未全过（w_pond_bank 水面标准差 9.5<12；ouxiang/xiaoxiang p50 偏低；overview_n 饱和 0.199；rain_pond 三角 1.059×）。
  - roof-timber（arch.js、snow.js、places/entrance.js）：筒瓦与板瓦分垄、瓦当滴水齿边、大式脊兽上脊、正门过垄脊、门簪木色、柱面剥落与泥点、雪面分垄。包内验收通过。
  - flora-canopy（flora.js、seasonalFlora.js、backdrop.js）：乔木 1504→2261 株、246 个树团、林下灌木与地被 1683；柳丝成帘、荷叶成片翻卷、竹秆转绿、墙外村落去白盒。包内验收未全过（w_road_tree 冠 p95≈112<165；墙外近林带偏亮；zhengdian_front 冠 p95 157）。
  - stone-axis（places/axis.js、pbr.js、rocks.js、wayfinding.js）：大观楼加高台三层（脊高 25.5 m）、缀锦/含芳两阁移位、红柱复道、牌坊抱鼓石与云纹柱、翠嶂镜面题石、铺地逐块色差。包内验收未全过（假山孔洞成豹纹斑点；墙根返潮带只暗 11.3%；cuizhang、w_gate_in 帧率为基线 0.87×）。
- 整合者在 main.js 的改动：
  1. 出片模式接线按 photo-mode 实际接口（bindPhoto(ctx) → {enter(opts), exit, renderStill, state, pose}），ctx 带 grade/median/backdrop/walkMap/rain/snowfall；__dgy 加 photo 与 photoLoad；设置面板加「光追出片」按钮；?photo=1 在 skyReady 后进入；tick 开头 photoPaused 时只排下一帧不渲染。不进入出片模式不请求 photo 模块（import.meta.glob 懒加载）。
  2. 修复 tone-water 第 2 轮误删的室内适应增益：每帧 toneMappingExposure = weather.exp × (1 + adaptation × (夜/雨 0.12，否则 0.31))，不含任何相机高度项。
- 整合问题与处理：第一次全量（20261218-201316，已删）errors 0、min 34.7，但 flora 加密后站点机位被近景树冠正面挡住：liaoting 主体全被遮、luxue/huajing 前景压树冠（这些就是导览站点镜头）。修改单 loop/codex/r5/integrate/integrate-1.md 交 Codex，只改 flora.js：按 main.js viewFor 同一公式为每个 place 建视线走廊（离主体 8 m 以内不剔），剔除走廊内 22 株。复跑后 liaoting p50 72→106、luxue 清楚、huajing 中路打开（牡丹亭侧仍有部分树冠）。
- 证据：基线 loop/runs/20261218-155451/（59 视点）；最终 after loop/runs/20261218-202840/（63 视点，tag "R10 r5 after"，--diff 155451），errors 0，global 36.6，min 37.2（预算 30），load1 3.2，noisy:false。最低 cuizhang 37.2、w_gate_in 37.4、zhedai 38。三角形较基线 1.00–1.17×（paifang/zhengdian_front 1.17，大观楼加层所致）。guide：missing、blocked、dry、conflicts 全部为空。主树出片冒烟：photo.mjs --only zhengmen_eye --samples 16 --size 640x360 出图正常（已删）。
- 抽看（Read）20 张：liaoting（前/后）、huajing（前/后）、luxue（前/后）、yihong、overview、w_road_tree、zhengdian_front、yihong_in、w_pond_bank、dusk、rock_close、roof_close、snow_longcui、night、lo_ouxiang、rain_court、出片 zhengmen_eye。无破图。
- 遗留（交下一轮规划）：
  - 中高度俯瞰站点普遍偏暗偏艳：yihong 81/0.32、qiushuang 82/0.33、zhuijin 76/0.36、ouxiang 81/0.32、huajing 87/0.38、luxue 94/0.32（LOOK 要求 p50 110–140、饱和 0.20–0.26）。原因是 tone-water 去掉了按高度的曝光抬升，叠加 flora 加密后树冠占画面比例变大、冠色更饱和。应在不引入相机高度分支的前提下处理（树冠反照率/饱和度、全局曲线或按画面测光）。
  - w_road_tree p50 42、树冠成团偏黑；huajing 牡丹亭一侧仍被树冠遮挡一部分。
  - 假山孔洞成豹纹斑点（rock_close 明显），需砍到约 1/4 并做深度渐变；墙根返潮带差 0.7%。
  - lo_ouxiang 荷叶背面接近纯黑；zhengdian_front 殿后槐树冠从殿脊与大观楼之间冒出，像长在屋顶上（flora.js courtHuai 定高宜压到 15.8–16.2 m）。
  - places.js 园墙相邻段标高差 15.8 cm 形成黑竖线；翠嶂小径宽约 3 m（需改 paths 模块）。
  - 出片模式：太阳阴影偏硬、曝光增益硬钳、无体积雾；loop/photo/ 未写进 .gitignore，出片产物需手动清理。

## R10 第 6 轮整合（2026-12-18，整合者 Opus）
- 合入四包，副本在 /private/tmp/.../dgy/r6-<id>/。每包调用 Codex 4 次（gpt-6.3-astra），共 16 次。单据与回复在 loop/codex/r6/<id>/，原始 *.log 已删。逐文件核对过：改动都在各包 owned_files 内，包与包之间不重叠。唯一交叉点是 main.js（sky-ground-water 拥有，timber-stone 要求加一行钩子）。没有新增贴图，layout.json 未改（两份 cmp 一致）。四包的包内验收都没有全过（acceptance_met=false），遗留见下。
  - flora-repair（flora.js、backdrop.js、seasonalFlora.js）：去掉所有 cameraPosition.y 分支。叶卡改为 12–20 片小叶，树冠有了体积。courtHuai 移出中轴。荷叶背面不再发黑。墙外林连成片。乔木 2266→1804 株，三角形约 −5%。
  - timber-stone（arch.js、pbr.js、places/axis.js、rocks.js）：红柱色正，每根柱 1–2 块剥落，柱脚有磨损。潇湘门板能数出缝。复道补了栏板，柱子变稀。抱鼓缩小。铺地逐块有色差，墙根返潮带暗 12–13%，雨天有积水倒影。
  - sky-ground-water（main.js、sky.js、grass.js、terrain.js、water.js、loop/config.json）：天空改为薄云加淡蓝缝，昼 sat 重新接通 sky.js。草从根到梢由暗变亮，干草成丛。倒影改为不规则竖向撕裂。w_willow 机位移到 [24,1.62,72.5]，新增 lo_zhuijin。
  - photo-parity（web/src/photo/* 含新增 guides.js、loop/photo.mjs、.gitignore）：出片与实时亮度对齐（7 镜 p50 差 ≤1）。圆盘太阳、水改介电质、檐下补光、瓦缝苔、暮色窗暖。loop/photo 已写进 .gitignore。
- 整合者在 main.js 的改动只有一处，即 timber-stone 的钩子：renderReflection 中 `inView = water.visible && waterInView(); need = inView || wetOn; uReflK = inView ? 1 : 0`。雨天看不到水面时，湿铺地也有平面反射。
- 证据：before loop/runs/20261218-202840/，after loop/runs/20261218-232246/（64 视点，tag "R10 r6 after"）。errors 0，global 38.2，min 36（预算 30），load1 约 3–4。
  - 三角形较 before 0.87–0.96×（w_willow 0.87× 是机位改了）。
  - guide：missing 0、blocked 0、dry 0、conflicts 0。
  - 主树出片冒烟：photo.mjs --only zhengmen_eye --samples 16 --size 640x360 出图正常，用时 10 s，产物已删。
- 主要读数（p50 before→after）：overview 99→110，overview_n 90→107，yihong 81→103，qiushuang 82→104，huajing 87→105，hengwu 95→107，w_road_tree 42→79，lo_bank 61→78，lo_ouxiang p5 4→40，xiaoxiang_in sat 0.50→0.24。
- 抽看（Read）17 张：overview（前后）、dusk（前后）、w_daoxiang（前后）、dicui、rain_court、w_road_tree、w_xiaoxiang_gate、zhengdian_front、yihong_in、rock_close、w_willow、lo_ouxiang、xiaoxiang_in、zhedai，另看了出片 zhengmen_eye。无破图。
- 遗留（交下一轮规划）：
  - 【整合时新发现，回归】墙外田野在俯瞰中变成一片灰色，像被水淹的平原（overview、overview_n、plan_top、dusk 都能看到，dusk 尤其像湖面）。来源是 flora-repair 在 backdrop.js 把 OUTER_HAZE.outerDepth 从「高机位按离墙距离」改成纯相机距离。航拍时墙外 200 m 起的地面全被 outerMist 吃掉，田块和道路都看不见了。改法应保持不依赖相机高度：雾按距离算，但要压低起雾曲线或雾色，让田块在 300–600 m 内仍能分辨。flora 包的包内验收没看出这个问题。
  - w_daoxiang p50 136→176：稻香村题石晒得发白，前景灌木被视线走廊剔掉了。
  - ouxiang 88/0.293、zhuijin 88/0.331，仍不达 LOOK；水面占画面 40% 以上，需要 water 和 flora 一起处理。dicui p50 92→76，因为前景树叶移走后暗水面占比变大。
  - 假山（rock_close）表面仍像面团，层理和竖沟不明显。出片里右上角的尖刺三角四轮都没修掉。
  - zhengdian_front 天空 std 7.7，略低于目标。w_gate_in 草偏亮约 5%。
  - w_xiaoxiang_gate 左侧粉墙有白蓝亮斑；铺地上不跟拼缝走的水渍看不出来。
  - 出片：岸石偏浅，柳梢顶部发灰，7 对中只有 4 对明显优于实时（目标 5）。视频 manifest 有 1.4 MB。
  - 蜂腰板桥一带柳树被站点视线走廊剔光了，需要 flora 补几株岸柳。
- 本轮没有 commit 和 push，等用户确认后再提交（理由见整合者返回值）。备份在 /private/tmp/.../dgy/backup-r6/，即 HEAD 版本。r6 副本保留，便于复看。
