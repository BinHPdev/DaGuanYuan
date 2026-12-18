# 修改单 ground-water-1（Codex 实施）

## 工作约束（必须遵守）
- 工作目录是一个独立副本（Three.js + vite 的《红楼梦》大观园 3D 游园），代码在 web/src/。
- 只允许修改这些文件：web/src/terrain.js, web/src/grass.js, web/src/water.js, web/src/rocks.js, web/src/details.js, web/src/dynamics.js, web/src/places/pondBridges.js, web/src/places/shore.js。
- 禁止修改 main.js、flora.js、arch.js、layout.json（web/src 和 research 下的都不许动），禁止改水域和道路的平面位置。
- 不能 git commit。不要启动 dev server，不要跑 loop/*.mjs 截图（截图由评审方来做）。可以 node --check 做语法检查。
- 不要新建临时文件留在仓库里（用完删）。
- 贴图只能程序生成，或用仓库已有的 web/public/tex/nature/forrest_ground_01、brown_mud_leaves_01、leafy_grass。research/ref_video 下的参考帧绝不能拷进 web/。
- 改完在最后回复里列出：改了哪些文件、每处做了什么、自评哪里可能还不够；并写明下面第 4 条「岸坡米色的实际来源」和第 6 条「白弧线的实际来源」查证结论。
- grass.js 保持 buildGrass 返回值和每帧 update 签名不变；如确实需要 main.js 新增调用，不要改 main.js，把需要的 import 行和调用行写在回复里。

## 目标质感
参考 research/ref_video/ymy/y08.jpg、y09.jpg（可以打开看，不许拷进 web/）：岸边是密实的暗绿草地带苔和杂草；驳岸石直接入水，石缝里有水草；开阔水面映着天，岸荫下暗而深，倒影被水波拉成水平丝。

保留：圆角叠石驳岸的石头形状成立，不要动坏。

## 评审方看现状截图（R9）发现的具体问题
- w_pond_bank：左下驳岸石垫在一大片米灰色平涂土坡上（不是草也不是湿泥）；水面整体青绿发亮，桥栏倒影是清晰锐利的镜像（像镜子），没有水波拉丝；木桥面是均匀米色一整片，数不出板。
- qinfangting_eye：桥右侧水面上有一簇白色平行弧线（像鱼吻水环或泡沫）；远处草地灰绿平涂、草只在近处几米；驳岸石底部同样露浅色土。
- w_willow：右下前景草只是稀疏小叶散在灰绿底上，底色露灰；10 m 外完全是平涂；木板桥面是一整块浅米色，没有板缝。
- w_road_tree：前景草斑块状，草间露出灰绿/灰蓝底色；路右侧坡面在树下是浅灰平涂，没有落叶和土。
- overview：草地俯瞰 #77825d 左右，太浅太匀；路两侧有明显浅米色镶边；树下看不出深色土区。
- rock_close：假山整面都是均匀米黄色浅斑迷彩，包括垂直受光面。

## 修改项（艺术总监原单 + 评审补充）
1. 草的覆盖（grass.js:19–20 GRIDS）。现在 near 15500 丛淡出 8–8.8 m、mid 2000 丛淡出 10–12 m，12 m 外没有草。plan_v3 4.6 的预算是淡出 ≤ 34 m、草叶总数 ≤ 230k。改成三层：near 0–10 m（约 9000 丛 × 8 叶）；mid 8–20 m（约 4000 丛，每丛改 5 片更宽更高的叶）；far 18–34 m（约 3000 张草簇卡，每张 0.5–0.8 m 宽、0.25–0.4 m 高，用程序草簇贴图，alphaTest）。层间用抖动淡入淡出交叠 2 m。草叶根部暗、叶尖亮，高度 6–18 cm 有变化，加 15% 的枯黄叶。
2. 地表三区（terrain.js:236、612–614、228–232）。
   - 草地：屏上中位 #4d5a36–#5e6b42（现俯瞰 #77825d 太浅太匀），10–30 m 尺度有 ±8% 明暗和偏黄偏青漂移。草叶覆盖不到的地方底色与草同档，不露灰。
   - 树下（uCanopy 遮罩）：现在是灰绿平涂。改成深褐裸土加落叶，#4e4636 一档，用 web/public/tex/nature/forrest_ground_01 和 brown_mud_leaves_01 做细节，贴图尺度 2–3 m 一个重复，20 m 外仍看得出斑驳。
   - 苔地：北墙根 3 m 内、水边 2 m 内，#3f4d33 一档。
   overview、plan_top 俯瞰上要能指出三种区，没有规则圆斑。
3. 路边（terrain.js:103–112 wornShoulder、685–686 beaten、790）。米色沙带从约 1.2 m 收到 0.2–0.5 m，宽度随噪声变化；beaten 从 vec3(0.1946,0.1590,0.1070) 压到约 vec3(0.105,0.088,0.062)；边缘被草不规则咬进去。俯瞰不能读出一条浅色镶边。wall_base 墙根的沙带同样处理，并长出贴墙的杂草丛。
4. 岸坡（terrain.js:776–790 shoreK、vergeC、cutSoil、beaten；details.js:243 buildBankRocks；terrain.js:304 buildRevetment）。w_pond_bank 左下、qinfangting_eye 右侧的驳岸石垫在一片米色土坡上。先查清这片颜色来自哪一项（在回复里写明），再改成：水线以上 0.2–0.3 m 是湿暗带（岸土和石头压暗 35%、粗糙度降到 0.35）；岸土是深褐湿泥 #4e463a；水线以下石头快速沉入水色。
5. 水草（places/shore.js:30–100 gardenPlants 可复用）。沿自然驳岸每 3–6 m 一丛菖蒲或芦苇类叶丛（细长叶卡，高 0.4–1.0 m，随机疏密），石缝里有；颜色比草地略暗。实例化，全园新增三角形 ≤ 15 万。栏板岸和码头不种。
6. 水面（water.js）。
   - 343 行 fr = mix(fres, min(fres,0.06), nearView*lvl)：上限 0.06 放到 0.22，让俯视和中等视角也映天；314 行 skyGain 相应调整。验收数：w_pond_bank 开阔水面屏上中位 #4f6358–#66786c，ouxiang、overview 水面中位 #45594f–#5a6e62，岸荫和荷叶下 #1c291e–#2e3d30。（现在水面整体偏青绿发亮，要更灰、更映天、岸荫更暗。）
   - 330–334 行倒影采样：ruv = uv + (ruv − uv) * vec2(0.15, 0.42) 太弱。按法线扰动倒影 UV，水平方向强于垂直方向约 3:1，随距离加大；人眼高度下桥栏倒影应是断续的水平丝，不是清晰镜像。
   - 白色弧线：qinfangting_eye 桥右侧一簇白色平行弧线。先分别检查 water.js:375–382 泡沫和 dynamics.js:489–495 鱼吻水环，确认来源（回复里写明）；泡沫只留在闸口和跌水 2 m 内，不透明度 ≤ 0.25、边缘柔化；水环不透明度 ≤ 0.08 或改成法线扰动。
   - 不许改 main.js 的倒影拍摄逻辑。
7. 假山苔（rocks.js:572、686–702）。lichen_rock 浅斑的权重乘上朝向和高度：法线 y > 0.6 的顶面和朝北面多，垂直受光面少（≤ 15% 覆盖）；悬挑下加竖向雨痕暗条；洞内保持现在的深度。rock_close 不许再是全表面均匀迷彩。
8. 木桥（details.js:37–67 oldWoodMat，places/pondBridges.js:31 plank、71 pondBridge、179 foldedBridge）。底色 (101,85,69) 压到 (86,72,58)，屏上受光 #7a6a56 一档；桥面按 0.18–0.24 m 宽分板，板间 5–8 mm 暗缝写进几何或 albedo，每块板亮度 ±7%；板端和桩脚水线上 0.3 m 有水渍压暗和青苔。
9. 鸡（dynamics.js:657 起）：稻香村的鸡是低模多面体，本轮只把法线改平滑（computeVertexNormals / 合并顶点）并加一张羽色渐变，不重做模型。

## 硬约束
- 三角形每个验收视点 ≤ 基线 1.15 倍（基线约：w_pond_bank 3.83M、w_road_tree 2.80M、zhedai 4.59M、overview 5.52M、qinfangting_eye 4.18M、w_willow 6.02M）；草叶总数 ≤ 230k。
- 控制台 0 错误、不能出现 [terrain] 警告；fps 不能明显下降（草层用 InstancedMesh、far 层用卡片，注意 draw call 数）。
- node loop/guide.mjs 的导览走面不能断（不要改地形高度和路面平面位置）。
