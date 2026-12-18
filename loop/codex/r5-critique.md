# R10 第 5 轮验收与下一轮问题清单

改前：`loop/runs/20261218-155451`（59 机位）　改后：`loop/runs/20261218-202840`（63 机位，提交 e1d0ff3，五个包全部合入，无回滚）
对比方法：同名截图逐对用眼看了 22 对，另看 4 个新增贴水机位、8 个中高度站点、出片 4 张；对照 `research/ref_video/ymy/sheet.jpg` 和 `research/ref_video/ref2/m17.jpg`。颜色和分位数取自截图像素与 manifest。

## 评分

| | 分数（10 = 圆明园参考片） |
|---|---|
| 改前（155451） | 5.6 |
| 改后（202840），实时画面 | 5.8 |
| 出片质感（光追，4 张试片） | 5.2 |

净涨 0.2。建筑、水、中轴都往前走了一步，但植被这一包把步行视角和俯瞰一起拖了回去，两头相抵。出片模式能跑通，但现在的成片并不比实时截图更像参考片。

帧率这次可以下结论：负载 3.2，全局 36.6，最低 37.2（cuizhang），控制台 0 错误，预算 30。

## 真的变好的

| 项 | 视角 | 改前 → 改后 |
|---|---|---|
| 瓦面 | roof_close、zhengmen_eye、yihong_in、w_zhengdian | 镀锌管 → 能数出瓦节，有成片旧瓦和苔斑，檐口分得出勾头滴水；中距离也还看得见垄线 |
| 水色 | w_pond_bank、ouxiang、zhuijin | 奶青平板 → 深色水，栏杆和亭子的倒影被波纹打碎；zhuijin 的深色弧带没了 |
| 中轴 | paifang、zhengdian_front、neian_view、w_willow | 从牌坊正面第一次能看到大观楼压在正殿之上（脊高 25.5 m），池对岸也能望见 |
| 贴水机位 | lo_dicui、lo_qinfang、lo_bank | 新增。这三张是目前全套里最接近参考片构图的 |
| 檐下亮度 | zhengmen_eye、yihong_in | p5 25→57、18→50，檐下不再死黑 |
| 柳 | w_pond_bank、zhuijin、lo_qinfang | 虚线 → 成幕的垂条 |
| 雪 | snow_longcui | 屋面雪不再发蓝，檐口雪唇不齐 |
| 翠嶂 | w_gate_in | 木牌和箭头没了，换成嵌在山石里的白石题刻 |
| 暮色 | dusk | 树冠留住了绿，不再是灰烬色 |
| 院门 | w_xiaoxiang_gate | 门钉去掉，p5 6→18 |

## 回退（本轮新造成的）

1. **步行视角的树冠成了黑色像素团。** w_road_tree 的 p50 从 63 掉到 42、p5 只有 7；树冠是一坨坨近黑的方块，边缘是锯齿，原来的桃花和草坡被灌木团挡掉。rock_close、w_willow 左侧的乔木则相反，是发白的棒棒糖。同一种树在不同机位一黑一白，原因是 `flora.js:2005` 和 `flora.js:2023` 的叶片着色仍按相机高度分支（8–20 m 之间切换），上一轮只清了 main.js。
2. **俯瞰变成一片密林。** overview p50 116→97、饱和度 0.20→0.28；overview_n 86 / 0.27；yihong、qiushuang、zhuijin、ouxiang、huajing、hengwu 这些站点 p50 75–92、饱和度 0.29–0.38，全部落在 LOOK 之外。乔木从 1504 加到 2261 株，池岸线、园路和院落关系被树冠盖住。
3. **滴翠亭站点被树叶整个挡住。** dicui 画面右半是一丛贴脸的大叶子，亭子看不见。`flora.js:1471` 的视线走廊只按 main.js viewFor 的公式算，config 里自定义位置的机位（dicui 在 [34, 9, 4]）不在其中。huajing 的牡丹亭一侧也还被遮。
4. **红柱发粉。** yihong_in 红色像素中位从 (112, 39, 36) 变成 (129, 79, 74)，柱子是三文鱼色平涂加白点；w_zhengdian 同样变浅。根因是 `arch.js:386–387` 做旧时把漆面往灰白混了 0.40，再整体提亮。光追出片里同一根柱子是正常的深朱红，说明问题在实时着色。
5. **潇湘馆院门是薄荷绿平涂。** w_xiaoxiang_gate 门扇和门框成了一整片浅青绿色，没有木纹和明暗，墙从抹灰变成了白砖。
6. **天空变成一张灰纸。** w_pond_bank 天空的 B−R 从 19 降到 7，云的层次没了。`main.js` 昼景 `sat` 0.40→0.17。参考 m17 的天是有蓝灰层次的薄云。
7. **草地发白发平。** rock_close、w_gate_in：草叶是浅灰绿的平涂尖片，没有明暗；`grass.js` 把叶色整体乘了 (1.36, 1.49, 1.16) 又去了 18% 饱和。
8. **假山长了豹纹。** rock_close、w_gate_in：石面上是一粒粒等大的黑色椭圆斑（`rocks.js:666–686`、`795`）。
9. **雨景院子不湿了。** rain_court：地面是米色平板加黑线，灯下的水光和湿反射没了。
10. **荷叶背面是纯黑。** lo_ouxiang：`flora.js:2703` 背面乘 0.055；正面是没有明暗的亮绿折纸。w_pond_bank 远处荷床也有成片黑块。

