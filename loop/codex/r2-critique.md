# R10 第 2 轮评审（艺术总监）

- 对比：before `loop/runs/20261218-031547`，after `loop/runs/20261218-050602`（59 视点，errors 0）
- 参考：`research/ref_video/ymy/y01..y12.jpg`
- 亲眼看了 26 对同机位图和 5 张原尺寸局部裁切，拼图在 `/private/tmp/claude-501/s/495321936818/scratchpad/r2crit/`
- 没有重新跑图，帧率数字取自两轮 manifest

## 评分

| | 分数（10 = 圆明园参考片） |
|---|---|
| 改前（031547） | 4.3 |
| 改后（050602） | 4.7 |

净涨 0.4。石头、瓦作尺度、树皮、暮色是真进步；但曝光从「压过头」摆到了「抬过头」，树冠和铺地比上一轮更假，抵掉了大半。

## 逐包结论

### expose-sky-far：中间调达标，暗部丢了

- 白天 p50 全部进了 105–130（zhengmen_eye 128、qinfangting_eye 125、w_pond_bank 115、yihong 106、overview 120），p95 ≤ 190。
- p5 没达标：overview 64、qinfangting_eye 60、w_pond_bank 55、zhengmen 78（要求 25–45）。画面发灰发白，檐下和树荫没有深色。参考帧 y05 的 p5 是 25、y08 是 21。
- dusk 明显变好：地平线有暖橙，园子能看清。但树冠在暮色里发薄荷绿的光。
- night p50 21，达标。
- 天空仍是一片平灰。地平线上多了一条波浪顶的深灰带（zhengdian_front、qinfangting_eye、w_pond_bank），像烟墙，不像远山。
- 墙外林带在 plan_top 里还是一颗颗圆球，overview 里是带白雾补丁的圆鼓包。
- 回退：倒影静止缓存被撤掉，每 500 ms 重拍一次（zhengmen_eye 596→860 calls）。

### ground-shore-rock：本轮最好的一包

- 驳岸石从纸箱棱柱变成圆角叠石，有石纹和苔（w_pond_bank、w_willow、zhedai、qinfangting_eye 都成立）。
- 假山有了苔和地衣（cuizhang、rock_close）。但地衣是全表面均匀的米色碎斑，像迷彩，没有按朝向和高度分布。
- 路边加了踩实土带，方向对；俯视下是 0.6–1 m 宽的米色波浪边（xiaoxiang），像描边。
- 草地在俯视下成了均匀的浅绿，像球场；人眼高度近处是灰地上稀疏几撮草（w_willow、w_road_tree）。
- 驳岸石下面垫着一片平的米色沙裙，水线下还有一圈浅青色的石头影子（w_pond_bank）。

### roof-stone-snow：近看进步，远看退步

- 近景瓦作是真改善：roof_close、bamboo_close 的筒瓦有错缝、有尺度，一间能数出 20 垄以上。
- 远景退步：zhengdian_front、paifang 的正殿屋面在 40 m 外变成带竖向刷痕的平板，垄线消失。上一轮垄线过粗，这一轮没了。
- 檐口勾头滴水在中距离消失，变成一条平板（bamboo_close 右半段、zhengmen_eye）。
- 白石：粗黑大理石纹去掉了，有了接缝。现在是均匀的米白，像纸板模型；雕纹像印上去的。
- 铺地被漂白：paifang、w_zhengdian、qinfangting_eye 的广场是近乎无缝的浅灰白平面（中位 #aca9a4）。棋盘感没了，但砖的质感也没了。
- 雪：屋面从黑白斑马纹变成白色细条纹板，没有积雪厚度（snow_longcui）。
- yihong_in 右侧脊兽仍发白，没解决。

### flora-2：近景进步，中远景退步

- 树干能看清树皮了（w_road_tree），但颜色偏浅偏黄，像木模型。
- 花簇不再是方块像素（yihong_in、w_road_tree）。
- 贴脸的宽带柳条没了（zhedai、dicui）；rain_xiaoxiang 没有巨型竹叶了。
- 退步：33–45 m 以外的树冠全是薄荷绿的棉花团，带深色描边（paifang、zhengdian_front、w_pond_bank、yihong、overview、dusk）。上一轮是近黑团块，这一轮是水彩泡泡，离真实树形更远。
- 柳丝成了荧光黄绿（w_road_tree、qinfangting_eye、yihong）。
- 回退：栊翠庵红梅几乎看不见了（snow_longcui）。上一轮是成片的胭脂红，这一轮只剩枝头几点。原文第四十九回是「十數株紅梅如胭脂一般，映著雪色」。
- zhedai 水面的粉白圆片没动。

## 仍然像游戏的地方（按出戏程度）

1. 画面发灰：暗部被抬起，对比不足，所有东西像隔着一层牛奶。
2. 中远景树冠是薄荷绿泡泡，柳是荧光色。
3. 铺地和白石被洗成一个颜色，屋面远看是刷痕平板。
4. 草地是均匀浅绿，路是描了米色边的灰带。
5. 天空没有云的结构；地平线灰带像烟墙；墙外是圆球林。
6. 雪天屋面是白条纹板，红梅没了。
7. 水面倒影是清晰镜像，水线下有浅青色带，水上漂粉白圆片。

## 回退清单

- 白天 p5 从 27–43 升到 46–78，暗部丢失。
- 中远景树冠由深色叶团变成薄荷绿泡泡。
- 柳丝变荧光黄绿。
- 雪景红梅几乎消失。
- 远景屋面垄线消失，檐口勾头滴水在中距离消失。
- 广场铺地被漂白，拼缝几乎看不见。
- 倒影静止缓存被撤，有水镜头每 500 ms 多画约 250 个 draw call。
- yihong_in 院中多出一个 Q 版人物（上一轮同机位没有），需要确认是否改了默认开关。

## 帧率

没有证实。两轮都在抢 GPU 的机器上跑：031547 min 5.1，050602 min 10.4；改后 59 个视点里 31 个低于 30。A/B 交替两轮也分不出胜负。下一轮要求在空闲机上连跑两遍，并在 manifest 里记录系统负载。

## 下一轮修改单（基线 050602）

| 包 | 内容 | 独占文件 |
|---|---|---|
| tone-sky-reflect | 去掉白天加法提亮、恢复暗部；云层结构；地平线灰带；墙外林带；恢复倒影缓存；跑图记录负载 | main.js、atmosphere.js、sky.js、backdrop.js、loop/run.mjs |
| flora-3 | 中距离树冠 LOD、叶色、柳色、树干色、红梅、水面花瓣、花廊叶片 | flora.js、plum.js、seasonalFlora.js、places/flowerWalk.js |
| roof-paving-stone | 铺地砖色与拼缝、远景屋面垄线、檐口、白石风化、积雪厚度、脊兽 | arch.js、pbr.js、textures.js、snow.js、places/axis.js、places/entrance.js |
| ground-water | 草地覆盖与颜色、路边土带、驳岸沙裙与水草、假山苔按朝向、水面倒影打散、水下浅色带 | terrain.js、grass.js、water.js、rocks.js、places/shore.js |

方位修订 L1–L7、室内、人物仍未动，等观感过线后再做。
