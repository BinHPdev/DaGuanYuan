# R10 第 4 轮验收与下一轮问题清单

改前：`loop/runs/20261218-100627`（提交 26fb969）　改后：`loop/runs/20261218-123708`（提交 d4351c6，四个包全部合入，无回滚）
对比方法：同名截图逐对用眼看了 28 对，再对照 `research/ref_video/ymy/` 的 sheet、y05、y08、y11；颜色和分位数取自截图像素与 manifest。

## 评分

| | 分数（10 = 圆明园参考片） |
|---|---|
| 改前（100627） | 5.3 |
| 改后（123708） | 5.6 |

净涨 0.3。全园俯瞰是四轮里改善最大的一张：墙外有了田、村、路和远山，饱和度回到 0.20。但这个结果有一半是靠「相机升高就加曝光」换来的，代价是 8–55 m 高度的二十来个景点镜头全部发白，所以分数涨得不多。

## 真的变好的

| 项 | 视角 | 改前 → 改后 |
|---|---|---|
| 俯瞰饱和度和亮度 | overview、overview_n、plan_top | 饱和度 0.38/0.36/0.46 → 0.20/0.19/0.24；p50 82/73/73 → 118/112/106 |
| 墙外 | overview、overview_n、daoxiang | 等大鼓包绿毯 → 田块、村落、夹道、起伏的远山，地平线融进天色 |
| 脊端 | zhengmen_eye、yihong_in、ouxiang | 蜗牛形大黑吻没了，小式建筑平收；正殿正吻缩小（w_zhengdian） |
| 连檐红线 | roof_close、qinfangting_eye、w_zhengdian | 发亮红描边没了 |
| 院心铺地 | yihong_in、paifang、zhengmen_eye | 平涂灰 → 有逐块色差；yihong_in 院子亮度 p25–p75 从 66–70 拉开到 93–111 |
| 广场亮度 | paifang | p50 147 → 136；广场中位 `#84807a`，在目标内 |
| 牌坊 | paifang | 有了积尘和苔色，不再是一整块白 |
| 暮色水面 | dusk | 灰紫平板 → 暖色天光加对岸暗倒影 |
| 竹叶 | xiaoxiang_in | 暗部纯黑 → 能看出绿 |
| 树干 | w_road_tree | 分叉处不再鼓肚 |
| 假山颗粒 | rock_close、cuizhang | 钢笔线雨痕没了，石面有了颗粒 |
| 风灯 | qinfangting_eye | 棕色方盒 → 细柱灯 |
| 夜景 | night | p50 13 → 19 |

## 回退（本轮新造成的）

1. **相机一升高，画面就发白。** `main.js:1729–1738` 按相机高度把曝光乘到 1.52–1.94 倍，同时换一条调色曲线、把雾拉近、给草地和水另一套颜色。同一座正门，人眼高度屋面是 `#7c7e7e`，升到 30 m 看是 `#aeaeae`；zhengmen 的 p50 从 112 升到 158，p5 从 37 抬到 66，暗部没了。zhengdian 广场 `#bbb6b0`，xiaoxiang 竹林成了灰白绿。受影响的是所有 `place` 机位（zhengmen、zhengdian、xiaoxiang、ouxiang、yihong、qiushuang、longcui、luxue 等约 20 个）。俯瞰的 p50 达标靠的是这个开关，不是地表颜色本身改对了：人眼高度的草地仍是 `#242d1c–#393f26`，很暗。
2. **中距离屋面成了带划痕的铁皮。** zhengdian_front、w_zhengdian、paifang、ouxiang：20 m 外瓦垄就淡掉，剩下一块平板上几道随机亮条。根因是 `arch.js:158–217`：瓦垄在每垄不足 8 像素时可见度降到 0.36，同时每一垄整条乘一个 ±15% 的随机亮度。参考 y05 的远处屋面仍能看见细密均匀的垄线。
3. **溪流从上面看是黑带。** overview、daoxiang、plan_top：`water.js:485–488` 在俯瞰时把离岸 2.85–3.85 m 以内压到近黑，而溪只有 4–6 m 宽，整条都黑了。plan_top 池面还有一道斜的深色宽条（`water.js:499` 风带幅度 0.98）。ouxiang 的水面成了不透明的奶青色，亭子倒影没了。
4. **柳树变稀。** w_pond_bank、w_willow：柳丝改细以后没有加密，树冠框内柳叶像素只占 8%，像几根虚线，体量比上轮差。颜色 `#515b3c` 是对的。
5. **雪屋面发蓝。** snow_longcui：屋面雪 `#adbac5`（R−B = −24），地面雪 `#acadae`，屋顶像蓝色彩钢瓦，檐口白边像塑料条。
6. **暮色树冠是一片灰烬色。** dusk：`flora.js:2015–2021` 把所有树冠压成同一个无彩灰（实测 `#1f2021`），墙外林带是硬边黑团。
7. **蘅芜苑院心铺地接近白色。** roof_close：`#c9c4bc`（上轮 `#97938d`），这个机位高度只有 10.5 m，不是曝光开关造成的。
8. **帧率。** 全局 51.3 → 37.3，最低 32（cuizhang）。三角形和绘制调用没变，但测量时 1 分钟负载 5.4–9.1，读数不能下结论，需要空闲时复测。

