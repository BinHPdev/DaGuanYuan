# 修改单 flora-1：植被（乔木、垂柳、荷、草、竹）

## 工作规则（必须遵守）
- 工作目录是一个**独立副本**：/private/tmp/claude-501/s/495321936818/scratchpad/dgy/r1-flora（Three.js + vite，《红楼梦》大观园 3D 游园）。
- **只允许修改**：web/src/flora.js、web/src/grass.js、web/src/planting.js、web/src/seasonalFlora.js、web/src/plum.js，以及在 web/public/tex/nature/ 下新增程序生成贴图（如需要）。其他任何文件（尤其 main.js、water.js、terrain.js、layout.json）一律不改。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由监工来做）。可以用 `node --check` 做语法检查。
- 不改 buildFlora、buildGrass、setSeason、floraUniforms 的导出签名；buildFlora 返回的 group 结构不变（荷的 InstancedMesh 仍要带 `userData.lotus = true`，main.js 用 `floraGroup.children.filter(o => o.userData.lotus)` 在雪天/冬季隐藏荷叶）。
- 贴图只能程序生成或下面已备好的 CC0。不要引用 research/ 下任何图片。
- 完成后在最后回复里列出：改了哪些文件、每处做了什么、估算三角形增量、自评哪里可能还不够。

## 已为你备好的 CC0 贴图（ambientCG，已登记 assets/CC0_SOURCES.md）
- web/public/tex/nature/leafset009/{color.jpg, opacity.jpg, normalgl.jpg}：1024² 图集，2 行 × 3 列共 6 片**卵形锯齿阔叶**（黑底，opacity 为 alpha）。用于槐/榆/generic/桑等阔叶小枝。
- web/public/tex/nature/leafset010/{color.jpg, opacity.jpg, normalgl.jpg}：1024² 图集，2 × 2 共 4 片**掌状裂叶**，用于梧桐。
- 没有柳叶套，柳叶请程序生成（窄披针形）。
- 推荐做法：在启动时用 canvas 把若干片叶子（从图集裁取，随机旋转/缩放/轻微调色）沿一根画出来的细枝排成「一段带 20–40 片叶的小枝」贴图，512²，作为叶卡贴图（alphaTest + alphaToCoverage）。叶片颜色要压暗去黄（原图偏黄绿，需要往 #3f5230 反照率靠拢）。

## 审美标准
参考的是 4K「复原圆明园」影片帧：树像真树（高、有分枝、细碎叶片、冠层有体积自阴影），垂柳千丝成帘垂到水面，荷叶成片、有立叶和翻卷、片与片之间有净水，草是深色成丛的。整体低饱和、偏暗的橄榄绿，不是游戏素材里的亮绿团块。

## 现状截图里看到的具体问题（监工亲眼看的）
- qinfangting_eye（沁芳亭桥上平视）：右侧前景树的叶卡是一张张 0.5–1 m 的亮绿平面，单片叶子像手掌甚至脸盆大，边缘平涂，颜色偏亮黄绿；远处树冠是一团团圆球。
- rock_close（假山脚近景）：左侧树叶同样是米级大卡、亮绿；地上的草是**稻草色/米黄色**、宽 3–5 cm 的单片，稀疏地一棵棵插在地上，不成丛，像纸条。
- overview（全园鸟瞰）：所有乔木高度一样（约 6–8 m），没有任何一棵高出殿宇屋脊，看不到天际线乔木层；树冠是深色团块。
- ouxiang（藕香榭俯视）：荷叶是**浅灰绿色的平圆片**，大小一致、均匀撒满整个池面，像硬币；没有立叶、没有成片、没有净水区分。
- dicui（滴翠亭）：前景垂柳柳条稀、偏黄橄榄色，是一绺绺粗带子；岸上草同样稻草色宽片星状散布。
- yihong（怡红院鸟瞰）：粉花树像粉色棉花球/实心球，白花树像撒了白点的团块。
- xiaoxiang（潇湘馆）：竹林整体偏亮偏黄绿。

## 逐条要改（艺术总监修改单原文 + 监工补充）
1. **高乔木骨架**（flora.js SPEC、treeTemplate）。新增槐（huai）、榆（yu）两个高乔木规格：高 12–18 m，冠幅半径 4–6 m，主干、一级枝、二级枝三级可见（用现有 tubeAlong）；全园 30–40 株，布在围墙内侧、山坡、殿堂和院落背后，形成天际线（可在 planting.js 新增一个导出的选点函数，由 buildFlora 内部调用；位置必须避开建筑 exclusions、路、水面，复用 buildFlora 里已有的 blocked/onLand/pathNear/okTree 逻辑）。现有 generic、wutong 的树高提到 9–12 m（注意它们会被 emit 的 scale 0.65–1.3 缩放，请调 SPEC 或缩放范围使实际高度落在 9–12 m）。
   - 监工补充：overview 里必须能看到一批明显高出屋脊（殿宇屋脊约 8–11 m）的乔木冠层。树冠不要是一个椭球，要由 3–6 个不规则冠团组成、冠团之间留出可透天的缝隙，能看到枝干。
