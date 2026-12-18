# 修改单 tone-sky-reflect-1（天空云层与地平线、墙外林带和民居、暗部与高光、水色映天、倒影、风灯、人物开关、跑图记录负载）

## 工作规则（必须遵守）
- 工作目录是一个独立副本：/private/tmp/claude-501/s/495321936818/scratchpad/dgy/r3-tone-sky-reflect 。只在这里改。
- 只允许修改这 6 个文件：web/src/main.js、web/src/sky.js、web/src/atmosphere.js、web/src/backdrop.js、loop/run.mjs、loop/config.json。其余文件（flora/terrain/water/arch/pbr/textures、layout.json、assets/…）一律不许动。
- 天空贴图已由监工放好：web/public/hdri/kloppenheim_03_puresky_sky.jpg（Poly Haven CC0，4096×1024 上半球，已登记 assets/CC0_SOURCES.md）。不要再新增任何贴图。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由监工来做）。可以 `node --check` 做语法检查；GLSL 字符串请仔细核对类型/括号。不要装包，沙箱无网络。
- 禁止改 loop/config.json 的 fpsBudget；禁止用 research/ref_video、refs_web 里的任何图做贴图（只能看）。
- 改完在最后回复里列出：改了哪些文件、每处做了什么（附关键数值）、自评哪里可能还不够。

## 审美目标
只看 research/ref_video/ymy/y05.jpg、y08.jpg、y09.jpg、y11.jpg（可以打开看，绝不能拷进 web/）。薄云天光，天空有云的亮面和暗底；地平线没有灰带；墙外是连片林带，不是圆球和灰板；檐下够深、白石够亮；水面映天。

## 修改单（艺术总监原文，数值以此为准）
1. 天空（web/src/sky.js:174–191）。白天可见天穹改采样 web/public/hdri/kloppenheim_03_puresky_sky.jpg（Poly Haven CC0，4096×1024 上半球）。照抄 162–173 行非白天分支的 tSky 采样写法。去饱和到 0.45–0.55；亮度压缩 mix(mean, l, 0.5)；d.y < 0.12 渐混 uFog；太阳亮斑对齐场景太阳方位（az 40）并 clamp。光照仍用 kloofendal_misty_morning HDR，不换。验收数：画面上 15% 天空区域 p95−p5 ≥ 28/255（现 22），中位在 #aab4c0–#b8c0ca，能指出云的亮面、暗底和淡蓝云隙。
2. 远山与林线（web/src/backdrop.js:553–554、104–105）。相机高度 < 12 m 时，两圈 ringStrip 的顶不超过地平线上 1.5°，超出部分 discard；白天颜色与同高度天空亮度差 ≤ 8/255；顶部轮廓用低频 fbm，不要规则波浪。暮分支同样处理。
3. 墙外林冠（backdrop.js:466–520 addCanopy）。IcosahedronGeometry 圆球换成每丛 3–5 个错位、压扁（y 0.45–0.65）、非等比、互相重叠 30–50% 的叶团，顶面用世界坐标噪声调亮度 ±15%，轮廓破碎；颜色暗四分位 #2c3823、中位 #475538。draw call 增加 ≤ 3，三角形 ≤ 现有三组的 1.5 倍。
4. 墙外民居（backdrop.js:119–150 houseGeometry、313–322 白天分支）。屋顶坡高提到总高的 0.5 以上（坡度约 27–30°），屋面 #55595c、墙 #8f8a82，两者亮度差 ≥ 30/255；白天分支里坡面明暗范围从 0.84–1.0 放到 0.6–1.0；60% 以上的房子被林冠遮到只露屋脊。overview 上缘不许再读成平顶灰板。
5. 调色（web/src/main.js:1221–1233）。删掉 0.05*smoothstep(0.21,0.32,y) 和 0.065*smoothstep(0.54,0.76,y)；shadowLift 上限 0.036→0.012，y < 0.10 不加；air 0.099→0.04。之后加 c = mix(c, c*c*(3.0-2.0*c), 0.18)。main.js:305 白天 uToe 0→0.03。main.js:176–177：exp 1.20→1.14，env 1.15→1.0，fill 强度 0.25→0.16、颜色 #8ea4cc→#a3adbd（背阴面不许发藏青）。这些是起点，以下面分位数为准。
6. 暮（main.js:1238）：加法提亮减到 vec3(0.03,0.032,0.036)，树冠成深色剪影，地平线暖橙保留。
7. 水色（main.js:205–221 与 177 行 water）。白天 skyGain 从 (0.43,0.51,0.39)/(0.23,0.26,0.21) 提到约 (0.66,0.72,0.66)/(0.40,0.44,0.40)；knee 0.024→0.06；water 改 ['#1c2a22','#34483c']。（另一个包会放开 water.js:343 的菲涅耳上限，你不要动 water.js。）验收数：w_pond_bank 开阔水面中位 #4f6358–#66786c，ouxiang/overview 水面中位 #45594f–#5a6e62，岸荫和荷叶下仍是 #1c291e–#2e3d30。
8. 倒影（main.js:1255–1256、1360–1390）。reflectionScale 0.4→0.6，multisample 0→2（或保持 0 但对倒影采样做 2×2 模糊）；去掉 1382 行的 500 ms 强制重拍，白天静止不重拍，只在 changed、移动、转向时重拍，走动隔帧，夜间静止每 16 帧。检查 1371 行 shadowMap.needsUpdate 是否长期为真（它进了 changed 判断），必要时改显式脏标记。
9. 风灯（main.js:566–574）。方盒换成：石柱加柱础和柱头线脚（八角，0.22 m 径）；灯室四面木框糊纸（框 0.03 m，纸面内缩），攒尖顶带宝珠和四条垂脊。材质用现有 MAT.marble 和 MAT.beamPlain，不新增贴图（纸面仍用现有 paper 材质，保留 emissive 夜间点亮与 lanternSpots）。最后仍走 batch(g)，不要增加 draw call。
10. 人物开关。main.js 加只读 URL 参数 people=0（不改默认游玩行为：不带参数时照旧显示人物），loop/run.mjs 默认给 URL 带上 people=0，传 --people 才显示。
11. loop/run.mjs：每视点采两次 fps（各 1500 ms，间隔 200 ms），取较高值写 fps，另写 fpsReads 与 load1；manifest 顶层加 loadavg、loadavgEnd（os.loadavg()）；开始时 loadavg[0] > 4 写 noisy: true 并在控制台告警。manifest 现有字段只加不减（--diff 依赖它们）。
12. loop/config.json 中 w_xiaoxiang_gate（pos [-58,1.62,74] → target [-58,2.5,56]）、w_hengwu_gate（pos [-112,1.62,-86] → target [-112,3,-104]）的 pos 沿视线（水平方向）后退 2.5 m，让门扇不贴脸；其余机位不动。