## 仍然像游戏的

- **瓦面近看像镀锌管**（roof_close）：筒瓦顶是银灰高光，没有逐片接缝和色差。
- **绿柱仍是青绿色**（roof_close、xiaoxiang_in），参考 y08 的绿柱是发暗的橄榄绿。
- **铺地色差成块**（paifang、zhengmen、yihong_in）：深色是几块砖连成一片的矩形，像潮湿的迷彩格，不是每块石板各自的色差加上不按砖缝走的水渍。
- **墙外民居是大白盒**（overview、zhengdian）：墙身 `#dcdbdd`，屋高按 9 m 算，比园内厅堂还大；田块是硬边纯色拼图；墙外树林比园内同距离的树浅一大截（`#7b8569` 对 `#5c6547`），像蒙了一层粉。
- **假山是灰泥团**（rock_close、cuizhang）：颗粒是均匀的海绵噪声，没有太湖石的孔洞、沟槽和层理，颜色偏冷。
- **墙根返潮带、牌坊雨痕仍然看不清**（wall_base、paifang）。
- **白天水面倒影像镜子**（w_pond_bank 红栏杆倒影过清晰过红）；zhedai 倒影有方块感。
- 雨景屋面是平板，湿铺地看不到拼缝（rain_zhengmen）。

## 上轮验收标准的达成情况

| 标准 | 结果 |
|---|---|
| 俯瞰饱和度 0.20–0.28、p50 100–130 | 数字达到，但靠高度曝光开关 |
| overview 草地 `#4d5a36–#5e6b42` | 达到（`#586146`），同样依赖开关 |
| overview 水面有岸暗心亮、岸树倒影 | 湖面有渐变；溪流全黑，未达到 |
| w_pond_bank 水面 `#4f6358–#66786c` | 达到（`#57665d`） |
| dusk 暖色天光和暗倒影、p50 55–75 | 倒影达到；p50 51，略暗 |
| night p50 18–26 | 达到（19） |
| 脊端平收、正吻 ≤ 正脊高 2.2 倍 | 达到 |
| 屋面受光 `#74777a–#8c8c92`（人眼高度） | 达到（`#7c7e7e`） |
| 远处屋面无摩尔纹也不是平板 | 未达到，成了带亮条的平板 |
| 檐口无亮红线 | 达到 |
| 雪屋面有垄线和雪檐 | 有垄线，但发蓝 |
| 院心相邻砖有色差、墙根暗带 | 色差达到；墙根暗带未达到 |
| paifang p50 ≤ 135、广场 `#84817b–#8e8b85` | 136 / `#84807a`，基本达到 |
| 牌坊雨痕、柱脚泥污 | 有积尘和苔，雨痕偏淡 |
| 假山石纹恢复、无等宽竖线 | 竖线没了；石纹只是噪声 |
| 墙外树林、田、村三种地，≥ 5 簇民居 | 达到 |
| 柳丝连续、近镜头无粗绳 | 粗绳没了，但太稀 |
| 树干单调变细 | 达到 |
| 竹叶暗部有绿 | 达到 |
| 帧率 ≥ 30（负载 < 4） | 最低 32，但负载 5–9，未能在空闲时测 |

