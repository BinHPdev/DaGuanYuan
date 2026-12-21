# 工作包 flora-2 修改单 #1：树冠体积与受光、树干、花、近景柳竹、高树天际线

## 规则（先读）
- 工作目录 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r2-flora-2 是一个独立副本（Three.js + vite 的《红楼梦》大观园 3D 游园）。
- **只允许修改**：web/src/flora.js、web/src/plum.js、web/src/seasonalFlora.js。其它文件一律不动（尤其 main.js、terrain.js、arch.js、rocks.js、backdrop.js、grass.js、layout.json）。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由监工做，副本 vite 已在 5184 端口跑着，会热更新）。
- 可以 `node --check web/src/flora.js` 做语法检查。
- 不新增任何下载贴图；只用已登记的 LeafSet009/010（web/public/tex/nature/leafset009、leafset010）和程序生成的 canvas 贴图。
- 性能：叶卡四边形和 InstancedMesh 实例总数不超过基线的 1.1 倍。基线实测：InstancedMesh 实例总数 62,612；alphaTest 卡片四边形约 304,600。fps 下限 30，控制台 0 错误。
- 改完在最后回复里列出：改了哪些文件、每处做了什么（带函数名/行号）、高树株数与位置范围、自评哪里可能还不够。

## 参考审美
research/ref_video/ymy/y08.jpg（垂柳千丝、乔木有体积和自阴影，阴面是有细节的暗橄榄绿而不是黑）、y10.jpg / y11.jpg（远景树群：圆润云朵状、受光面亮橄榄绿、背光面灰绿，空气透视）、y04.jpg（荷）。目标是"真实树形"，不是游戏团块。

## 艺术总监的修改单（原文）
目标：上一轮解决了米级叶卡和荷叶，这一轮解决"中远景和俯视下树是深色团块"和"近镜头柳竹成色块"。

1. 树冠受光（flora.js cards() 约 543 行、远 LOD 簇卡、foliageLit 约 109 行）
- 现状：overview、xiaoxiang、yihong 里树冠是近黑的星形团块，没有亮面。
- 改法：叶卡法线向"冠心到叶卡"的径向混合 60–70%，让整个冠像一个球体那样有受光面和背光面；按叶卡在冠内的深度做顶点 AO（冠心 0.45，外层 1.0）；外层叶片加透射（背光时偏黄绿、亮度 +30%）。
- 叶色：受光面屏上目标 #4f6140–#5e7048，背光面 #2c3824–#38452d，逐株色相抖动 ±6%。植被整体中位亮度不高于 #5a6a45，但不能再是现在的近黑。
- 远 LOD：簇卡的轮廓要是不规则的团簇边缘，不是放射状尖刺；俯视时冠形接近圆润的云朵状。

2. 树干（flora.js barkMat 约 1425 行、BARK_MEAN 约 1429 行）
- w_road_tree 的树干近黑。tint 和 scanDesat 调到屏上受光面约 #5b5247、背光面约 #332e28，保留树皮纹理的明暗。远树干的平均色同步修改。

3. 花（flora.js blossomTexture 约 341 行、blossomClusters 约 627 行；plum.js）
- yihong_in 的海棠是方块像素。花簇贴图分辨率至少翻倍，花瓣用五瓣形而不是方点，边缘用 alphaToCoverage；每簇里混入 20–30% 的嫩叶和花苞色（深粉），避免一片均匀的浅粉。雪景红梅（snow_longcui）同样处理，花量减到枝上点缀，露出枝干。

4. 近景柳条与竹叶（flora.js strandGeometry 约 897 行、strandMaterial 约 830 行，竹叶卡 bambooLeafMaterial 约 1709 行）
- 柳条卡和竹叶卡按相机距离淡出：1.2 m 内完全透明，1.2–2.5 m 渐显（用抖动或 alphaToCoverage，不要硬切）。zhedai 里不能再有横跨画面的黄绿宽带，rain_xiaoxiang 前景不能有占屏超过 15% 的单片竹叶。
- 柳条贴图里单根柳丝的视觉宽度不超过 1.5 cm，叶片沿丝两侧排列。

5. 高树天际线（flora.js 约 1262 行起的 skyline 散布、CROWN）
- 上一轮加了 36 株高槐榆，但 zhengdian_front、overview 里仍看不出高出屋脊的乔木层。把这批树的高度提到 14–18 m、冠幅 8–11 m，集中种在正殿后、大主山、各院墙外侧和北墙内，避开 layout 的建筑和水面；数量可加到 50–60 株，用远 LOD 控制成本。

6. 荷叶（P2）
- 叶径在 0.35–0.9 m 之间变化，10–15% 的叶片偏黄或有枯边，立叶高度 0.3–1.1 m 不等，花和莲蓬稀疏点缀。保留现在的成片和留白。

