# 修改单 sky-light-grade-1（天空、光照、曝光、后期、镜头）

## 工作规则（必须遵守）
- 工作目录 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r1-sky-light-grade 是一个**独立副本**（Three.js + vite 的《红楼梦》大观园 3D 游园，代码在 web/src/*.js）。
- **只允许修改这 6 个文件**：web/src/main.js、web/src/sky.js、web/src/atmosphere.js、web/src/backdrop.js、loop/config.json、loop/run.mjs。其它任何文件（尤其 layout.json、arch.js、flora.js、water.js、terrain.js、pbr.js）一律不准碰。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由监工来做）。可以 `node --check` 做语法检查（ES module 文件可用 `node --input-type=module --check < file` 或 `node --check file`）。
- 不加色差、不加夸张暗角；不往 web/ 里拷任何参考图。
- 改完在最后回复里列出：改了哪些文件、每处做了什么（带行号）、自评哪里可能还不够。

## 背景：目标质感
参考帧是一段 4K「复原圆明园」影片：research/ref_video/ymy/y05.jpg、y08.jpg、y09.jpg、y10.jpg、y11.jpg（可以用图片查看看）。
它们的天光是**薄云遮日的柔光**：天空是均匀的灰蓝/珠灰（#a3adb8 上下），看不到轮廓清楚的积云；阴影存在、偏蓝灰、带细节；亮部到位但不爆；远处树带和山影随距离变浅变灰（空气透视）；水面暗而深、能映出岸景；整体低饱和、克制。
当前现状（监工已截图，loop/runs/20261218-010608/ 下有 png，可以看）：
- zhengmen_eye / zhengdian_front：天空是卡通饱和蓝 + 白色硬边积云（像游戏天空盒）；画面整体发乳、平光，p5≈66、p50≈156、p95≈198，饱和度 0.125（偏灰又偏亮，像蒙了一层奶）。铺地上几乎看不到檐影，大门檐下墙身与下部一样亮，狮子投影极淡；阴影是中性灰。
- qinfangting_eye：天空同样是一团团积云；水面是亮青绿色（发光感），远处树和建筑没有任何空气透视。
- overview：围墙外是卡其色平面上一排排小灰房子，地平线一条白雾带，完全没有林带/山影。
- dusk：整个画面被一层奶黄色雾罩住，树冠发黄绿，水面发白；看不到太阳一侧暖橙到天顶淡蓝的过渡。
- night：帧率仅 15 fps（基线 run 20261218-004456）；元宵 29、翠嶂 29。
- rain_xiaoxiang（重拍 loop/runs/20261218-011524）：p5/p50/p95 = 1/12/34，竹林几乎死黑，层次分不开，饱和度 0.54（暗部发色）；rain_qinfang 为 11/53/123。（另：第一次在高负载下拍的雨景出现过整屏白雾，重拍正常，说明切换时辰后有短暂过曝/未稳定的过渡，若你看到明显原因可顺手修，但不是重点。）
- night 重拍 30 fps，yuanxiao 37 fps（机器负载低时）；基线 004456 里 night 15.3、cuizhang 29。

## 已备好的 CC0 素材
监工已下载 Poly Haven CC0 HDRI **kloofendal_misty_morning_puresky**（薄雾晨空，均匀珠灰天幕，太阳处只有一团柔亮）到：
- web/public/hdri/kloofendal_misty_morning_puresky_1k.hdr
- web/public/hdri/kloofendal_misty_morning_puresky_sky.jpg（tonemapped 上半幅 4096×1024，与其它 *_sky.jpg 同规格）
已在 assets/CC0_SOURCES.md 登记。请把 sky.js 的 HDRI.day 换成它，并按第 1 条把 uVeil 降到 0.3。注意它的太阳并不锐利：prepareHDR 的找最亮点/旋转逻辑仍可用；昼的 sky 标定值（TIMES[0].sky）可能需要重标，以满足第 5 条曝光数值。

## 修改单（艺术总监原文）
目标：把白天从「发乳的平光加卡通积云」改成圆明园参考帧那种薄云遮日的柔光：暗部存在且带蓝灰细节，亮部到位，远景有空气透视；同时修夜间帧率和雨夜死黑。参考帧 research/ref_video/ymy/y05.jpg、y08.jpg、y09.jpg、y10.jpg、y11.jpg；现状 loop/runs/20261218-004456/zhengmen_eye.png、zhengdian_front.png、fp/w_zhengdian.jpg。

逐条要改：
1. 白天天空（sky.js）。可见天空不再出现轮廓清楚的积云。做法：片元里对 tSky 加一次高 mip 采样 texture2D(tSky, uv, 4.5)，按新 uniform uVeil（白天 0.7，其余时辰 0）与原采样混合；白天 uSat 0.62→0.35；main.js:204 的 skyGain 1.65→1.15。若监工已下载新 HDRI（见 cc0_assets），把 HDRI.day 换成它并把 uVeil 降到 0.3。验收：画面顶部天空中位色在 #a3adb8 的 ΔE 10 以内，天空区域平均饱和度 <= 0.22。
2. 白天光比（main.js TIMES[0]）。int 9→6.5，env 1.8→1.15，fill 强度 0.7→0.25（颜色保留 #93a6c6），exp 1.24→1.0，elev 42→38；sun.shadow.radius 2.5→4。目标：石板铺地受光与阴影亮度比 3.5-4.5:1；檐下 1 m 内的墙身明显比下部暗一档；阴影色相偏蓝灰而不是中性灰。
3. 调色（main.js:239-240 与 gradePass）。白天 uContrast 0.105→0.22，uToe 0.012→0.045，grade.sat 1.045→1.0，grain 0.015→0.02，vig 保持 0.085。不加色差。
4. 空气透视。白天 fogS 120→45，fogD 0.0011→0.0016，雾色取地平线天色；40 m 内不起雾，150 m 外屋顶对比度下降约三分之一。atmosphere.js 的 base 0.12 可调到 0.18，但近景黑位不能被抬高。
5. 白天数值验收（zhengmen_eye、zhengdian_front 与新增步行机位，用 __dgy.stats()）：p5 28-50，p50 105-135，p95 195-230，平均饱和度 0.17-0.24。这组数取代 LOOK.md 的 p5>=40；把新口径写进 loop/config.json 的 _coords 旁新增的 _exposure 注释字段（LOOK.md 不归本单）。
6. 雨、夜、暮。雨：p50 45-70，p5 >= 8，天空亮于地面，grade.satLo 提到 0.9，竹林和屋面要能分出层次；暖灯照亮半径加大到能在湿地上拉出条状倒影。暮（TIMES[1]）：太阳一侧暖橙到天顶淡蓝的过渡可见，树冠不发黄绿（sun 颜色 #ffa86e 降饱和或降 int 到 5），水面映天色不发白。
7. 夜间性能。定位月夜 15 fps 的原因并修到全量 run.mjs 的 min >= 30：先用 renderer.info 和逐项关闭法对比灯笼点光池、bloomPass、renderReflection()；可用手段是点光数量上限、泛光半分辨率、夜间倒影刷新间隔加大。翠嶂 29 fps 也要回到 >= 30。
8. 镜头。步行 fov 62→46，轨道 50→38（main.js:698、:756）；导览停靠时启用很轻的景深，沿用已有 BokehPass，maxblur <= 0.004，对焦在停靠目标上。
9. 墙外（backdrop.js）。围墙外 20-60 m 加一圈连续的深色林带（合批卡片或低模冠，屏上 #3a4632 上下），把成排小房遮到只露屋脊；小房屋面压到 #5a5e60、墙压到 #8a8a86；远处加两层蓝灰山影（比天空暗 8% 和 15%）。棒棒糖形的树卡换成不规则冠形。
10. 水色基准（配合 water-shore-ground 包）。TIMES[0].water 改 ['#182a22','#2f4a3a']，TIMES[1].water 改 ['#1a2426','#34423f']，其余时辰不动。
11. 机位。loop/run.mjs 支持 viewpoint 上的 "walk": true：调用 __dgy.setMode('walk') 后 __dgy.setWalkPose(x, floor+1.62, z, tx, floor+ty, tz)，floor 取 __dgy.walkMap.floor(...__dgy.collide(x,z,.33))。loop/config.json 新增 10 个步行机位（pos 的 y 与 target 的 y 为离地高度）：w_gate_in [0,1.62,141]→[0,3,100]；w_xiaoxiang_gate [-58,1.62,74]→[-58,2.5,56]；w_xiaoxiang_court [-52,1.62,62]→[-64,2.2,56]；w_hengwu_gate [-112,1.62,-86]→[-112,3,-104]；w_zhengdian [10,1.62,-96]→[10,5,-116]；w_pond_bank [14,1.62,0]→[-26,2,-36]；w_willow [8,1.62,44]→[4,2,20]；w_road_tree [40,1.62,112]→[70,2,100]；w_yihong_court [98,1.62,92]→[98,3,74]（落点若进室内，沿 +z 外移到院心）；w_daoxiang [-122,1.62,44]→[-122,2,18]（落点若进墙体，同样外移）。

禁止事项：不改 layout.json；不动 arch.js、flora.js、water.js、terrain.js；不加夸张暗角和色差；参考帧不拷进 web/；不 git commit。

## 监工补充的具体要求（看现状截图后）
A. 天空（第 1 条）的实现细节：
   - 高 mip 采样要真的出 mip：tSky 已 generateMipmaps；texture2D 第三参是 bias，在 WebGL2/GLSL3 下请用 textureLod 或确保 bias 生效（ShaderMaterial 默认 GLSL1 → texture2D(t, uv, bias) 可用）。u 方向在 0/1 接缝处高 mip 会出一条竖缝，请用 dFdx 修正或在接缝处用两次采样/fract 处理，不能出现竖线。
   - uVeil 是新 uniform，经 setLook 传入（白天 0.3 用新 HDRI，其它时辰 0）。暮/雨/雪/夜的天空外观不能被这次改动改变（除第 6 条要求的暮色过渡）。
   - 太阳盘：薄云天不该看到锐利日盘。白天把 uDisk 的锐利日盘关掉（或降到只剩很柔的光晕 pow(sd,12) 那一项），太阳一侧天空只是略亮。
   - 地平线 uHaze：白天地平线允许一条淡淡的亮雾，但不能是一条纯白带（overview 现状的问题）；它应接近雾色 = 地平线天色。
B. 光比（第 2 条）：阴影色偏蓝灰的办法是让 fill（hemi #93a6c6）与 env 的冷色主导阴影，太阳色保持 #fff0dc 微暖。若改完铺地受光/阴影比仍 < 3.5，优先降 env/fill 而不是加大 sun.int（以免亮部爆）。
C. 第 5 条数值是硬指标，监工会用 __dgy.stats() 实测 zhengmen_eye、zhengdian_front、qinfangting_eye 和新加的 w_* 步行机位。请在 TIMES[0] 里给出你推算的 sky/exp 值，并在回复中说明推算依据。
D. 第 7 条性能：请在回复中写清你定位到的月夜掉帧原因（哪一项、证据是什么——你不能跑浏览器，就从代码推断并说明推断依据，例如 renderReflection 在 night 时的 interval、点光池数量、bloom 分辨率、元宵 camH<60 的倒影条件等），以及你采取的措施。注意不要靠「夜里关掉倒影」这种降低画面的办法糊弄：水面倒影的灯笼是夜景主角，只能降刷新频率/分辨率。
E. 第 9 条：现有 buildCity 有 "a belt of willows, poplars and elms right outside the wall" 的树卡，就是那排棒棒糖。林带要连续（从 overview 鸟瞰看是一圈深色带，不露卡其色地面），树冠轮廓不规则（atlas 里画成多团块叠加、带缺口的冠形，而不是圆球+杆）。卡其色地面本身（backdrop 的地面/ringStrip）请压到偏暗的灰绿 #5d6150 上下，远处随雾变浅。
F. 第 11 条：run.mjs 里 walk 机位要在 setTimeByName/applyTime 之后设置；setWalkPose 设完后等 settleMs 再测 fps 和截图；如果 walkMap.floor 返回 null（落点不在可走面），按说明沿 +z 外移 1 m 一步、最多 20 步找到可走点，并把最终落点打印到 stdout。w_* 机位的 spot 字段可以填 "walk"，label 写中文名。
G. 第 8 条：fov 改了以后，loop/config.json 现有 orbit 机位的取景会变窄——这是预期的，不要为了补偿去改现有机位坐标。

## 交付
改完请在回复里逐条（1–11、A–G）说明做了什么、在哪个文件哪几行，以及你认为可能还不够、需要监工截图重点看的地方。
