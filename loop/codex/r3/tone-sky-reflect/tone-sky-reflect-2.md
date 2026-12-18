# 修改单 tone-sky-reflect-2（第 2 轮：在第 1 轮改动基础上继续，不要回退）

## 工作规则（同第 1 轮，必须遵守）
- 工作目录：/private/tmp/claude-501/s/495321936818/scratchpad/dgy/r3-tone-sky-reflect （独立副本）。
- 只允许改：web/src/main.js、web/src/sky.js、web/src/atmosphere.js、web/src/backdrop.js、loop/run.mjs、loop/config.json。water.js、flora、arch、pbr 等一律不许动；不新增贴图。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图。可 `node --check`。
- 改完在回复里列出改了哪些文件、每处做了什么（附数值）、自评。

## 第 1 轮验收结果（监工实拍 loop/runs/20261218-073526 vs before 20261218-072334）
做得好的、保留：天空终于有云；地平线灰带基本消失；plan_top 墙外林冠不再是一颗颗圆球；两个门前机位后退正确能看到门内；风灯有了柱础柱头和攒尖顶；人物已隐藏；manifest 的 loadavg/fpsReads/noisy 都在；draw calls 全部在上限内（zhengmen_eye 550、w_pond_bank 347、qinfangting 455、zhedai 472）；夜/雪/雨 p50 未变；0 错误。

白天五图 L 分位（目标 p5 24–45 / p50 105–135 / p95 190–225）：
| 机位 | 现在 p5/p50/p95 | 问题 |
|---|---|---|
| zhengmen_eye | 16/124/183 | p5 略低（压过头），p95 不够 |
| qinfangting_eye | 43/117/182 | p95 不够 |
| w_pond_bank | 36/103/189 | p50 略低，p95 不够 |
| paifang | 41/151/181 | p50 太高，p95 不够 |
| zhengdian_front | 29/141/187 | p50 偏高，p95 不够 |
zhengmen_eye 檐下中位 42（≤45 达标，保持）。

## 本轮要改的（逐条：看到什么 → 改成什么 → 建议做法）

1. 高光不够亮、中间调偏亮（所有白天图 p95 卡在 181–189，paifang/zhengdian_front 的 p50 151/141）。
   → 五图 p95 都要 ≥ 192（目标 195–210），paifang、zhengdian_front 的 p50 ≤ 135，其余 p50 仍在 105–135，p5 ≥ 24。
   → 建议：这是“压中间调、放高光”，单纯 S 曲线做不到（S 曲线会把 150 的铺地也推高）。在 grade 的白天分支里做一个高光肩部扩展：只对 y > ~0.62 的像素做上扬（如 c += k*smoothstep(0.62,0.9,y)*(1-c)，k≈0.10–0.15，按亮度不按通道，避免偏色），同时把 exp 再降一点（1.14→约 1.06–1.10）或把中段（0.45–0.65）轻微下压，让大面积石板铺地回落到 ~130 而汉白玉台阶/石狮受光面/栏板顶到 200+。p5 别再往下压（zhengmen_eye 已经 16），暗端 toe 可略松。请在回复里写出你预估的分位变化思路。

2. 天空太蓝太深、像晴天积云卡通（中位 zhengmen_eye #899aae、paifang #93a1b2、qinfangting #9fabb6；目标 #aab4c0–#b8c0ca）。参考 y05/y09/y11：是灰白薄云层为主、亮面与暗底柔和过渡、只有少量淡蓝云隙。
   → 天空中位提亮约 +15–25/255 并更灰：饱和度降到 0.40 左右；云隙蓝要淡；去掉或减半第 1 轮加的“局部亮度对比增强”（它把云边做硬了，看起来像贴片）；保留 p95−p5 ≥ 28 的云层起伏。
   → qinfangting_eye 画面 x 370–800、y 150–195 有几朵孤立的小白云块，贴在地平线附近，像贴纸。d.y < 0.25 范围内云细节应随高度降低而变糊、反差变小、向 uFog 过渡（可用更大的 LOD bias/textureGrad 放大导数，或与模糊后的平均色混合），不要出现靠近地平线的小块高反差云。

