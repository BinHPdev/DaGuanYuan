# 大观园 · DaGuanYuan

依《红楼梦》原著复原的可漫游 3D 大观园。浏览器里跟着第十七回贾政一行游园，走进潇湘馆、怡红院、秋爽斋，元宵夜看满园灯火。

A walkable 3D reconstruction of the Grand View Garden from *Dream of the Red Chamber*, built with Three.js. The layout, inscriptions and room furnishings follow the novel's text; the look of the buildings follows the garden built in Beijing for the 1987 TV series.

![全园鸟瞰](docs/images/overview.jpg)

## R13 · 逐处细修

**自动漫游**：打开 `walk.html` 点「自动漫游」（或直接打开 `walk.html?roam`），以人的视线从正门走遍全园 26 处，约二十四分钟；空格暂停，拖动环顾，按 WASD 随时换成自己走。

![自动漫游途中九处](docs/r13/manyou.jpg)

![凹晶溪館与紫菱洲，前后对照](docs/r13/aojing-zhuijin.jpg)

![沁芳閘，左上为原样](docs/r13/qinfangzha.jpg)

![稻香村东路，前后对照](docs/r13/shanlu.jpg)

正门换成白石御路并清掉杂草，「曲徑通幽」重做成可以穿行的太湖石山；各院配上门楼与花街铺地，池岸叠石、桃柳相间；嘉蔭堂月台、凸碧平台、凹晶临水平台按第七十五、七十六回中秋的写法布置。沁芳閘重建为横跨溪水的三孔桥闸，水帘会流动，桃林下有《會真記》与花冢。逐项记录见 [docs/r13/PLAN.md](docs/r13/PLAN.md)。

改了某一处而相邻的格子没有重烘时，用 `film/web/walk_only.py -- <格> near=<地点>` 重算那里的行走高度（一两分钟），再跑 `yuan_index.py`。

## R12 · 推门而入，白天与元宵夜

![牌坊，白天与元宵夜](docs/r12/paifang.jpg)

![各处室内](docs/r12/rooms.jpg)

[依据与说明](docs/r12/NOTES.md) · [怎样烘焙与运行](film/README.md)

全园连成一片，用 Blender 建模烘焙，在 `web/walk.html` 里第一人称行走。十六处厅堂开着门，陈设依原著回目；走到省亲别墅的牌坊下按 E，白天换作元宵夜。烘焙数据约 2GB，不在仓库里，需按说明在本机生成。

## R9 · 从门前走到水边

[十组同机位与 32 站逐景对照](docs/r9/index.html) · [原著、实景与复查说明](docs/r9/README.md)

导览调整了 20 站的取景。可从蘅芜苑门前绕山入院，在荇叶渚看两舫错泊，或走进芦雪广从竹窗望向水汊。

## R8 · 翠竹夹路与篱外土井

[十二组同机位对照](docs/r8/index.html) · [参考、改造与实测](docs/r8/README.md)

打开「各处近看」中的「庭园细看」，可直达潇湘馆门前、夹路竹林、竹下清泉、稻香村土井、荼蘼架、木香棚、怡红院竹篱花障和后院蔷薇架。

## R7 · 折带桥与西溪水岸

[十二组桥岸同机位对照与九处导览构图](docs/r7/index.html) · [复查与测试记录](docs/r7/README.md) · [27 景逐站审计](docs/r7/audit.md)

在「全园 · 自动漫步」里选第 8 站折带朱栏板桥，过桥到第 9 站蘅芜苑。桥头往左看，是第四十回贾母下船入苑的云步石梯。第 2 站翠嶂的提示改在路右木牌。

## R6 · 入室、登楼、随书游园

[同景对照与游园图录](docs/r6/index.html) · [考据、修复与实测](docs/r6/README.md)

