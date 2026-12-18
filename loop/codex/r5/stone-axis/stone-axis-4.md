# 修改单 stone-axis-4（第 3 次打回，最后一轮：先修错误，再收尾质感）

## 工作约束（同前，必须遵守）
- 独立副本 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r5-stone-axis。只改 web/src/places/axis.js、web/src/pbr.js、web/src/rocks.js、web/src/wayfinding.js；其它文件一律不动。
- 不 git commit；不启 dev server、不跑 loop/*.mjs 截图；可以 node --check。不加贴图/采样器；三角形不超基线 1.06 倍；不恢复等宽竖线。
- 回复：改动清单（函数/行号）、大观楼 Box3 离地脊高与正殿脊高、自评、需要其它文件配合的事项。

本轮截图评审结论：大观楼已达标（zhengdian_front 殿脊之上清楚看到双腰檐+顶层歇山三重瓦面，顶脊在画内；paifang 殿脊之上两重瓦面可见），牌坊（额枋竖线已消、主次纹、柱身雨痕 2–4 道且对比约 8–12%、柱脚灰褐、白石金字）、题石（嵌入山体、受光中位 #b6b2ab）、墙根返潮（暗 20%）、雨景积水片、院心/桥面色值都已过关。**这些不要回退、不要再动结构。** 只修下面几条。

## 1.【阻断】控制台错误：几何里有 NaN
所有机位都报 2–6 条：
`THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values. BoxGeometry`（4 条）和同样的 `BufferGeometry`（2 条）。基线是 0 错误，这是你上一轮（stone-axis-3）新增的：最可能在新加的大观楼高台/踏跺/腰檐 waist()/复道末端爬升梯段里，某个 box(w,h,d) 的尺寸或 at(...) 的位置算成了 NaN（例如 0/0、undefined 参与运算、Math.sqrt 负数、未定义的 userData.top 等）。
→ 逐个检查本轮新增的 box/BoxGeometry/BufferGeometry 调用，找出 NaN 来源并修正（不是把报错吞掉）。在回复里写清楚是哪一行、为什么 NaN。可以写一段离线 node 脚本构建 B.zhengdian（你之前就做过离线构建）遍历 geometry.attributes.position 检查 NaN，确认 0 个。

## 2.【阻断】导览 guide 出现 2.9 m 落差
node loop/guide.mjs 断言失败：missing 0、blocked 0，但 `step: 2.9`（要求 ≤0.205）。即导览路线经过大观楼 2.9 m 高台边缘时，walkMap 的地面高度从台面直接跳到地面。
→ 修法：让高台的可走面（你注册给 walkMap/collide 的那部分）不覆盖导览路线；路线经过处要么在台外、要么只通过踏跺上下（每级 ≤0.2 m）。若导览路线（gardenRoute.js，不归你）恰好穿过高台平面，就把高台在该处的平面范围收回（或把台边做成碰撞墙使 collide 把人挡在台外，但 blocked 必须仍为 0——所以优先收回台面范围、不要挡在路线上）。离线用 gardenRoute 的路线点每 0.1 m 采样 walkMap.floor 验证最大相邻高差 ≤0.205。inside.mjs 的 daguan 楼梯路径保持可上。

## 3. 假山：蘅芜苑门口（hengwu_gate 近景）出现矩形拼贴块和一块棕黄色石头
截图 hengwu_gate：石面上满是一块块边界生硬的矩形色块（相邻块亮度/色相不同，边缘是笔直的硬缝），像贴图拼错或迷彩；画面左半那块大立石整体变成棕黄色（实测整图 R−B +25，那块石头本身更暖），基线是灰色。
→ 块面量化只能作用在「法线/受光」上，不要在反照率上逐块换色；若保留逐块色差，幅度 ≤3% 且块边界要软（≥3 cm 过渡），并沿层理走，不许出现矩形网格。
→ 所有假山/立峰最终受光中位 R−B 必须落在 +8~+18（棕黄那块的来源找出来：是不是某个变体/种子的 tint 被你的暖色偏移叠加过头了），蘅芜苑一带保持灰（R−B ≤ +12 更好）。
→ w_gate_in 题石下方及四周石块上有一排排平行的细竖线（间距几乎相等），读起来是「等宽竖线」——竖向溶蚀沟要稀疏、断续、宽窄差异大（宽度 1–6 cm、间距 0.2–1.0 m 随机），单块石面上不超过 3–5 道。
→ rock_close 的孔洞现在是稀疏的小圆点，均匀撒在整个面上；按上一单要求做成「成簇」（60–70% 面积无孔），形状不要正圆。

## 4. 小幅校色
- zhengmen_eye 广场受光中位 #837f79，略低于目标 #84817b–#8e8b85：zhengmen 门前铺地（gateYard 分支）提亮约 3%。paifang 广场 #88837d 已达标，不要动。
- wall_base 返潮暗带现在比上方墙面暗约 20%，略超 −18%：收到 −14~−16%。暗带上缘现在是大起伏的「山峦剪影」（振幅约 0.2–0.3 m），收到振幅 5–12 cm，保留小尺度毛边。

完成后列出以上每条的处理结果。