## 监工看 before 截图后补充的具体细节（loop/runs/20261218-033328/*.png，你可以 Read 这些 png）
A. **overview.png**：园内树在俯视下是"深墨绿星形剪影"，边缘一圈放射尖刺（远 LOD 簇卡平面互相交叉的边），冠顶没有比侧面更亮。园墙外 outerCanopy 那一圈反而是亮的圆团——园内树要做到至少那样有亮顶、再加上暗侧和自阴影，且边缘是碎叶团簇而非平滑。注意 cards() 现在的法线里有 `+ r*0.35` 的上抬，但远 LOD 的整体颜色仍然太暗：问题很可能是 vertex AO（0.38 起步）× 叶色本身已深（#3d5030 一类）× broadMat 里 middle 距离段 `olive *= min(1, 0.145/olive.g)` 把中景绿通道硬压到 0.145 —— 这个 clamp 就是"中远景变近黑"的直接原因之一，请改成按目标色区间做软压（受光面落在 #4f6140–#5e7048 对应的线性值），不要一刀切。
B. **yihong.png**（俯视院落）：画面下方中间那株大树冠是黑绿块、上方顶部有一大片纯平涂的深绿"幕布"（outerCanopy/近相机树的平涂远 LOD 被拉到近处？）边缘呈块状台阶。俯视冠顶必须是全画面最亮的植被部分。
C. **xiaoxiang.png**：竹林整体还行，但背后乔木（画面上方）是黑绿团，冠内没有层次。
D. **w_road_tree.png**：中央主干近黑（实测 ~#2a2a2c），树皮纹理只剩细线。远处粉花树冠里有"黑色放射直线"（blossomClusters 的枝 tubeAlong 从冠心放射出去，深色、太粗、太直），像刺猬——减少/变细/变弯，颜色跟随新树皮色。同图还有若干 **悬空的粉色方形卡片**（画面中部 x≈575,y≈310 和 x≈1105,y≈270 处各一块、右侧还有小块），像花瓣或花卡不带贴图/alpha——请查是哪个 mesh（可能是 petals 落花或 blossom 卡 alpha 丢失），修掉。
E. **yihong_in.png**：右侧海棠花簇是"白粉方块像素马赛克"，且全是同一浅粉；下垂枝上有深红方块。要五瓣花形、有花苞深粉、夹嫩叶。
F. **zhedai.png**：画面中是黄绿色的宽柳条带从上垂到下（宽度屏上 20–40 px），左侧还有深绿宽带；这些是相机 1 m 内的柳条卡。要求距离淡出 + 柳丝本身变细。
G. **dicui.png**：右下前景有斜向的大片"竹叶状"黄绿柳叶卡，叶形像大羽毛（单叶屏上 > 30px 长），同样问题。
H. **rain_xiaoxiang.png**：左半屏被几片巨大的灰蓝竹叶占满（单片约占屏 20%+），颜色是灰蓝平涂没有叶脉。距离淡出后，后面的竹子也偏灰蓝——雨天竹叶应是湿润的深绿（可以暗，但色相要绿，不要蓝灰）。
I. **zhengdian_front.png**：正殿屋脊后只看到低矮的平涂绿色团（像一排灌木）+ 左右两棵稍高的树，没有"高出屋脊的乔木层"。正殿屋脊屏上约 y=240，要在它后面看到 14–18 m 的槐榆冠在天空背景上形成不规则天际线（像 y08 背景里的乔木）。
J. **snow_longcui.png**：红梅是满树饱和粉红团，花量太大，像樱花；要枝干为主、花是点缀的深红/胭脂色小点，枝上有积雪。
K. **ouxiang.png**：荷叶全部同一尺寸同一颜色、几乎同高；按第 6 条做变化。

## 验收（监工会截图逐张核对）
overview、xiaoxiang、yihong 里每个树冠都能看出受光面和背光面，没有近黑的星形团块；w_road_tree 树干能看清树皮明暗、不近黑；yihong_in 花簇看不到方块像素；zhedai、dicui 没有贴脸的宽带柳条，rain_xiaoxiang 没有占屏超过 15% 的单片竹叶；zhengdian_front 正殿后方和 overview 里能看到高出屋脊的乔木层；植被屏上中位亮度不高于 #5a6a45 且不低于 #3a4630；fps ≥ 30，errors 0。

## 实现提示
- 距离淡出：在柳条/竹叶材质的 fragment 里用 `vViewPosition` 长度（或 -mvPosition.z）计算 fade = smoothstep(1.2, 2.5, dist)，然后用屏幕空间有序抖动（bayer 4x4，基于 gl_FragCoord）对 alpha 做 discard，或乘到 diffuseColor.a 让 alphaToCoverage 处理。注意阴影/深度 pass 也要同样淡出，否则会留下影子遮挡。
- 树冠法线：normal = normalize(mix(cardNormal, normalize(p - crownCenter), 0.65))，crownCenter 用 lobe 中心；AO = mix(0.45, 1.0, smoothstep(0, 1, 到冠心距离/冠半径))，再叠加一点上下渐变（底部更暗）。透射只加在 AO>0.8 的外层叶片。
- 逐株色相抖动可沿用现有 per-instance tint（instanceColor 或 jitterInstances），确保 ±6%。
- 高树：可以给 huai/yu 增加一个"tall"变体（更高的主干、更大的冠 lobe），而不是只是把 scale 放大（放大会把叶卡也放大成米级）。远 LOD 用少量大簇卡。
