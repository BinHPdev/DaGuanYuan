# 修改单 roof-paving-stone-4（最后一轮，只修以下问题，其余一律不动）

## 工作约束（同前，必须遵守）
- 独立副本；只允许改 web/src/arch.js, pbr.js, textures.js, snow.js, places/axis.js, places/entrance.js。不能 git commit；不要启动 dev server、不要跑 loop/*.mjs；可 node --check。
- 回复列出改了哪些函数+行号、自评不足。

## 本轮已达标（不许动、不许退步）
yihong_in 屋面 #4a4846；zhengmen_eye 屋面 #747475；roof_close 瓦沟 p5 61、圆勾头+滴水齿压红连檐；正脊三层可见；paifang 广场中位 149、p95/p5 1.45；牌坊 p95 208、莲瓣柱头；朱栏 #873c36；雪景连片带雪檐雪帽。

## 必须修
1. **rain_court 三角形/绘制调用暴涨（硬性验收失败）**。连拍顺序 …snow_longcui → bamboo_close → roof_close → rain_court 时，rain_court 统计到 calls 660 / 6.42M 三角形（基线 222 / 2.60M，上一轮同顺序也是 222 / 2.62M）；单独只拍 rain_court 则正常 222 / 2.61M。说明是本轮（第 3 轮）改动引入的状态残留：某些东西在切过雪景或其它视点之后被重复添加或没有回收/没有回到 LOD/裁剪。请排查你第 3 轮新增或改动的：雪帽/脊帽（snow.js 的 ridgeCap、uv.y>4 分支）、正脊 detail/非 detail 两套 cap 几何、勾头滴水和齿线的 LOD 切换、为「减少 program 变体」做的材质共享/克隆、onBeforeRender 里是否每次 new/add mesh、是否把 frustumCulled 关掉或把 LOD level 固定住。要求：任何顺序下 rain_court ≤ 2.99M 三角形，calls 不超过 ~240。
2. **rain_court 湿铺地丢了**。基线雨天怡红院院心铺地是被雨打湿的暗色、有灯光反射亮斑；现在是干燥发白的浅色方砖，像晴天。第 3 轮对 MAT.paving / 院心铺地的改动（awRough / grain / 新的 court 分支）可能把原来的湿润（wetness：降 albedo、降粗糙度）路径断了。恢复：雨天时院心与御路的铺地 albedo ×0.6 左右、粗糙度降到 0.3–0.45，能映出灯笼暖光。晴天/阴天的铺地数值保持本轮不变。
3. **牌坊柱身斜条纹**：paifang 牌坊四根柱身和抱鼓上现在布满了 30–45° 的斜向细条纹（像木纹/拉丝），不是雨痕。雨痕必须是**竖直**的（沿世界 Y 轴自顶向下、略带随机断续），宽 2–6 cm、对比 15–25%，间距不均匀；去掉斜向纹理（很可能是 grainUV = wpW.xz + wpW.y*vec2(0.73,-0.67) 这类把 Y 投到斜向的坐标造成的——白石的颗粒要用三平面投影的各向同性噪声）。柱脚泥污保持。
4. （次要，时间够再做）吻兽仍读成一团灰块：加大张口（下颌向前吞住正脊端头，口部有一道明显暗缝）、背上剑把保持、尾部向内卷的弧线轮廓。不许增加超过 2k 三角形/只。表面均匀深灰 #55595c。
