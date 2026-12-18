# R10 第3轮 整合修改单 2：合并后新增的两类控制台警告

仓库：/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan（主树，四包已合入，未提交）。
**不许 git commit / git add。只许改 web/src/terrain.js、web/src/flora.js（以及确有必要时 web/src/grass.js / web/src/rocks.js / web/src/places/shore.js 中与 groundUniforms 相关的行）。不改 main.js、water.js。** 不要在仓库里留临时文件；自测跑图用完即删（只删你自己新建的 loop/runs/<stamp>）。

对比 HEAD 与合并后的主树，页面加载 45 s 的控制台（dev server http://localhost:5173/?people=0）新增：

1. `THREE.WebGLTextures: Trying to use 17 texture units while this GPU supports only 16` —— 约 1100 次。逐包二分确认来自 ground-water 包：terrain.js 地面材质的 onBeforeCompile 新增了 `uniform sampler2D ... uGroundCover`（旧版是 `uSoil, uSoilN, uLit, uSlab, uSlabN, uMud, uTurf, uTurfN, uCanopy`，已顶到 16；再加上 map/阴影贴图等就到 17）。超出的那个采样器绑定是无效的，某张贴图（很可能是阴影或 uGroundCover 本身）会读错。
   - 要求：地面材质的采样器总数降到 ≤16（最好留 1 个余量）。优先做法：把 uGroundCover 用到的通道（目前只读 `.g`）并进 uCanopy 的空闲通道（uCanopy 只读 `.rg`，可以用 `.b`/`.a`），或用其他等价的打包办法；不要删功能，**画面要和现在一致**（石下湿暗带/驳岸遮挡、林下土、草地颜色都不变）。
   - grass.js 等若也读 groundUniforms.uGroundCover / uCanopy，要同步改。
2. `THREE.Material: '0'..'3' is not a property of THREE.MeshStandardMaterial` —— 各 6 次。来自 flora-3 包：flora.js 约 1831 行灌木叶 `cardMat(texFor(tpl.tex), WIND[type], outer ? 'far' : 'near')`，第三个参数 `extra` 本该是对象，字符串被展开成 '0'..'3'。HEAD 这行是 `cardMat(texFor(tpl.tex), WIND[type])`。去掉这个多余参数（保持现在的画面，不要改成 broadMat）。

## 自测
- 写一个只放在 /private/tmp 下的 playwright 小脚本（或用 loop/run.mjs 之外的方式）抓 console warning/error，确认上述两类警告为 0，且没有新的 error/warning（Canvas2D willReadFrequently 是旧有的，可忽略）。
- `node loop/run.mjs --only overview,w_pond_bank,w_road_tree,wall_base,rock_close,plan_top --tag probe`：errors 0，Read 看图，和改前（loop/runs/20261218-092928 同名 png）对比无可见变化。跑完删除你新建的 runs 目录。
- 回复：改了哪些行、采样器数（前→后）、警告计数（前→后）、对比结论。