Codex 自定标准里仍没做到的：LOOK.md 的曝光和饱和度只在俯瞰靠开关达到，人眼高度多数镜头 p50 仍在 50–100；plan_v3 的 L1、L2、L3、L5、L6、L7 仍未落到 layout.json。

## 下一轮问题清单

| 编号 | 级别 | 问题 | 视角 | 代码位置 |
|---|---|---|---|---|
| C01 | P0 | 相机高度驱动曝光、曲线、雾和地表色，中高机位全部发白 | zhengmen、zhengdian、xiaoxiang、ouxiang | main.js:1276–1296、1729–1738；terrain.js:831–836；grass.js:330–332；water.js:399、508 |
| C02 | P0 | 中距离屋面瓦垄消失，成带亮条的平板 | zhengdian_front、w_zhengdian、paifang、ouxiang | arch.js:158–217 |
| C03 | P0 | 溪流俯瞰全黑；池面斜条；ouxiang 无倒影 | overview、daoxiang、plan_top、ouxiang | water.js:448–499；main.js:1514 |
| C04 | P1 | 柳树变稀，失去体量 | w_pond_bank、w_willow、qinfangting_eye | flora.js:1219–1300 willowTemplate、strandMaterial |
| C05 | P1 | 铺地色差成矩形块；蘅芜苑院心近白 | paifang、zhengmen_eye、yihong_in、roof_close | pbr.js:448–535 |
| C06 | P1 | 墙外民居是大白盒，田块硬边，墙外树林发粉 | overview、overview_n、zhengdian | backdrop.js:89–105、469–487、359–366；terrain.js:840–858 |
| C07 | P1 | 人眼高度草地过暗，和俯瞰是两套颜色 | w_willow、w_road_tree、rock_close | terrain.js:262–268、831–836；grass.js:325–332 |
| C08 | P1 | 雪屋面发蓝，檐口像塑料条 | snow_longcui | snow.js:8、127 |
| C09 | P1 | 暮色树冠同一个无彩灰，墙外林带硬边黑团 | dusk | flora.js:2015–2021；backdrop.js:360 |
| C10 | P1 | 假山是海绵噪声灰泥，偏冷 | rock_close、cuizhang、zhedai | rocks.js 的 detailK、颗粒段 |
| C11 | P1 | 近看筒瓦像镀锌管；绿柱青绿 | roof_close、xiaoxiang_in | arch.js:103–111、613 |
| C12 | P2 | 墙根返潮带看不出；牌坊雨痕淡 | wall_base、paifang | pbr.js:425–429；places/axis.js:554 |
| C13 | P2 | 静止夜间航拍倒影不刷新 | night、yuanxiao | main.js:1500 |
| C14 | P2 | 帧率余量小，需空闲机器 A/B | cuizhang、w_gate_in、zhedai | arch.js fwidth 瓦垄、pbr.js 铺地斑、water.js |
| C15 | 未入包 | 方位修订 L1–L7、室内、人物 | — | — |

## 下一轮四个包

| 包 | 内容 | 独占文件 |
|---|---|---|
| one-look-tone | C01、C03、C07、C13，以及 C06 里的田块 | main.js、terrain.js、grass.js、water.js |
| roof-tile | C02、C08、C11 | arch.js、snow.js |
| paving-stone-rock | C05、C10、C12 | pbr.js、rocks.js、places/axis.js |
| flora-backdrop | C04、C06（民居、墙外林）、C09 | flora.js、backdrop.js |

分包时要注意：其余三个包在各自副本里看到的仍是带曝光开关的画面，所以它们在高机位的验收只用相对指标（同一张图里两块区域的差），颜色绝对值只在相机低于 8 m 的机位上量。

## 清理

本次评审的临时拼图放在会话临时目录 `/private/tmp/claude-501/s/495321936818/scratchpad/r4crit/`，已删除；没有新增跑图，也没有写其他文件。