3. 水面太暗（w_pond_bank 开阔水面 #37473e，ouxiang 水面 #233128 —— 比 before 的 #2f4035 还暗）。目标 w_pond_bank #4f6358–#66786c，ouxiang/overview 水面 #45594f–#5a6e62，岸荫和荷叶下 #1c291e–#2e3d30。
   → 现在水面几乎不映天：反射 pass 把背景换成了 scene.fog.color（main.js ~1431 行），白天雾色偏暗偏绿后，开阔水面里就没有“天”；main.js 水 shader 补丁里 uDayWater 分支 `base *= mix(vec3(0.59,0.69,0.61), …)` 又把底色压暗。
   → 建议：白天反射 pass 的背景改用天穹的平均色（地平线到 30° 的天空平均，约 #aab4c0 一类的灰蓝），或把天穹（1 个 draw call）放进反射 pass；skyGain 再提，直到 w_pond_bank 开阔水面落进区间。岸荫/荷叶下靠倒影里的树和岸本身保持暗，不要整体抬水底色。高机位 ouxiang 看下去时 skyG 回退路径（updateWaterFallback / waterSky）也要同步变亮。
   → 另外：你的补丁里 `.replace('min(fres,0.06)', …)` 等字符串替换，如果 water.js 被另一个包改了原文就会静默失效。请给每个 .replace 加检查（替换前后字符串相同就 console.warn 一行，注意不能变成 console.error，验收要求 0 错误），并在回复里列出这些替换依赖的 water.js 原文片段，供整合者核对。

4. 暮色树冠不是剪影（dusk 画面里园内树冠是一片灰白偏青的亮团，远比 before 还亮的感觉）。p50 70 在 55–75 内，但树冠区（画面 y 25%–90% 的树冠）应该是深色剪影，中位 ≤ 45/255，只保留顶部一点暖边。
   → 查一下暮分支哪里把植被抬亮：hemi fill（暮 fill 色/强度）、env、grade 里 uDusk 分支剩下的加法、air/aerial 的混入。建议暮的 fill 强度和 env 都降，aerial 混雾只作用于远景（距离 > 150 m），近中景树冠保持暗。地平线暖橙保留。p50 仍须 55–75。

5. overview 上缘民居仍读成“一排排平顶灰板”：屋顶是均匀浅灰、看不出两坡明暗，排成规整网格。
   → 要：坡顶两坡明暗分明（受光坡与背光坡亮度差 ≥ 30/255，背光坡接近 #45484a），屋面整体比墙暗；朝向随机 ±15°、间距打乱、3–6 户成团而非均匀网格；更多房子被林冠遮到只露屋脊。确认第 1 轮的 #55595c/#8f8a82 和 0.6–1.0 坡面明暗在远距离没被雾/aerial 冲平（远处应该变淡但仍能看出坡）。
   → 远处 overview 顶端那条均匀灰白雾带可以保留（空气透视），但别让它比天空亮。

6. 风灯颜色不对（qinfangting_eye 桥头那盏，见 x 730–830、y 640–790）：整盏灯（框、纸面、顶）都是同一种浅砖粉色，像一个粉色木箱。
   → 框和顶应是深色旧木（约 #3a2c22–#4a3a2c），纸面是旧米黄纸（白天约 #cfc3a4、略透光感，夜间保持 emissive 点亮），宝珠可以是深铜色。可以 clone MAT.beamPlain / 现有 paper 材质再改 color（不新增贴图），依然 batch 合批、不加 draw call。

7. 背阴面偏藏青：w_xiaoxiang_gate 两侧门垛灰砖柱、zhengmen_eye 檐下柱子的背光面明显发蓝。fill 色再中性一点（如 #a8adb4），或在 grade 白天分支对低亮度区做极轻的去蓝（只针对 y < 0.25 且 b > r 的部分，强度 ≤ 0.3）。

不要动：门前两个机位（已达标）、run.mjs 新字段、人物开关、倒影调度逻辑、林冠几何（plan_top 已达标，若为民居遮挡加树注意 draw call：zhengmen_eye ≤ 600、w_pond_bank ≤ 380）。夜/雪/雨保持现状。
