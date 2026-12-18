# R10 第 3 轮验收与下一轮问题清单

改前：`loop/runs/20261218-070130`　改后：`loop/runs/20261218-100627`（提交 26fb969，四个包全部合入，无回滚）
对比方法：同名截图逐对用眼看了 22 对，再对照 `research/ref_video/ymy/` 的参考帧；颜色和分位数取自截图像素与 manifest。

## 评分

| | 分数（10 = 圆明园参考片） |
|---|---|
| 改前（070130） | 4.7 |
| 改后（100627） | 5.3 |

净涨 0.6。人眼高度的水岸和林下镜头是三轮里进步最大的一次：天空、树冠、柳、草、暮色都明显更像实拍。但有三处回退把分数拉了回来：俯瞰镜头过饱和又过暗，院心铺地丢了石材纹理，屋脊两端多出了卡通大吻兽。

## 真的变好的

| 项 | 视角 | 改前 → 改后 |
|---|---|---|
| 天空 | w_pond_bank、w_zhengdian、yihong_in | 无结构灰板 → 有亮面和暗底的薄云，地平线的灰带没了 |
| 中距离树冠 | paifang、zhengdian_front、w_pond_bank | 带描边的圆头团块 → 有叶团层次、透天孔洞和暗部 |
| 柳 | w_willow、w_road_tree、qinfangting_eye | 荧光黄绿点线 → 深橄榄绿、密度够、有垂感 |
| 草 | w_road_tree、rock_close、w_willow | 12 m 外灰绿平涂 → 草被连到 30 m 以外，路边米色沙带没了 |
| 白天水色 | w_pond_bank | 深瓶绿 `#354739` → `#576760`，在目标区间内，桥栏倒影有水平丝 |
| 暮色 | dusk | 树冠浅灰绿发亮 → 剪影，远林有空气层次 |
| 红梅 | snow_longcui | 几乎看不见 → 一眼可见 |
| 屋面色相 | zhengmen_eye、ouxiang | 藏青塑料 → 中性灰，近远不再两套颜色 |
| 檐下 | zhengmen_eye | 檐下中位 60 → 43（目标 ≤ 45） |
| 牌坊柱头、广场御路 | paifang | 蒜头 → 莲座；广场分出了御路 |
| 落花圆片、三角藤叶 | zhedai、w_yihong_court | 都去掉了 |
| 性能 | 全部 | 0 错误，最低 39.7 fps。测量时负载 7–14，读数只作参考 |

## 回退（本轮新造成的）

1. **俯瞰镜头过饱和、过暗。** overview 平均饱和度 0.203 → 0.374，plan_top 0.248 → 0.455，huajing 0.435，daoxiang 0.402；p50 从 121 掉到 82（plan_top 73）。LOOK.md 自定的是饱和度 0.20–0.26、p50 110–140。草地实测 `#414e1f`（目标 `#4d5a36–#5e6b42`），蓝通道只剩 0x1f，是一整片浓黄绿。59 个视点里有 30 多个 p50 低于 90。根因：`terrain.js:262–268` 的地表色（grass `#394c21`、greens `#394b2a`）本身饱和度 0.57，再叠 `main.js:177` 的白天 `sat: 1.06`。
2. **院心铺地丢了石材纹理。** yihong_in、roof_close、rain_zhengmen、w_zhengdian 的院子从大小不一、有色差的旧石板，变成一块平涂灰底加 0.48 m 等大方格。yihong_in 院子亮度 p25–p75 只有 66–70，等于一个颜色。根因：`pbr.js` 里 `${dressed || joints ? '' : tpSample(map…)}`，带砖缝的材质不再采样扫描图的底色。
3. **正吻太大、太黑、像剪纸。** zhengmen_eye、yihong_in、w_zhengdian、ouxiang 的正脊两端各竖起一个蜗牛形黑块，正脊本身是一条没有线脚的黑杠。园门、怡红院这类小式建筑本来也不该用大吻。根因：`arch.js:1011–1060` 的 `WEN_GEO` 是一张二维轮廓直接拉伸 1.65 倍厚。
4. **假山变成了灰泥。** rock_close 的石面细节被抹平，上面画了几道钢笔线一样的竖直雨痕。根因：`rocks.js` 把受光面的 `detailK` 压到 0.11，雨痕系数从 0.37 提到 0.54。
5. **近景屋面成了斑马纹。** roof_close、xiaoxiang_in：筒瓦顶亮灰、瓦沟纯黑，对比过硬；怡红院屋面 `#3f3d3c` 偏棕，比目标 `#44474a–#55585b` 暗。
6. **檐口红线发亮。** qinfangting_eye、roof_close、w_zhengdian 的连檐是一条高饱和的细红线，远看像描边。
7. **竹叶暗部成了纯黑剪影**（xiaoxiang_in），**沁芳亭前的风灯是一个棕色方盒**（qinfangting_eye）。

## 仍然像游戏的