2. **叶片尺度**（cards()）。每张卡片改成「一段带 20–40 片叶的小枝」，贴图 512，alpha 测试加 alphaToCoverage；卡片边长 0.35–0.6 m（现在是 `size * r`，即 2–4 m，这是米级叶卡的根源）；近景每株 400–900 张，按冠层外壳加权分布（外壳密、内部疏）；60 m 外用现有两级 LOD 的远级（lodSet 机制已存在，远级可以用更少、更大的卡）。删掉会露出来的实心 blob 内核（treeTemplate 里的 `core.push(blob(...))`），改成内部一层暗色枝叶卡。
   - 性能：三角形不得超过下列基线的 1.15 倍（每机位）：overview 6.58M、qinfangting 6.64M、qinfangting_eye 6.52M、xiaoxiang 6.52M、yihong 4.06M、ouxiang 5.56M、luxue 10.46M、gongdu 3.36M、dicui 5.94M、rock_close 6.12M；fps 目标 ≥ 30。所以近级（高卡数）只能给离相机近的少数几十株，远级必须很省。可以把卡片做成每张 2 个三角形，近级半径 ~40–60 m。
3. **叶色**。受光面在屏上中位约 #4f5f3a，背光 #262e1f；本包自测以**反照率 #3f5230 上下**为准。去掉 `desat(color, 0.28)` 造成的发灰和 `shade = ao * (0.82 + 0.28 * top)` 的假渐变，改为按到冠心距离做遮蔽（冠心 0.35，外壳 1.0）；透光只在逆光时出现（foliageLit 的 trans 默认 0.45 → 0.25）。SPEC 里各 lobe 的颜色（#557f34、#6c9646 等偏亮偏饱和）一并压到反照率 #3f5230 附近，物种之间只做小幅色相/明度差异。
4. **垂柳**（willowTemplate、strandGeometry、strandTexture）。树高 8–10 m，主干倾斜 10–20°、有瘤节，二级枝先上扬再下垂；柳条数量加到现在的三倍，每条宽 8–10 cm，外层垂到离水面 0.5 m 内（离地 0.5 m 内）；色 #5b6b3a，不发黄（现在 base 是 desat('#86984c') 偏黄）。柳条要细、密、成帘，看上去是千丝万缕的帘子，而不是几绺宽带子。
5. **荷**（lotusMeshes、lotusLeafGeo、discMesh）。立叶：柄高 0.4–1.2 m，叶径 0.5–0.9 m，浅碗形，边缘 6–10 道起伏，每片倾斜 ±25°，叶脉放射状贴图（lotusTexture 要能看见从中心放射的叶脉和中心小点，颜色深）；浮叶平贴水面；约一成卷边枯黄叶；少量粉花（openLotus）和莲蓬。**成片分布**：每片 8–15 m 宽，总量占池面 30–50%，片与片之间留出净水（现在 mats 是均匀撒点——请在 lotusMeshes 内部按噪声/若干片中心重新组织：片内密到叶叶相叠，片外基本无叶；若需要更多叶子，在片中心附近自行补点，片区必须仍在原 mats 覆盖的水面范围内，不要长到岸上或建筑下）。受光 #5f8a4a，叶背 #86a070（现在整体浅灰绿发白——需要明显更深更绿、带一点光泽）。总量 ≤ 25 万三角形，60 m 外退成平片。
   - 监工补充：ouxiang 俯视里不能再看到浅色平圆片均匀撒点；立叶要至少占三成，从斜上方看能看到叶柄和碗形侧影。
6. **花树**（blossomTexture、blossomClusters）。花瓣贴图画成五瓣花形，簇生在枝上，花枝可见；不出现方块或十字碎屑，不出现粉色实心球（yihong 里现在就是粉色棉花球）。海棠保持伞形（haitangFringe 的伞形结构保留）。花卡同样缩到 0.3–0.5 m，绿叶卡用第 2 条的小枝卡。
7. **草**（grass.js clumpGeometry、grassMaterial）。叶片宽 ≤ 1.2 cm，带中脉明暗（可在 shader 里按叶宽方向做中脉亮线/两侧略暗），成丛（每丛 8–15 片从同一点放射）、部分倒伏；色 #4f5c36–#5d6a3e（现在是稻草色/米黄）；只长在草地区、石根和岸边，院内和铺地不长（现有 uPaveT/路径遮罩逻辑保留）；草叶总数仍 ≤ 230k。
8. **竹**（bambooTemplate、culmMaterial、bambooLeafMaterial）。竿和叶整体压暗四分之一，去掉发黄；近景竹节保留。

## 验收（监工会截这些机位）
qinfangting_eye, qinfangting, ouxiang, dicui, yihong, overview, xiaoxiang, rock_close, luxue, gongdu。
- qinfangting_eye 前景树叶单片不大于人手掌的视觉尺度，看不到米级叶卡；
- overview 里能看到高出屋脊的乔木层；
- 植被屏上中位色亮度不高于 #5a6a45；
- 垂柳柳条成帘、垂近水面；
- ouxiang 和 dicui 里荷叶有立叶、成片且留出净水，没有浅色平圆片；
- yihong 的花树没有方块碎屑和实心粉球；
- 草不再是稻草色宽片；
- fps ≥ 30，控制台 0 错误，三角形 ≤ 基线 1.15 倍。

请一次性把 8 条都做完，不要只做一部分。注意 cards() 被 shrub、outer 等多处复用，改尺寸时逐一检查每个调用者；贴图加载用 THREE.TextureLoader 加载 `/tex/nature/leafset009/color.jpg` 这类绝对路径（参考 flora.js 里现有 BARK 贴图的加载方式），加载失败要有程序生成的回退，不能抛错。
