# R10 第3轮 整合修改单 1：合并后白天水面整体偏暗

仓库：/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan（主树，已合入四个包的改动，未提交）。
**不许 git commit / git add。只许改 web/src/main.js 里 water 材质 patch 块中 `uDayWater` 分支（约 198–270 行），不许改 water.js 或任何其他文件。** 不要写临时文件到仓库里；不要跑全量渲染。

## 背景
- tone-sky-reflect 包在 main.js 里对水 shader 做字符串 patch，`uDayWater` 分支用 `skyGain = mix(vec3(0.88,1.04,0.78), vec3(0.84,1.02,0.76), nearView)` 和 `base *= mix(vec3(0.59,0.69,0.61), vec3(0.86,0.89,0.88), down)` 压暗，再在最后用 knee（0.115）压亮部；这是对**旧** water.js 调的。
- ground-water 包同时改了 water.js：fresnel 上限 0.06→0.22、加了 `fr = max(fr,0.105*daylight*nearView)`、倒影横丝等，自己也把水压暗到目标内。
- 整合时我已把 main.js 的 `patch('min(fres,0.06)'...)` 改成 `patch('min(fres,0.22)', 'min(fres, uGardenWater ? 0.085 : 0.22)')`，现在 5 个 patch 全部命中（无 console.warn）。
- 两边压暗叠加后，白天水面低于目标：

| 机位 (区域) | 合并后中位 | tone 包单独 | ground 包单独 | 目标 |
|---|---|---|---|---|
| w_pond_bank 开阔水面 (600,780)-(1300,880) | #4b5854 | #58695e | #5c6966 | #4f6358–#66786c |
| ouxiang 水面 (300,750)-(1100,880) | #415345 | #4e5f52 | #4e6153 | #45594f–#5a6e62 |
| overview 水面 (650,380)-(950,450) | #405647 | #596c5e | #506557 | #45594f–#5a6e62 |

## 要求
1. 只调 `uDayWater` 分支里的系数（base 压暗系数、skyGain、openSky 的 fr 下限、末尾 knee 阈值等），让上面三处中位回到目标中段（约 w_pond_bank #566a5f、ouxiang/overview #4d6157 上下），同时**保住倒影边缘清楚、暗色倒影不被冲淡**。不要动 `uGardenWater`（黄昏）分支。
2. 自测：dev server 已在 http://localhost:5173 。可用 `node loop/run.mjs --only w_pond_bank,ouxiang,overview,qinfangting_eye,zhedai --tag probe` 跑小样（会写到 loop/runs/<stamp>/），自己 Read 看图、量中位；**跑完把你产生的 loop/runs/<stamp> 目录全部删除**（只删你自己这次新建的）。errors 必须 0。
3. 回复里写清：改了哪几个系数（前→后）、三处实测中位、是否有 console 警告。