- **墙外林带**（overview、plan_top）：从圆球变成了一张等大鼓包的绿毯，贴着园墙硬切，看不到民居、田和路，地平线是一条直线。
- **水面俯瞰是一块不透明的青灰板**：overview 水面亮度 p25–p75 只有 95–99，没有岸边暗、湖心亮的过渡；暮色水面是灰紫平板，几乎没有倒影。
- **柳丝仍是一串叶片**：zhedai 贴近镜头的几根是粗褐绳。
- **树干鼓肚没修**（w_road_tree）。
- **中轴广场仍然偏亮偏空**：paifang p50 147、zhengdian_front 140（目标 ≤ 135）；牌坊白石几乎没有雨痕和泥污；月台立面还是白盒。
- **雪景屋面是纯白平板**，没有瓦垄起伏和雪檐厚度。
- **30 m 以外的草地是一块纯色平面**，没有深浅斑块（xiaoxiang、overview）。
- 雨景没有任何方向光；元宵、月夜基本没变。

## 上轮验收标准的达成情况

| 标准 | 结果 |
|---|---|
| 白天 p50 105–135 | zhengmen_eye 122、w_pond_bank 97、qinfangting_eye 102 接近；paifang 147、zhengdian_front 140 超标 |
| p95 190–225 | 达到（194–199） |
| 檐下中位 ≤ 45 | 达到（43） |
| 开阔水面 `#4f6358–#66786c` | 达到（`#576760`） |
| 树冠有三层叶团和孔洞 | 达到 |
| 草铺到 30 m | 达到 |
| 草地中位 `#4d5a36–#5e6b42` | 未达到（`#414e1f`），而且过饱和 |
| 屋面背阴 `#44474a–#55585b` | 未达到（`#3f3d3c`） |
| 广场 p95/p5 1.35–1.6、中位 ≤ 150 | 中位 147 达到，对比 1.32 略低 |
| 牌坊白石有雨痕泥污 | 未达到 |
| plan_top 墙外数不出圆球、能看到民居 | 未达到 |
| dusk p50 55–75 | 50，略暗 |
| night p50 18–26 | 13，偏暗 |
| 树干不鼓肚 | 未达到 |
| 帧率 | 最低 39.7，但负载 7–14，不能下结论 |

## 下一轮问题清单

| 编号 | 级别 | 问题 | 视角 | 代码位置 |
|---|---|---|---|---|
| B01 | P0 | 俯瞰过饱和过暗，草地浓黄绿 | overview、plan_top、huajing、daoxiang | terrain.js:262–268；grass.js:325–327；main.js:177 |
| B02 | P0 | 院心铺地平涂加等大方格 | yihong_in、roof_close、rain_zhengmen、w_zhengdian | pbr.js joints 分支 |
| B03 | P0 | 正吻过大过黑，正脊是黑杠 | zhengmen_eye、yihong_in、w_zhengdian、ouxiang | arch.js:1011–1060、629 |
| B04 | P1 | 近景屋面斑马纹、偏棕；雪屋面纯白平板 | roof_close、xiaoxiang_in、yihong_in、snow_longcui | arch.js:104–130、568；snow.js |
| B05 | P1 | 墙外林带是鼓包绿毯，没有民居和田 | overview、plan_top、dusk | backdrop.js:354–530 |
| B06 | P1 | 水面俯瞰是不透明平板，暮色无倒影 | overview、plan_top、ouxiang、dusk | main.js:205–260；water.js:312–380 |
| B07 | P1 | 假山失去石纹，雨痕像钢笔线 | rock_close、cuizhang | rocks.js 的 detailK、streak |
| B08 | P1 | 柳丝是串珠，近镜头是粗绳；树干鼓肚；竹叶暗部纯黑 | zhedai、w_willow、w_road_tree、xiaoxiang_in | flora.js:553–570、925–1110 |
| B09 | P1 | 连檐是发亮的细红线 | qinfangting_eye、roof_close、w_zhengdian | arch.js:1597–1650 |
| B10 | P1 | 中轴广场偏亮偏空，牌坊和月台太干净 | paifang、zhengdian_front | places/axis.js；pbr.js 的 pf、ashlar |
| B11 | P2 | 远处草地纯色无斑块 | xiaoxiang、overview | terrain.js 地表着色 |
| B12 | P2 | 风灯是棕色方盒 | qinfangting_eye | main.js:631–650 |
| B13 | P2 | 夜景 p50 13、暮色 50，略暗 | night、dusk | main.js TIMES |
| B14 | 未入包 | 方位修订 L1–L7 没落到 layout.json；室内；人物 | — | — |

## 下一轮四个包

| 包 | 内容 | 独占文件 |
|---|---|---|
| tone-ground-water | B01、B06、B11、B12、B13 | main.js、terrain.js、grass.js、water.js |
| roof-ridge | B03、B04、B09 | arch.js、snow.js |
| paving-stone-rock | B02、B07、B10 | pbr.js、rocks.js、places/axis.js |
| flora-backdrop | B05、B08 | flora.js、backdrop.js |

这次把 main.js 和 water.js 放进同一个包，避免再出现两个包各改一半水色、合并后叠暗的情况。

## 清理

本次评审用的临时拼图和脚本放在会话临时目录，已全部删除；没有新增跑图。`loop/runs` 里上一轮遗留、没有被任何文档引用的 `guide-1797542034049` 已删除。10 月至 11 月的历史跑图（约 3.4 GB，其中一部分被 LOG.md 引用）不是本轮流程产生的，没有动。