## 监工看 before 截图（loop/runs/20261218-072334，本副本）后补充的具体问题
各图 L 分位（p5/p50/p95）：zhengmen_eye 29/129/184（檐下 x8–40% y34–56% 中位 60，要 ≤45）；qinfangting_eye 58/124/189；paifang 57/161/188；zhengdian_front 42/146/190；w_pond_bank 48/116/183；overview 57/122/167；dusk 34/81/136；night 4/21/54；snow_longcui 22/124/182；rain_zhengmen 44/60/106。
目标白天五图：p5 24–45，p50 105–135，p95 190–225 —— 即暗部要压（p5 普遍太高，被加法提亮），高光要放（p95 现在都卡在 184–190，汉白玉台阶、石狮、栏板不够亮；不要靠整体提曝光，靠 S 曲线和去掉加法 lift 拉开）。paifang、zhengdian_front 的 p50 偏高（161/146）要降。
- zhengmen_eye：天空一片平涂灰（#a2a8b0），无任何云结构；檐下窗格、柱间都是中灰，不像深檐下的阴影；台阶/石狮是灰白而不是亮汉白玉。
- qinfangting_eye：树梢后面横着一条灰蓝远山带，顶是平滑波浪线，高过园内树梢——这就是第 2 条要消灭的“灰带”；桥头那盏风灯是一个灰色方盒+四棱锥（第 9 条）；亭里有两个人物（第 10 条，跑图默认不显示人物）；水面发亮青绿 #36473a 左右且几乎不映天。
- w_pond_bank：水面中位 #36473a，青绿发闷，倒影是桥栏的低分辨率阶梯锯齿（0.4× 无 MSAA），要 #4f6358–#66786c 且倒影边缘干净；天空无云；远处同样有灰带。
- overview：上缘墙外一排排平顶灰盒子（民居）+ 规则圆球树冠，再往上一条灰白雾带接平涂天空。要读成坡顶屋脊从连片深绿林冠中露出，林冠向远处渐隐到天光，不是灰板。
- plan_top：左右两侧墙外林冠是一颗颗清晰的圆球（几百个），要变成破碎、重叠的连片林冠。
- dusk：近处树冠被抬成灰白、发粉，没有剪影；远景两层平行灰带（ringStrip）。要树冠深色剪影、地平线暖橙。
- w_xiaoxiang_gate、w_hengwu_gate：门扇贴脸占满两侧，后退 2.5 m 后要能看到门框全貌和门内景。
- 雪、雨、夜不是本单重点：night p50 要留在 18–26，snow/rain p50 相对上面数值变化 ≤ 10。夜/雪/雨分支的调色请用 uDay 等条件隔离，避免被白天改动带偏。
- 性能：静止镜头 draw calls 上限 zhengmen_eye ≤ 600（现 598，几乎没有余量！林冠/民居/风灯的改动不得给这一机位加 call）、w_pond_bank ≤ 380（现 364）、qinfangting_eye ≤ 620、zhedai ≤ 540。fps ≥ 30，控制台 0 错误。