## 仍然像游戏的

- **复道像红色脚手架**（paifang、neian_view、zhengdian）：正殿两侧是一排排细红柱，没有栏板、挂落和屋面的分量。
- **牌坊抱鼓石过大**，像四个卷轴；柱身云纹是贴上去的浮雕条。
- **倒影是规则的正弦折线**（lo_qinfang、neian_view）：栏杆倒影成了等幅锯齿（`water.js:434–440`）。
- **墙外林带是一颗颗圆球**（zhengdian、hengwu、yihong 上缘），比园内树亮。
- **正殿后的槐树从殿脊和大观楼之间冒出来**（zhengdian_front、w_zhengdian），像长在屋顶上。
- **竹竿是黄绿平涂**（xiaoxiang_in 饱和度 0.49）。
- **铺地**现在是均匀方格加黑线，逐块色差几乎看不出（paifang、yihong_in）。
- **墙根返潮带**有了，但上缘是一条清楚的描边线（wall_base）。
- 步行和中景仍然没有景深。

## 上轮验收标准的达成情况

| 标准 | 结果 |
|---|---|
| 没有按相机高度的调色分支 | main.js 做到；flora.js、backdrop.js、sky.js 里还有 |
| zhengmen、zhengdian、xiaoxiang、ouxiang p50 100–138 | zhengmen 115、zhengdian 105 达到；xiaoxiang 90、ouxiang 81 未达 |
| 俯瞰饱和度 0.20–0.28、p50 90–125 | overview 97 / 0.28 压线；overview_n 86 未达 |
| w_pond_bank 水面中位 45–65、能认出倒影 | 达到（53） |
| roof_close 板瓦沟、瓦节、勾头滴水 | 达到 |
| 绿柱 `#3a5348–#48604f` | 未达，仍偏青 |
| 正殿之上看到大观楼 ≥ 两层 | 达到 |
| 树冠轮廓细碎、冠内有暗部 | 未达，反而更糟 |
| 柳叶占比 ≥ 30% | 达到 |
| 荷叶有卷叶立叶浮叶、叶色 `#5f7a3e–#7a9450` | 形态有了，颜色过艳、背面纯黑 |
| 假山孔洞、沟槽、层理 | 未达，成了豹纹 |
| 四个 lo_* 机位出图 | 达到 |
| fps ≥ 30 | 达到（最低 37.2，负载 3.2） |

## 出片模式

本次用 `node loop/photo.mjs --only w_pond_bank,zhengmen_eye,yihong_in,dusk --samples 128 --size 1280x720` 跑了一遍，四张都出图，每张 21–33 秒，无错误。看完已删除输出（loop/photo 还没进 .gitignore）。

