# 修改单 tone-sky-reflect-1（恢复暗部、云层结构、地平线与墙外林带、倒影缓存、跑图记录负载）

## 工作规则（必须遵守）
- 工作目录是一个独立副本：/private/tmp/claude-501/s/495321936818/scratchpad/dgy/r3-tone-sky-reflect 。只在这里改。
- 只允许修改这些文件：web/src/main.js、web/src/atmosphere.js、web/src/sky.js、web/src/backdrop.js、loop/run.mjs。其余文件（flora/terrain/water/arch/pbr/textures、loop/config.json、layout.json、assets/…）一律不许动。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由监工来做）。可以 `node --check loop/run.mjs` 做语法检查；对 web/src/*.js 可以用 `node -e "import('…')"` 之外的方式自查（例如把 shader 字符串里的 GLSL 仔细核对括号/类型），不要装任何包。
- 机器磁盘几乎满了（只剩 ~100 MB），不要写任何大文件、不要复制贴图。
- 禁止改 loop/config.json 的 fpsBudget；禁止用 research/ref_video、refs_web 里的任何图做贴图。
- 改完在最后回复里列出：改了哪些文件、每处做了什么（附关键数值）、自评哪里可能还不够。

## 审美目标
参考是一段 4K「复原圆明园」影片帧（research/ref_video/ymy/y05.jpg、y08.jpg、y10.jpg，可以 Read 看，绝不能拷进 web/）：
柔和薄云天光，阴影是有细节的蓝灰而不是被抬起的奶灰；天空是低饱和灰蓝，有层状薄云的亮面和暗底、云隙透淡蓝；远处树林是深绿连片剪影，地平线上没有一条比树梢还高的灰色山带。
当前 R9 白天整体像「隔着一层牛奶」：暗部全部被加法提亮；天空平涂灰白几乎没有云；正殿后一条灰色远山带高出树梢；墙外林冠俯视是一排排圆球。

## 现状截图里看到的具体问题（基线 loop/runs/20261218-050602 的 L p5/p50/p95）
- zhengmen_eye 30/129/184：檐下、门洞、廊柱阴影都是中灰（≈90–110），没有真正的暗部；天空一片无结构灰白。
- qinfangting_eye 59/124/188：整张图没有深色；树后一条灰蓝远山带横贯画面、顶是波浪线、高过园内树梢；水面发亮青绿（水色不归本包，别动水）。
- zhengdian_front 43/145/190、paifang 58/161/188：中间调偏亮（p50 要降到 100–128），正殿屋脊后、树冠之上一条灰色山带（backdrop 的 1500 m kind:1 与 600 m kind:0 ringStrip）像一堵雾墙；天空无云。
- w_pond_bank 51/116/182：暗部被抬；天空无云。
- overview 61/121/166：p5 要降到 30–48。
- plan_top：左右两侧墙外林冠是一颗颗规则的圆球（IcosahedronGeometry 实例），能数出几百个圆。
- dusk 36/81/136：树冠被抬成灰白（uDusk 的 +vec3(0.079,0.084,0.093)），没有剪影感；远处两层灰带。
- night 5/21/53、snow_longcui 24/122/181、rain_zhengmen 45/60/105：这些要基本保持（雪雨 p50 变化 ≤10，night p50 18–26）。

## 要改的（艺术总监原单 + 监工补充）
1. **main.js gradePass 的 uDay 分支**（约 1221–1233 行）。现在全段加法提亮（shadowLift 0.016–0.036、+0.05、+0.065、air 0.099），白天 uContrast=0。改成：
   - y<0.10 不加任何提亮；去掉 `0.05*smoothstep(0.21,0.32,y)` 与 `0.065*smoothstep(0.54,0.76,y)` 两项；
   - air 上限 0.04，且只在 uAerial>0.5 时生效（如乘 smoothstep(0.5,0.8,uAerial)）；
   - 之后（仍在 uDay 分支内）加 S 曲线 `c = mix(c, c*c*(3.0-2.0*c), 0.20)` 和 toe `c -= uToe * c * (1.0 - smoothstep(0.0, 0.32, c))`，applyTime 里白天 uToe=0.04（现在 i===0 时是 0）。
   - 起点值，以验收分位数为准去调（目标白天人眼机位 p5 22–42、p50 100–128、p95 ≤ 225）。
2. **TIMES[0]**（main.js 约 176–177 行）：三处加量只留一处。建议 exp 1.20→1.12、env 1.15→1.0、fill[1] 0.25→0.14；太阳 int 9.8 不动。**不要再去压地面、植被、水的底色**。TIMES[0].water 不要动。
3. **暮**：删掉或至少减半 `if (uDusk) c += vec3(0.079, 0.084, 0.093) * (1.0 - smoothstep(0.23, 0.50, l));`，让树冠成为深色剪影；地平线暖橙（sky.js DUSK_HORIZON / duskLand）保持。
4. **sky.js 白天云**：现在 uDay 分支 `cloud = smoothstep(0.36, 0.64, n)`，gap/veil 只差 ~6%，等于没有云。
   - 监工已放好 CC0 贴图 **web/public/hdri/kloppenheim_03_puresky_sky.jpg**（Poly Haven CC0，已登记；4096×1024，上半球等距柱状，格式与现有 *_sky.jpg 完全一致：图底 = 地平线、图顶 = 天顶）。内容是高层卷层云 + 大片云隙蓝天，太阳亮斑在图上约 u≈0.60、v≈0.62。
   - 推荐：白天可见天穹改为采样这张 jpg（照抄现有非 uDay 分支的 tSky 采样代码：u/v 计算、textureGrad 防接缝）。光照（env/PMREM）仍用现有 kloofendal_misty_morning_puresky_1k.hdr，**不要换 HDR**、不要改 HDRI.day。
     - 做法：HDRI 里加 `daySky: 'kloppenheim_03_puresky'`；load() 对 day 额外只加载这张 jpg（不加载它的 hdr）作 tSky；uDay 分支用 tSky：
       a) 去饱和到约 0.40–0.55（参考帧天空几乎是灰蓝），云隙的蓝最深压到 sRGB 约 #9fb4c8 一档，不能出现饱和深蓝；
       b) 亮度 gain：让整体平均和现在白天天空接近（当前截图天空 sRGB ≈195–215），云亮面比云底/云隙亮 ΔL 18–30（0–255 尺度）——这张图原始对比太大，需要压缩（例如对亮度做 mix(mean, l, 0.4–0.6)）；不要卡通白边；
       c) 向地平线压扁并融进薄霾：d.y<0.12 内逐渐混入 uFog（地平线颜色保持现在的值），0° 处完全是雾色；
       d) 贴图太阳亮斑：不要让它在常用机位出现成一个白团——把 uOff 设为让亮斑落在场景太阳方向（与 HDR 一致，可复用 prepareHDR 的 shift 思路或简单手算），并对亮斑附近 clamp 亮度；
       e) uDrift 云漂移可保留（转动 u）。
   - 如果你判断程序云更好，也可以做高层薄云 + 低层碎积云两层：一朵云屏上宽 15–30°，ΔL 18–30，云隙淡蓝 #9fb4c8，向地平线压扁融进薄霾，无卡通轮廓。二选一，写明选了哪种。
5. **backdrop.js 远山层**（buildBackdrop 的 layers：r=1500 kind:1，r=600 kind:0；stripMaterial）：现在人眼高度下高出树梢、偏暗、顶是波浪。改成：
   - 人眼高度（camera.y < ~12 m）下，远山/远林顶不超过地平线上 **1.5°**：在 fragment 里把 h 限制到 `cameraPosition.y + dist * tan(1.5°)`（dist = 到该片元水平距离），超出部分 discard；
   - 白天颜色与天空地平线亮度差 ≤ 8/255：几乎融进 uFog，只是略暗略冷，不要现在 `mix(forest, uFog, haze) * 0.85` 那种灰暗带；
   - 顶部轮廓用低频 fbm + 很弱的高频，不要规则波浪；
   - zhengdian_front 里不得高过正殿屋脊后面的树梢；航拍（camera.y 高）现有压缩逻辑保留；暮（uCityDusk）分支保持现状。
6. **backdrop.js 466–520 墙外树冠**（addCanopy 用 IcosahedronGeometry，俯视成一排排圆球）。换成不规则连片林冠：
   - 每丛 3–5 个错位、压扁（y 比例 0.45–0.65）、大小不一（0.6–1.2）的叶团，叶团非等比（x/z 0.6–1.4）、随机旋转、相邻重叠 30–50%；或一张带噪声高度的林冠面片。用同一个 InstancedMesh 承载多个叶团（实例数增加没关系）；
   - 顶面要有明暗起伏（世界坐标噪声调亮度 ±15%），边缘破碎（现有 fringe discard 要在俯视也生效）；
   - plan_top 俯视里不能数出圆；
   - 颜色跟园内乔木同一档深绿（不发灰、不发白），不要白雾补丁；
   - draw call 增加 ≤ 3，三角形 ≤ 现在 outerCanopy+outerCanopyFar+outerCanopyLobes 的 1.5 倍（detail 可以降到 1）。
7. **main.js renderReflection**（约 1360–1390 行）：`now - reflLast.capturedAt < 500` 使白天静止镜头每 500 ms 强制重拍，stationaryInterval=Infinity 形同虚设。改成：
   - 白天静止镜头不重拍，只在 changed、移动、转向时重拍；夜间静止保持每 16 帧；
   - 走动（smallMotion）时隔帧重拍（interval=2），大位移/转向立即重拍；
   - 去掉 500 ms 上限；`changed` 仍立即触发。注意：`renderer.shadowMap.needsUpdate` 若白天静止时每帧/频繁为 true 会让缓存失效——请检查 main.js 里谁在置它（如 shadow 更新节流逻辑），若会持续为 true，changed 里不要用它，改用显式脏标记（applyTime/onSky/setSeason 时置位）。
   - 目标静止镜头 draw calls：zhengmen_eye ≤ 620（基线 860）、zhedai ≤ 550（825）、w_pond_bank ≤ 380（590）、qinfangting_eye ≤ 500（713）。如果仅靠倒影缓存降不到，检查 stats() 统计的 calls 是哪一帧的（它统计的可能正好是重拍那一帧）——让 stats 统计非重拍帧也可以，但不要作假：真实静止帧确实不重拍才行。
8. **loop/run.mjs**：
   - 每个视点采两次 fps（各 1500 ms，中间 waitForTimeout 200），取较高值写入现有 fps 字段；每个 shot 增加 `fpsReads: [a, b]` 和 `load1`（采样时 os.loadavg()[0]，保留 2 位小数）；
   - manifest 顶层增加 `loadavg`（开始时 os.loadavg()）和 `loadavgEnd`；开始时 loadavg[0] > 4 就写 `noisy: true` 并 console.warn 提示；
   - 现有参数和输出字段只加不减；控制台每行可追加两次读数和 load1。

## 验收（监工同机位截图对比）
- 白天 zhengmen_eye、qinfangting_eye、w_pond_bank、paifang、zhengdian_front：p5 22–42，p50 100–128，p95 ≤ 225；overview p5 30–48。
- 檐下和树荫里有明显比中灰深的区域。
- 天空能指出云的亮面和暗底、有淡蓝云隙，没有卡通轮廓；地平线没有高出树梢的灰带。
- plan_top 墙外数不出圆球。
- dusk 树冠是深色剪影、地平线暖橙保留；night p50 18–26；雪、雨 p50 相对基线变化 ≤ 10。
- 静止镜头 calls 见第 7 条；fps 不得成倍下跌；控制台 0 错误。