- 「各处近看」和「游园设置」可进入 19 处厅堂与侧室。大观楼、含芳阁、缀锦阁可从梯下起步，沿两跑木梯步行登楼，也可直接抵达二层。
- 「随书入景」可选七个情景。选「园中人物 → 纯园景」会同时收起人物与回目道具。按 H 收起游园界面。
- 在本地预览网址后加 `?episode=moon` 进入秋夜联诗，或加 `?room=xiaoxiang` 查看潇湘馆书案。

## R5 · 四时游园与登楼

[同景对照](docs/r5/index.html) · [实测与修复记录](docs/r5/README.md) · [自动巡检](loop/README.md)

- 在「游园设置」内切换四季、光景和画质，选「藕香荷风」或「踏雪寻梅」直达庭院。环境音和步行起伏默认关闭。
- 选「登楼远眺」进入大观楼、含芳阁或缀锦阁二层，沿回廊走动，点「下楼」回到门前。
- 按 P 调焦、调景深、保存 PNG。人物设置新增海棠诗社与凹晶联诗，也可切到纯园景。

## R4 · 桥岸、庭院与檐下细部

[七组同机位对照](docs/r4/index.html) · [复查记录和帧率](docs/r4/README.md) · [增强巡检](loop/README.md)

## R3 · 第一人称与园中人物

[游园实录、角色表和修复记录](docs/r3/README.md)

![正门近景](docs/r3/wide.jpg)

- 「全园 · 自动漫步」从正门出发，经沁芳亭游览 27 处景点、32 个停靠点，最后回到正门。陡坡处自动转场，也可按「下一景」直达观景位。[全园步行图](docs/r3/route.svg)
- 「各处近看」直达 27 处景点。F 切换第一人称，WASD 行走，拖动环顾。
- 「人物设置」可选纯园景、日常起居、原著片段或单独回目。选人前往，靠近按 E 交谈。
- [构建后自动巡检](loop/README.md)覆盖路线、分层和对话。

## R2 · 沁芳桥与省亲别墅

[打开七组同机位对照](docs/r2/index.html)（下载后用浏览器打开）。拖动分界线可查看桥下三港、雨中亭灯、怡红院海棠、正殿踏跺、斗拱、水面倒影和芦雪广茅檐。

| R1 | R2 |
|---|---|
| ![原沁芳桥](docs/r2/bridge-r1.jpg) | ![三港通水后的沁芳桥](docs/r2/bridge-r2.jpg) |
| ![原正殿月台](docs/r2/steps-r1.jpg) | ![正殿月台与踏跺](docs/r2/steps-r2.jpg) |

## 经典景致

| | |
|---|---|
| ![省亲别墅](docs/images/shengqin.jpg) **省亲别墅** 玉石牌坊，元妃命将“天仙宝境”换作“省亲别墅”（第十八回） | ![顾恩思义殿](docs/images/palace.jpg) **顾恩思义殿与大观楼** 东缀锦阁、西含芳阁，复道萦纡 |
| ![潇湘馆](docs/images/xiaoxiang.jpg) **潇湘馆** “有千百竿翠竹遮映……曲折游廊，阶下石子漫成甬路” | ![怡红院](docs/images/yihong.jpg) **怡红院** “一边种着数本芭蕉，那一边乃是一棵西府海棠” |
| ![沁芳亭](docs/images/qinfang.jpg) **沁芳亭** “石桥三港，兽面衔吐。桥上有亭” | ![蓼汀花溆](docs/images/liaoting.jpg) **蓼汀花溆** “忽闻水声潺湲，泻出石洞，上则萝薜倒垂” |
| ![藕香榭](docs/images/ouxiang.jpg) **藕香榭** 盖在池中，四面有窗，曲廊竹桥 | ![秋爽斋室内](docs/images/interior.jpg) **秋爽斋** 花梨大理石大案、汝窑花囊插白菊（第四十回） |
| ![宝黛共读](docs/images/gongdu.jpg) **沁芳闸桥边·宝黛共读**（第二十三回） | ![滴翠亭](docs/images/dicui.jpg) **滴翠亭·宝钗扑蝶**（第二十七回） |