| 机位 | 与实时并排 | 与 m17 的差距 |
|---|---|---|
| zhengmen_eye | 四张里最好：檐下由外到内渐暗，瓦垄是真实起伏。但 p50 148，比实时高 26；檐下 p5 只有 7 | 铺地拼缝没了，墙面是平灰 |
| yihong_in | 红柱是正常的深朱红（比实时好）。但阳光下的地面烧成纯白，影子是硬边；p50 78，比实时低 26；屋面成了黑白条纹 | 没有柔影，没有地面反光照亮檐下 |
| w_pond_bank | 水里几乎看不到红栏和水榭的倒影，比实时还弱；岸石成了光滑的绿灰团，岸上草没了；荷叶过曝成柠檬绿 | m17 的水是深色镜面加清楚的倒影 |
| dusk | 暖光照到树冠和屋面，窗里透灯，比实时好 | 水面是一块黑，没有映天光；墙外林是硬边色块 |

打 5.2 分。间接光只在 zhengmen_eye 和 dusk 上起了作用。主要问题：

- 曝光增益被夹在 0.7–2：zhengmen_eye 需要 0.49、yihong_in 需要 3.59，两张都偏离实时 26，超出「相差 ≤ 15」。
- 太阳是硬平行光，没有半影。
- 程序着色的材质没带过去：假山、铺地拼缝、草地、瓦面色差在出片里是平色；`photo/materials.js` 还单独改了石材底色。
- 水面没有反射出场景。
- 每张裁掉 5–6 万个实例（`photo/convert.js:74–80`），视锥外的树不参与间接光和倒影。

## 下一轮问题清单（按严重度）

| 编号 | 级别 | 问题 | 位置 |
|---|---|---|---|
| R6-01 | P0 | 步行视角树冠成黑色像素团或发白棒棒糖，同一树种随相机高度变色 | flora.js:1981–2035 |
| R6-02 | P0 | 滴翠亭站点被树叶挡死，huajing 半遮 | flora.js:1471–1503 |
| R6-03 | P0 | 俯瞰与中高度站点偏暗偏艳，密林盖住池岸和园路 | flora.js 配植与冠色 |
| R6-04 | P0 | 红柱发粉、潇湘馆院门薄荷绿平涂 | arch.js:377–440、2689 起 |
| R6-05 | P1 | 天空灰平无云层次 | main.js 昼景 sat、sky.js |
| R6-06 | P1 | 草叶发白平涂 | grass.js |
| R6-07 | P1 | 假山豹纹斑 | rocks.js:666–686、795 |
| R6-08 | P1 | 荷叶背面纯黑、正面平涂亮绿 | flora.js:2690–2703 |
| R6-09 | P1 | 复道像脚手架，抱鼓石过大 | places/axis.js:508–690 |
| R6-10 | P1 | 倒影正弦锯齿 | water.js:434–440 |
| R6-11 | P1 | 雨景地面不湿 | pbr.js |
| R6-12 | P1 | 出片：曝光夹取、硬阴影、过曝、材质不一致、水无倒影、实例裁剪 | web/src/photo/* |
| R6-13 | P2 | 墙外林带圆球、比园内亮 | backdrop.js |
| R6-14 | P2 | 殿后槐树冒出屋脊 | flora.js courtHuai |
| R6-15 | P2 | 竹竿黄绿平涂 | flora.js:2358 |
| R6-16 | P2 | 铺地色差消失、返潮带描边 | pbr.js |
| R6-17 | P2 | 绿柱仍偏青 | arch.js |
| R6-18 | P2 | loop/photo 未进 .gitignore | .gitignore |

## 下一轮分包（4 个，文件互不相交）

1. **flora-repair**（flora.js、seasonalFlora.js、backdrop.js）：R6-01、02、03、08、13、14、15。
2. **timber-stone**（arch.js、places/entrance.js、places/axis.js、rocks.js、pbr.js）：R6-04、07、09、11、16、17。
3. **sky-ground-water**（main.js、sky.js、grass.js、terrain.js、water.js、atmosphere.js、loop/config.json）：R6-05、06、10，并负责全局曝光复核。
4. **photo-parity**（web/src/photo/*、loop/photo.mjs、.gitignore）：R6-12、18。

未入包：engine-health（AGENTS.md 与 loop/health.mjs，循环脚本已排）、方位修订 L1/L2/L3/L5/L6、园墙相邻段标高差（places.js）、翠嶂小径宽度（paths.js）、景深、室内。
