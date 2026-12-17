# 工作包 roof-timber 第 1 张修改单：屋面瓦作、檐口、彩画、漆色与石作做旧

## 工作约束（先读）
- 工作目录 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r1-roof-timber 是一个独立副本（Three.js + vite 的《红楼梦》大观园，源码 web/src/*.js）。
- **只允许改这三个文件**：web/src/arch.js、web/src/textures.js、web/src/pbr.js。其他文件一律不动（尤其 main.js、places/*、layout.json、loop/*）。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由监工来做）。可以 `node --check` 做语法检查（注意 ESM：可用 `node --input-type=module --check < file` 或直接 `node --check web/src/arch.js`）。
- 不改 MAT 的导出名，不改 hall()/roof()/pavilion()/lou()/corridor()/gateHouse()/wall() 等导出函数签名（places/* 在用）。可以加可选参数、加新的内部函数。
- 贴图只能程序生成，或用 web/public/tex 下已有的 CC0（arch/grey_roof_tiles_02、arch/wood_peeling_paint_weathered、concrete_floor_worn_001、large_grey_tiles 等）。不要用琉璃色。
- 性能护栏：每机位 fps ≥ 30、控制台 0 错误；全场三角形中位数不超过基线 6.6M 的 1.15 倍（≈7.6M）；新几何必须按屋顶合批（一栋屋面 1–2 个 draw call），檐椽用 InstancedMesh 或合批。LOD 在 arch.js 内用 onBeforeRender / THREE.LOD 自行完成，不需要 main.js 配合。
- 改完在最后回复里列出：改了哪些文件、每处做了什么（函数名+行号）、估算新增三角形/draw call、自评哪里可能还不够。

## 审美目标
参考帧（4K「复原圆明园」影片，路径 research/ref_video/ymy/）：y05.jpg（宫门灰瓦、朱柱、檐下彩画）、y08.jpg（绿柱卷棚、屋面积尘）、y03.jpg、y10.jpg（汉白玉风化）。请用图片查看能力自己看一下这些 jpg。
一句话：屋面和木构从「贴图」变成「东西」。近看有瓦的厚度和垄沟，檐下有真的椽子，彩画有退晕和金线，漆色沉着不发粉。整体低饱和克制。

## 监工看现状截图（before，loop/runs/20261218-010607/）发现的具体问题
- roof_close.png（俯看一栋带廊的殿）：屋面是浅米灰（屏上约 #a8a89e，比目标 #6a6e70 亮太多），垄是贴图压出来的，像塑料波纹板；屋面上有大块黄绿色斑，像脏水渍而不是苔；檐口那排 0.85 m 长的筒瓦（EAVE_TILE_GEO）和屋面贴图的条纹宽度不一（0.275 vs 贴图垄距），檐口处有明显「断层」——一排粗圆管忽然接到细条纹面上。檐下是一条黑底色带，上面画着绿方块+蓝白圆圈+一条红线（eaveTexture2），完全是贴纸感。廊柱是青绿发亮（像 #4fa59a 的青色），还有竖向沟槽纹，像塑料。
- bamboo_close.png（竹林边回廊近景）：这是最难看的一张。檐下 fascia 是一条 0.4 m 高的黑带，画着灰色大圆圈和倒三角，下面一排绿方块+蓝圆圈；两段廊子转角处屋面有锯齿状接缝、色带也断开。柱子青绿发亮。坐凳栏是粉红砖。
- rain_court.png（雨天怡红院）：额枋彩画包袱里画的是**白色半圆里一个三角形山**，还有一排圆圈，像几何图标贴纸；朱柱在灯笼光下是**粉橙色/鲑鱼色**（#c86a58 一带），不沉着；屋面雨天沿垄有整条亮高光带。
- zhengdian_front.png（省亲别墅正殿）：柱间的槛窗/裙板是**肉色/浅粉**大面，非常假；朱柱偏粉红（#c84a50 一带）。
- yihong_in.png：檐下同样是圆圈色带；柱子粉红。
- paifang.png（汉白玉牌坊+栏板）：石头是纯白奶油色、塑料感，没有接缝、没有雨痕、没有根部潮暗，跟 y03/y10 的风化汉白玉差得很远。
- daoxiang.png（稻香村茅屋鸟瞰）：茅草屋顶是平的黄色板块，像纸板；檐口没有参差草秸；土墙是平涂米黄色。
- zhengmen_eye.png（正门）：木本色门楼，屋面尚可，但同样塑料感垄纹，檐下是一排小锯齿装饰带。

## 逐条要改（艺术总监原单，必须全部做到）
1. **真瓦屋面（arch.js roof()）**。相机 70 m 内：每垄一条沿 geo.userData.yAt 曲线的半圆筒瓦条，半径 0.065，垄距 0.24，沿坡每段 ≤ 0.5 m，截面 4 段；垄间是下凹 0.03 的板瓦槽条。每 0.3 m 一道 6 mm 瓦节用法线贴图表现。70 m 外退回现有 tileF 蒙皮，并把 textures.js tileField 的垄距同步成 0.24，与 EAVE_TILE_GEO 的 step（0.275→0.24）一致，消除檐口与屋面条纹宽度不一的断层。按屋顶合批，一栋一到两个 draw call。全场三角形中位数不超过基线 6.6M 的 1.15 倍。
   - 监工补充：歇山/庑殿两山面的斜坡也要铺（筒瓦沿坡向，到戗脊处裁掉即可，可以用 yAt 采样后在戗脊线截断）；攒尖按扇区铺；卷棚顶过脊处筒瓦连续翻过。檐口勾头/滴水要落在同一垄的末端，同一条直线，不能错位。远近切换处（70 m）不能跳色：近处真瓦和远处蒙皮的平均色、平均明度要一致（建议真瓦条和板瓦槽沿用同一个 tileWeather 材质或同一套颜色逻辑）。真瓦条要稍微抬在蒙皮之上避免 z-fighting（或近处隐藏蒙皮）。
2. **瓦色和做旧（MAT.tile、tileWeather）**。受光面屏上中位 #6a6e70（ΔE 8），垄沟 #3a3d40；逐瓦明度差 ±8%；约两成的垄有黄灰地衣斑；北坡和檐口上方 1 m 的垄沟有苔绿 #4d5a3c；粗糙度 0.9，雨天不出整条高光带（现状 fp/e_rain_xiaoxiang.jpg、rain_court.png）。
   - 监工补充：现在屋面上那种几米大的黄绿色水渍斑要去掉或压到很弱（参考 y05 屋面是均匀的深灰带细碎积尘）。屏上中位 #6a6e70 是在晴天正午受光面——现状亮得多，反照率需要明显压低。
3. **檐口**。去掉 fasciaGeometry 上画圆圈方块的色带（eaveTexture2），换成真的檐椽（圆，径 0.10，间距 0.24）和飞椽（方 0.07，出挑 0.35），椽头刷绿、连檐刷红；InstancedMesh，50 m 外隐藏，退回一条深色窄带。
   - 监工补充：MAT.eave / MAT.eaveGreen 的导出名保留，但不能再出现圆圈、三角、方块图案；远处窄带高度 ≤ 0.15 m，深灰褐。椽子要从望板底面伸出（能在 roof_close 俯视和 bamboo_close 平视里数出一根根），椽头绿色要是沉着的 #2f5a50 系、端面可带一点青白「椽头彩」但不要靶心圆。corridor()/gateHouse()/pavilion() 里如果也用到 fascia，同样替换。
4. **彩画重画（textures.js beamPaint、richBeamTexture、dougongTexture）**。画布 2048x256：两端箍头（回纹或连珠）、卡子、中间半圆白地包袱（内容是程序晕染的远山或折枝，不是三角形）、找头青绿各三阶退晕、沥粉贴金线（orm 里金线 metalness 0.8、roughness 0.35）。整体反照率压暗两成、饱和度降四分之一，上表面和凹处积尘，细裂纹进法线。
   - 监工补充：远山用多层 fbm 山脊线 + 自上而下的淡墨晕染（3–4 层由浓到淡），折枝用若干贝塞尔枝条+小点花，都不能有直线三角形。包袱边是多道退晕的「烟云」线（青→浅青→白）。和玺 hexi 也按同等精度重画（金线沥粉、青绿退晕），也去掉现在那种粗正弦曲线「龙」。如需金线 metalness/roughness，可以生成一张同尺寸 orm/metalnessMap/roughnessMap 并在 painted() 里挂上。
5. **漆色（arch.js:330、lacquerWeather）**。朱红反照率改 #7c2f2b，屏上中间调 #7a3230、受光 #a04a44，褪色端点改为 #8a4a40，不许出现粉色；绿柱改 #2f5a50（色相约 165°，不偏青）；woodPBR 在 lacquer 分支的木纹对比降到现在的 15%，纹宽 3–6 mm；起皮只出现在柱根 30 cm 和向阳面。槛窗裙板和抱框与柱同色系，不再是肉色。
   - 监工补充：现在柱身有明显竖向沟槽纹（看 roof_close 的绿柱），像罗马柱——要去掉，换成几乎看不出的细木纹+地仗细裂。lacquerWeather 里 `paint *= 0.78 + 0.4*...` 这种大幅度明暗抖动会让局部发亮发粉，幅度收到 ±8%。肉色来源请查清楚（可能是 latticePattern 的 paper 色 #efe6cf 或 kanqiang/裙板颜色或 doorTexture），裙板改成与柱同色系的暗朱红/暗绿，窗纸保持米白但压暗到 ≈#cfc6b0。
6. **立面进深（hall()、latticeFor()、doorLeaves()）**。70 m 内隔扇的抱框和边梃做成凸出 6 cm 的真盒子，棂心贴图后 5 cm 放一层深色衬底，形成视差；门钉做半球（每扇九路或按现有数量），铺首做浅浮雕。
7. **石作做旧（MAT.marble、stonePlatform()、coping()）**。汉白玉栏板、牌坊、台基：望柱头下的黑色雨痕、整体微黄（受光 #d9d6cf）、每 1.2–1.8 m 一道 3–5 mm 的深色接缝、根部 20 cm 潮暗带。
   - 监工补充：牌坊（paifang.png 里那座省亲别墅石牌坊）可能不是用 MAT.marble 而是 places/* 里的某个材质——请 grep 牌坊用的材质，如果是 arch.js 导出的 MAT.xxx，就在 arch.js 里改那个材质的 shader（加世界空间接缝+雨痕+根部潮暗），不要改 places/*。雨痕是自上而下、从水平突出构件下沿开始的竖向暗条，宽 3–10 cm，长 0.3–1.5 m，不规则。
8. **茅草和土墙（roof() thatch 分支、thatchTexture）**。檐口加参差的草秸穗卡片，檐厚 0.25 m 且不齐；屋面有成层的草束走向和压草的竹竿；土墙加稻茎纹和下部 40 cm 的泥溅。
   - 监工补充：茅草颜色不要现在的亮黄，要灰褐旧草 #8a7a5c 一带，层间有阴影；稻香村鸟瞰（daoxiang.png）要能看出屋面一道道草层和檐口毛边。

## 验收（监工会做）
node loop/run.mjs --only roof_close,zhengmen_eye,yihong_in,zhengdian_front,xiaoxiang_in,bamboo_close,daoxiang,rain_court,paifang --diff before
标准：roof_close 里屋面从檐口到屋脊都是有截面的筒瓦和板瓦槽，檐口与屋面垄距一致，看不到 0.85 m 处断层；瓦面屏上中位色距 #6a6e70 的 ΔE ≤ 8；檐下能数出一根根椽子，没有圆圈方块色带；彩画包袱里没有三角形，青绿有三阶退晕；zhengdian_front 柱子屏上中间调距 #7a3230 ΔE ≤ 10 且不发粉；绿柱不偏青；门钉有体积；牌坊和栏板可见接缝和雨痕；fps ≥ 30，errors 0，三角形不超过基线 1.15 倍。