![元宵](docs/images/yuanxiao.jpg)
**元宵** “园中香烟缭绕，花彩缤纷，处处灯光相映”（第十八回）

| | |
|---|---|
| ![雪景](docs/images/snow.jpg) **雪** 琉璃世界白雪红梅（第四十九回） | ![栊翠庵红梅](docs/images/snow_plum.jpg) **栊翠庵** “十数株红梅如胭脂一般，映着雪色，分外显得精神” |

## 有什么

- **布局与考据**：以第十七回游园路线为骨架，二十余处景致的方位、匾额、楹联、引文都出自原文（`research/layout.json`，原文在 `research/yuanwen/`）。方位取舍写在每条的 `note` 里。
- **建筑**：程序化清式构件：卷棚/歇山/硬山/攒尖屋顶，筒瓦勾头、正吻走兽、斗拱雀替、和玺/苏式/旋子彩画、五种棂格、粉墙虎皮石、游廊、月洞门、石拱桥。
- **室内**：潇湘馆、秋爽斋、蘅芜苑、怡红院、稻香村、顾恩思义殿，陈设依第十七、十八、四十、四十一回描写（`research/interiors.md`）。
- **自然与动态**：沁芳溪按原著方向流动，沁芳闸跌水；带孔洞的太湖石与湖石驳岸；垂柳、翠竹、杏花、海棠、芭蕉随风摆动；落花、蝴蝶、锦鲤、鹅鸭、萤火。
- **时辰与季节**：昼 / 暮 / 元宵 / 雪 / 雨 / 月夜。雪景中屋顶、地面积雪，飘雪，红梅不覆雪。雨（第四十五回“秋窗风雨夕”）：满园湿透、积水反光、池面雨点涟漪、各处掌灯。
- **质感**：墙、青砖、方砖、石子路、山石、园地用 CC0 扫描 PBR 材质（世界坐标三平面贴图，来源见 `assets/CC0_SOURCES.md`）；高度雾、池水实时倒影、胶片颗粒与镜头色差。
- **玩法**：鸟瞰、第一人称漫步（可进屋）、“贾政游园”自动导览、点击景点看原文、小地图。

## 本地运行

```bash
cd web
npm install
npm run dev        # http://localhost:5173/
npm start          # 构建并预览产物 http://localhost:4173/
```

## 目录

```
research/   原著摘录、layout.json（唯一数据源）、86 版参考笔记 refs.md、室内考据 interiors.md
web/src/    main.js 渲染与交互 · places.js 景点 · arch.js 建筑构件 · interiors.js 室内
            terrain.js / water.js 地形水系 · flora.js 植物 · rocks.js 太湖石 · dynamics.js 动态 · details.js 桥梁驳岸灯海
assets/     AI 道具的提示词与原始模型（scripts/gen_assets.py：概念图 → Tripo image-to-3D）
loop/       真实度迭代框架：视角与清单 config.json、截图对比 run.mjs、每轮流程 PROMPT.md、日志 LOG.md
```

## 真实度迭代（loop engineering）

`node loop/run.mjs` 渲染 32 个固定视角，测帧率、收集报错，生成和上一轮并排对比的报告；`loop/PROMPT.md` 规定每轮只改 3 个权重最高的未满足项，结果写入 `loop/LOG.md`。在 Claude Code 中可用 `/loop 30m 按 loop/PROMPT.md 跑一轮大观园真实度迭代` 持续运行。

## 说明

- 原著前后描写互有出入，这里是一种复原方案，不是定论。
- 1987 年电视剧剧照只作配色和形制参考，没有放进场景。人物为风格化示意模型，不对应任何演员。
- 部分道具、家具和人物模型由 AI 生成（概念图 + Tripo image-to-3D）。

## 许可

代码以 MIT 许可发布，见 [LICENSE](LICENSE)。原文来自维基文库（公有领域）；`research/tv86/` 中的参考照片来自 Wikimedia Commons，按各自的 CC 协议使用，作者见 `research/tv86/SOURCES.md`。
