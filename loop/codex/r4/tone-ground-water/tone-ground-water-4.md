# 修改单 tone-ground-water-4（第 4 次，也是最后一次；只做下面三件事，其它一律不动）

## 工作约束（同前，必须遵守）
- 工作目录：/private/tmp/claude-501/s/495321936818/scratchpad/dgy/r4-tone-ground-water
- 只允许修改 web/src/main.js、web/src/terrain.js、web/src/grass.js、web/src/water.js；不能 git commit；不要启动 dev server、不要跑 loop/*.mjs；可以 node --check。不新增贴图；地表着色器不得新增 sampler。
- 这是最后一轮，改动要小而稳：不要碰已经通过的部分（俯瞰曝光曲线 dayKnots、草地常量、树下土/苔分区、overview 湖面岸荫、风灯、夜景/雪/雨曝光、反射调度）。
- 改完列出改了什么、自评不足。

## 第 3 次结果
overview p50 108 sat 0.219 草地 #5b6846、湖心 #687d6c、岸荫一圈可见——通过；overview_n 99/0.204、plan_top 101/0.251、huajing 101/0.276、daoxiang 109/0.265；dusk 棋盘格已消失，对岸树和楼阁的暗倒影已可见——好；yuanxiao calls 回到 364；w_pond_bank 开阔水面 #536259。

## 1. 删除 uBankEye（按相机离水距离加饱和度的做法）
main.js 里新加的 bankEye（相机靠近水边时给 grade 和地面加色度，main.js ~1738–1741、grade 着色器 ~1341 行 `0.12*uBankEye*green*muted`，以及 terrain/grass 里对应的 uBankEye 用法）是“按机位凑指标”的做法：同一片草从不同位置看颜色不同，不允许。请完整删掉 uBankEye 及其所有引用。
它本来要解决的问题：w_willow（柳岸人眼高度）平均饱和度 0.219，要 ≥ 0.22（目标 0.23–0.26），而 w_road_tree 是 0.296，不能超过 0.30。
→ 正确做法：人眼高度（uAerial≈0 / uDayAerial≈0）时草地和草叶本身的色度略高一点——例如 grass.js 草叶两档颜色和 terrain.js lawn 的绿色分量在 uDayAerial→0 时 chroma 提高 5–8%；俯瞰（uDayAerial→1）保持现状不变。w_road_tree 的草比 w_willow 艳是因为那张图草占画面多，提升幅度控制住，确保 w_road_tree 不超过 0.30（可以同时把草叶里偏黄的那一档稍往灰绿拉，降低黄绿色的饱和度）。

## 2. dusk 暖色天光带太弱
dusk.png 里湖面现在几乎全是暗蓝灰，只有左侧 x≈400–560、y≈440–480 一小块隐约发粉。验收要求“水面能看到一条暖色天光”。
→ 要求：在湖面远侧（靠北岸、反射方向最接近地平线 / 朝日落方位 az 240° 的那部分），出现一条清楚可见的暖橙亮带（亮度比周围水面高 40% 以上，色相橙/琥珀，不是粉紫），宽度约占湖面纵深的 1/5–1/3，边缘柔和；带内仍保留对岸树/楼阁的暗倒影（暗倒影压在亮带上才有层次）。近侧水面保持暗蓝灰。不要再出现周期性花纹。
→ 建议：暖光带权重 = smoothstep(低仰角阈值) × 方位朝向太阳的 dot 项（用未扰动的平面反射方向），颜色取暮色天空地平线色（~#d89a6a 线性化）乘以合适强度，然后被遮挡/倒影项乘暗。
→ dusk 整体 p50 仍要在 55–75。

## 3. 不要改坏
overview/overview_n/plan_top/huajing/daoxiang 的 p50 与饱和度、w_pond_bank 水面、night 19、雪 118、雨 56、yuanxiao calls 都要保持。
