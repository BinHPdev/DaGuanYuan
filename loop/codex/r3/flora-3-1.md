# 修改单 flora-3-1：中距离树冠、叶色与柳色、树干、红梅、水面花瓣

## 工作规则（必须遵守）
- 工作目录 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r3-flora-3 是一个独立副本（Three.js + vite 的《红楼梦》大观园 3D 游园）。
- **只允许修改这 4 个文件**：`web/src/flora.js`、`web/src/plum.js`、`web/src/seasonalFlora.js`、`web/src/places/flowerWalk.js`。其它任何文件（尤其 main.js、grass.js、terrain.js、layout.json、loop/*）一律不准动。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由监工来做）；可以 `node --check web/src/xxx.js` 做语法检查。
- 不准新增/下载贴图。可用的现成 CC0 贴图：`web/public/tex/nature/leafset009/{color,opacity,normalgl}.jpg`（3×2 图集，6 片卵形阔叶，1K）和 `web/public/tex/nature/leafset010/`（掌状裂叶，同样 3×2 图集）。它们已在 assets/CC0_SOURCES.md 登记，但目前 web/src 里**没有任何代码加载它们**——要用就自己 `new THREE.TextureLoader().load('/tex/nature/leafset009/color.jpg')` 之类（注意 vite base；看 flora.js 里其它贴图怎么拼路径，例如 triplanarPBR 的 'nature/bark_brown_02'，照同一方式）。
- 不准恢复「绿色钳制」（不准再把绿色通道硬截断/硬限幅来压绿）；不准让任何树冠出现近黑的星形团块。
- 改完在最后回复里列出：改了哪些文件、每处做了什么（带函数名/大致行号）、自评哪里可能还不够。

## 目标质感
参考帧是一段 4K「复原圆明园」影片：research/ref_video/ymy/y05.jpg、y08.jpg（请用你的工具看一下这两张图背景里的树）。30–200 m 的乔木要像那里背景里的树——叶团分层、轮廓破碎透天、能看到枝干、受光面橄榄绿而背光面深绿、阴影是有细节的暗绿而不是黑。现在本项目里它们是**带深色描边的薄荷绿棉花团/棒棒糖**（细直树干顶一个圆球），是全片最假的东西。

## 我在现状截图上看到的具体问题（基线 R9）
- w_pond_bank（池岸看对面山坡）：山上十几棵树全是「细杆 + 一个圆头」的棒棒糖，冠是平滑的单个椭球，边缘一圈深绿描边，冠内没有任何透天孔，看不到一根枝。
- paifang（牌坊后方殿顶上的树）：同样是圆团、亮薄荷绿、边缘深色描边；不同树种全是同一个绿。
- overview：全园上千棵树是均匀的圆点，像撒的绿豆；没有树种色差。
- w_road_tree：垂柳是荧光黄绿（明显比周围乔木亮且黄），柳丝像纯色线没有叶；树干（前景大树）是浅黄灰木模型色。
- snow_longcui：栊翠庵红梅几乎看不见，只有零星红点，读不出「十數株紅梅如胭脂一般，映著雪色」（research/yuanwen/ch049.txt）。
- zhedai / 池面：落花是 0.12 m 的粉色圆片（discMesh），远看像小睡莲叶。
- w_yihong_court：花廊藤叶是低模三角片。

## 要改的（逐条）
1. **LOD 结构**（flora.js `lodSet` 调用处约 1784 行，现在 33/45 m 就切到壳体 far 模板）。改为三档：
   - 近档（现有 tpl）：0–45 m（槐/榆/courtHuai 现在 33 m，可保持 33–45）。
   - **新增中档**：45–160 m，用近景同一套叶团结构（同样的 lobes、同样的主枝 tubeAlong 几何、cards() 的 crown 分布逻辑），卡片数降到近景的 30–40%，单卡 0.9–1.3 m，卡片**分布在体内而不只在壳上**（半径分布用类似 `0.25 + 0.75*cbrt(rnd)`），保留主枝几何（root→elbow→tip 的 tube，可以 sides 降到 4，二级小枝可省）。中档用近景的叶贴图（broadleafTexture，走 bledTexture），**不要用 clusterTexture 壳**。
   - 远档（现有 low 壳体）推到 160 m 以外。
   - lodSet 目前是两档（near/far），需要把它扩成可接受多档（例如 `lodSet(mats, [levels...], [dists...])`），保持「每棵树有稳定的阈值抖动避免整排同时切换」的逻辑；其它调用者（willow、bamboo、lotus、outer）保持原行为。
   - 三角形预算：全量视点相对基线 ≤ 1.15 倍。如果超了，先减远档（壳体）的卡片数，再减中档。请在回复里估算每棵树三档的三角形数（近/中/远）。
2. **树形**：每个叶团（lobe）之间留空隙，叶团不要互相融成一个大椭球；叶团上下错落（同一棵树的 lobe y 至少有 ±15% 冠高的差）。从 w_pond_bank 的距离（60–150 m）看，树冠轮廓内至少 10% 的像素透出天空或枝干。具体可做：中档/远档的每个 lobe 卡片向 lobe 中心收缩一点（reach ≤ 0.85 r）、lobe 之间的 `bridge` 卡在中远档不要；远档 cards(far) 现在是「切平面贴在椭球壳上、Stratify 均匀铺满」——这就是棉花团和描边的根源，改为体内分布 + 随机朝向偏向上。
3. **受光**：卡片法线向上、向外偏置（例如 normal = normalize(outward*0.6 + up*0.5 + 随机*0.2)），使叶团顶面亮、底面暗；保留 aCrownAO（中档和远档也要写 aCrownAO，broadMat 的 shader 依赖它）。`foliageLit` 的透射项 `vec3(1.0,1.05,0.85) × trans(0.25)` 是变薄荷色的来源之一：**改为 vec3(1.0,0.95,0.55)，强度 0.10**，并且只在逆光时出现（现在 backLight^3 已经是逆光门，但要再乘一个 `smoothstep(0.5,0.9,backLight)` 之类，保证顺光/侧光时为 0）。同时检查 broadMat 里 `bounce = diffuseColor * vec3(0.96,0.93,1.12) * (1.19+...)` —— 偏蓝的 bounce 系数 1.12 和 1.19 的底数很可能是薄荷/青色和「背光面不够暗」的来源，背光面需要明显更暗（见第 4 条色值）。
4. **颜色**（屏上实测，sRGB 输出值）：
   - 受光叶团落在 #55683c–#6b7c48，背光叶团 #26331f–#35432a；
   - 整棵树的屏上中位亮度不亮于 #5a6a45、不暗于 #3a4630；
   - 不同树种要有色相差别：槐 huai/courtHuai 偏黄绿、松 pine/outerPine 偏蓝黑绿、梧桐 wutong 偏灰绿、榆 yu 中性橄榄、generic/outer 介于其间；不要全园一个绿。请在 SPEC 的 lobe 颜色上做（现在全是 #3d5030~#455833 一个色）。
   - 注意 broadMat 里有 `olive /= sqrt(1+ratio²)` 的肩部压缩——它可以保留，但最终屏上值要满足上面区间；如果需要，调 shoulder 和 bounce，而不是硬截绿通道。
5. **描边**：远景簇贴图的 alpha 边缘做颜色外扩。bledTexture 目前对 a<8 的透明像素填的是「整张图不透明像素的平均色」——对 clusterTexture 来说这个平均色偏暗，mip 后边缘就成了深色描边。改为真正的 dilation（把最近不透明像素的颜色外扩若干像素，或多轮 3×3 邻域平均填充），并确认 clusterTexture、broadleafTexture、中档用的贴图全部走这个路径。paifang、xiaoxiang_in 里树冠边缘不能再有深色描边。另外检查 clusterTexture 画叶子时是否用了暗色 stroke/深色底叶层，若有，去掉或提亮。
6. **垂柳**（`strandTexture` / `strandMaterial` / willow 的 foliageLit trans 0.25）：现在是荧光黄绿。目标屏上：受光柳丝 #66783c–#7a8a48，背光 #3d4c28；柳丝上能看到细叶（strandTexture 的 leafAt 叶片要比现在更明显地从枝条上分出来，叶片细长、交错、带一点明暗），而不是纯色线；远景柳（willow-strands-far）不能比周围乔木亮超过 15%。同时把柳的 trans 也降到 0.10 并用新的黄绿透射色。
7. **树干**：`barkTint` 的 gain 1.25（及 1.38），加上 `barkTintFor` 的 ×1.57/×1.46 倍乘、各树种浅色 bark（'#cfc6b8'、'#d2d8c0'、'#c4ae9c'、'#b9ae9c'、'#ada59b'、'#bba89b'、plum 的 '#a5988c'）让 w_road_tree 的树干像浅色木模型。目标屏上：受光树皮 #6a6258–#857a6c，背光 #2e2a26–#3c3732（灰褐）；根部 0.5 m 有苔和泥的深色（barkTint 里已有 moss lerp，但要更暗、更集中在 0–0.5 m）。farBarkMat 同步调。
8. **红梅**（plum.js `flowers()`）：冬季花卡现在 0.23–0.31 m 且 40% 跳过，snow_longcui 里几乎看不见。恢复成「每枝成串的花簇」：沿每段 internode 放 2–3 个花簇卡，不再随机跳过 40%（最多跳过 10%），卡尺寸 0.32–0.45 m；花色胭脂红 #b0303c 一档，花心略浅（plumBlossoms 里的渐变：中心 #8a1937 太暗，改为外瓣 #b0303c、中心略浅 #c85560 一类，雄蕊保留浅黄小点），花簇在贴图里更密（7 朵→10–12 朵，含 2–3 个花苞）。目标：snow_longcui 画面里红色像素占 1.5–4%，一眼能看出「十數株紅梅如胭脂一般，映著雪色」，但不要回到上一轮的「粉色方块团」——每个卡必须是能看出单朵花和花苞的簇，卡边不能看出方形。seasonalFlora.js 里 winter 时 `mat.color.copy(base)` 对 plum 的处理请确认不会把花颜色洗成粉/白。
9. **水面落花**（flora.js `discMesh(buckets.petals, '#f3b6c2', 0.12, ...)` 约 1810 行）：改成 2–3.5 cm 的不规则花瓣片（自己建一个小的不规则 ShapeGeometry：一端尖一端圆的瓣形，每实例随机缩放 0.02–0.035 m、随机旋转），颜色 #e8c9cc；数量减到现在的 40%（在实例矩阵层面抽样即可）；并且**成带状聚在岸边和回水处**（如果 buckets.petals 的位置是均匀撒的，就按到岸距离/已有位置做聚类：保留那些靠近岸线的，或把每个实例向最近的若干「漂流带」中心吸附）。zhedai 里不能再被看成小睡莲叶。seasonalFlora.js 里 petals 分支如依赖 discMesh 的结构，一并适配。
10. **花廊藤叶**（places/flowerWalk.js 的 `spray()` / leaves 实例）：现在是低模三角片（w_yihong_court 能看到）。换成带 alpha 的叶片卡：用 leafset009 的 color+opacity（3×2 图集，每实例随机选一格，用 instanced attribute 或者把 6 格做成 6 个子几何合并），alphaTest 0.4~0.5、DoubleSide，颜色保持现有的绿色 tint 区间但别比乔木亮；卡片尺寸与现有 spray scale 对应（单片叶约 8–14 cm，每个 spray 点 2–3 片）。三角形数不要比现在多太多。现状 w_yihong_court 里藤上的小花（flowers 实例）也是同样的折纸三角片，顺手改成带 alpha 的小花卡（可程序生成 5 瓣花 canvas，走同样的颜色外扩），颜色保持现有 tint。
11. **dusk / 远景整体**：dusk 鸟瞰里全园树冠是发灰的薄荷色棉花团、边缘一圈亮/暗轮廓；改完后应是暗橄榄绿、有明暗分层的树群。

## 现状基线三角形数（监工的预算基准，≤1.15 倍）
overview 5.52M、qinfangting_eye 6.43M、xiaoxiang 3.75M、xiaoxiang_in 4.92M、zhengdian_front 2.19M、paifang 2.24M、yihong 2.15M、dusk 3.65M、dicui 3.30M、snow_longcui 2.36M、rain_xiaoxiang 4.85M、zhedai 7.44M、w_pond_bank 5.94M、w_willow 6.02M、w_road_tree 2.82M、w_yihong_court 3.75M。overview/dusk/zhedai 是中档 LOD 增量最大的地方，要特别控制。

## 验收（监工会截图逐项看）
- paifang、zhengdian_front、w_pond_bank 背景乔木：能指出至少三层叶团和露出的枝干，轮廓内有透天孔洞，没有圆形或棒棒糖轮廓，没有深色描边。
- overview、yihong 每个树冠有受光面和背光面，且不是薄荷色。植被屏上中位亮度不高于 #5a6a45、不低于 #3a4630。
- qinfangting_eye、w_road_tree 柳丝不是荧光黄绿，亮度不超过相邻乔木 15%。w_road_tree 树干是灰褐而不是浅黄。
- snow_longcui 红梅一眼可见，红色像素占 1.5–4%。
- zhedai 水面没有圆片。w_yihong_court 藤叶不是三角片。
- zhedai、dicui 仍没有贴脸宽柳条；rain_xiaoxiang 没有占屏超过 15% 的单片竹叶（竹子别动坏）。
- 三角形 ≤ 基线 1.15 倍；fps ≥ 30；控制台 0 错误（注意 shader 编译错误）。
