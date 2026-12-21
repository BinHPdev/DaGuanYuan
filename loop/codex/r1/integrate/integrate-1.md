# 大观园 R10 第 1 轮整合修改单 integrate-1

你在主树 /Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan（分支 visual/r9）工作。四个包（sky-light-grade / roof-timber / flora / water-shore-ground）已经合入主树（未提交）。整合后跑出的问题如下，请修。

## 硬规则
- **不许 git commit / git add / git stash / git checkout 任何文件。**
- 只许改这些文件：web/src/backdrop.js、web/src/atmosphere.js、web/src/main.js、web/src/terrain.js、web/src/flora.js、web/src/arch.js、web/src/rocks.js。不要改 loop/、research/、layout.json、assets/、web/public/。
- 不新增贴图。不要回退任何一个包的画面改动（天空、瓦、柱色、树叶、柳丝、荷叶、水色、驳岸都已过各自验收），只修下面列的问题。
- dev server 在 http://localhost:5173（vite 热更新）。可以用 `node loop/run.mjs --only overview,plan_top,dusk,cuizhang,rain_pond,yihong_in --tag integ-codex` 自查；跑完看 loop/runs/<stamp>/*.png 和终端里的 calls/tris。机器被别的任务占着，fps 数字噪声极大（同一镜头 0–60 都见过），**不要用 fps 判断**，看 calls / triangles。
- 控制台必须 0 错误。

## 问题 1（最重要，破图）：俯瞰时墙外变成"灰雾海+漂浮的树冠碎片"
截图：loop/runs/20261218-023407/overview.png、plan_top.png、dusk.png。
- overview：园墙外的林带、田地全被抹成灰蓝雾，雾里漂着一片片撕碎的深绿树冠碎片，像岛浮在海上。
- plan_top（正俯视）：墙外左右两条田地被锯齿状地撕开，外侧是浅灰蓝空白+零星碎叶片。
- dusk：远处是一排半透明的灰色"帐篷/团块"，右上有漂浮碎片。
原因（上一包自己记录的）：backdrop.js 里 city/林带/田地按 **到相机的距离** `smoothstep(250.0, 600.0, distance(..., cameraPosition))` 淡入雾色（第 79、221、482 行附近），而 overview 相机本身就离园子约 300 m，所以墙外 ~100 m 的东西都被雾掉了；树冠只淡了颜色、形状没淡，就成了碎片。
要求：
- 淡出改成按 **到园墙矩形（x∈[-180,180], z∈[-150,150]）的水平距离** 计算，例如墙外 0–250 m 完全不淡，250–550 m 平滑淡到雾色；或者只在相机高度 < ~25 m（平视/走面）时才用基于相机距离的空气透视。二选一或组合，目标：overview/plan_top 墙外能看到连续的林带 + 田块 + 屋顶，远处才渐渐融进薄霾；dusk 保留现在的空气透视层次感。
- 任何被淡出的元素必须整体淡（颜色和不透明度一起，或干脆在远处 discard 整株），不能剩下"颜色被抹掉但剪影还在"的碎片，不能出现锯齿状的撕裂边。
- plan_top 的田地平面（plain）边缘不能有锯齿撕裂，不能露出浅灰蓝空白。

## 问题 2：cuizhang / rain_pond / yihong_in 的 draw calls 和三角形数在合并后上升
各包单独验收时这几处都和基线持平，合并后稳定地上升（两次独立运行数字一致，不是采样噪声）：
| 视点 | 基线 calls / tris | 合并后 calls / tris |
|---|---|---|
| cuizhang | 600 / 7.12M | 1043 / 8.61M |
| rain_pond | 361 / 5.57M | 631 / 5.05M |
| yihong_in | 229 / 4.05M | 391 / 3.40M |
（其它 45 个视点的 calls/tris 都下降了。）
请用 window.__dgy 和 renderer.info 找出这几个镜头里多出来的 ~400 个 draw call 是什么（例如：阴影每帧重绘 / 某个 LOD 同时显示两级 / RoofRange 的 onBeforeShadow 与 main.js 的按需阴影交互 / flora 的远近两级树冠同时可见 / 反射相机 0.5× 后多渲一遍）。修到不高于基线 calls，三角形不高于基线。在回复里写清楚原因。

## 问题 3：场景加载慢、截图偶发超时
合并后 run.mjs 两次在 page.screenshot 上 30 s 超时（一次在 fengyao，一次在 w_yihong_court），单视点探测时 loadMs = 183 s（基线 19 s）。机器负载很高，可能只是噪声，但请你：在 main.js 的构建流程里用 performance.now() 量一下各 build 步骤耗时（grass / flora / rocks / terrain / backdrop / arch 纹理生成等），在回复中列出各步骤毫秒数；如果某一步明显比其它包的预期大（>5 s），把它优化掉（缓存、减少 CanvasTexture 尺寸、延迟生成等）。不要把计时日志留在 console 里（或用 console.debug 并默认关闭）。

## 回复格式
写到 -o 指定的文件：每个问题一节，说改了哪个文件哪几处、为什么，自查跑的 run stamp 和 calls/tris 数字、看图结论。
