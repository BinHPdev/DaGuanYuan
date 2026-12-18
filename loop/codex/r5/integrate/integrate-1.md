# R10 第5轮整合修改单 integrate-1（只改 web/src/flora.js）

背景：本轮 flora-canopy 包把园内乔木从约 1504 株加密到约 2261 株（246 个树团）。合并后全量跑图（loop/runs/20261218-201316）发现：游览站点的定点机位被新加的树冠正面挡住。
- liaoting（蓼汀花溆）：画面中央被一棵乔木树冠整体遮住，题字石洞和溪口完全看不见（基线 20261218-155451/liaoting.png 是清楚的）。
- luxue（芦雪广）、huajing（花径）：前景同样有大树冠压在主体上，huajing 几乎只剩一片树海，亭子被挡住大半。
这些机位就是游园「导览站点」的镜头（main.js 的 viewFor），不是测试专用视角，所以属于用户可见的破图。

## 要做的
在 flora.js 里加「站点视线走廊」剔除，用在所有乔木/柳树/大灌木（树冠底高于约 2.5 m 的植株）的落位阶段（同时覆盖规则排布和本轮新增的树团 groves）：
1. 遍历 layout（flora.js 已能拿到的 L.places，或从 './layout.json' import）里每个 place，按 main.js 第 985–993 行 viewFor 的同一公式算出视线：
   target = (p.x, (p.id==='qinfangting' ? 2 : heightAt(p.x,p.z)) + 3, p.z)
   方向角 a = (p.rot||0) + 0.35，相机沿 (sin a, 0.55, cos a) 方向离开 target。
   默认距离 D0 = p.type==='scene' ? 7 : p.w ? max(p.w,p.d)*1.15+14 : 30；另外 loop/config.json 的站点用了 dist 26–40。走廊长度取 Dmax = max(D0, 42)。
   main.js 不许改；在 flora.js 里复制这几行公式即可，并加注释说明必须与 main.js viewFor 保持一致。
2. 一棵树的树冠（用你在落位时已知的冠心高度和冠半径近似成球）若与 target 到 target+Dmax·dir 这段线段的最近距离 < 冠半径 + 1.5 m，且最近点离 target 的距离 > 8 m（离主体太近的树是院景的一部分，保留），就不种（或换到走廊外最近的合法空位，二选一，以简单为准）。柳树按垂丝下沿算。
3. 不能靠整体降密度过关：除走廊内被剔除的以外，其他树团、林下灌木、地被保持不变。overview 的树量和覆盖感不能肉眼变稀。
4. 三角形与 draw calls 只能持平或下降。

## 验收（我会自己跑图看）
- liaoting、luxue、huajing、yihong、qiushuang、zhuijin、ouxiang、xiaoxiang、hengwu、qinfangting、longcui、tubi_aojing 这些站点机位里，主体建筑/题石在画面中央不再被近景树冠挡住；周边仍然有树。
- overview、plan_top 的林地覆盖看起来与现在一致。
- 控制台 0 错误；node --check 通过。

## 约束
- 只改 web/src/flora.js。不要改 main.js、layout.json 或其他文件。
- 不要 git commit，不要 git add。
- 不新增贴图。
- 完成后用中文简述改了哪里、剔除了多少株（可在构建时 console.info 一次统计数，但不要用 console.warn/error）。
