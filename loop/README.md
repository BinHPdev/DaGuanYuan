# loop engineering：大观园真实度迭代

把“越来越像原著和 87 版大观园”变成一个可重复的循环：**拍照 → 按清单打分 → 改 3 项 → 复拍对比 → 记录提交**。

| 文件 | 作用 |
|---|---|
| `config.json` | 视角列表（相机位置，或 景点 id + 距离，可选时辰）+ 每个景点的真实度清单（权重 1–3，标出处） |
| `run.mjs` | 用无头 Chrome 渲染全部视角，测 fps，收集控制台错误，输出 `runs/<stamp>/`（png、manifest.json、report.html） |
| `PROMPT.md` | 每轮迭代的指令和护栏，给 `/loop` 用 |
| `LOG.md` | 迭代日志 |
| `../research/refs.md` | 原著 + 北京/上海大观园实景的建模参考、全局配色和尺度 |
| `../research/tv86/` | 本地参考图（Wikimedia Commons，CC 协议），只作参考，不进构建 |

## 运行
```bash
cd web && npm run dev            # 本地网页 http://localhost:5173/
node loop/run.mjs                # 在项目根目录另开终端运行：渲染全部视角
node loop/run.mjs --only overview,xiaoxiang,yihong_in
node loop/run.mjs --diff latest  # 和上一轮并排对比
node loop/run.mjs --ui           # 截图保留界面
node loop/run.mjs --url http://localhost:4173/   # 对 vite preview（构建产物）截图，避免热更新干扰
```
报告：`loop/runs/<stamp>/report.html`（用浏览器直接打开）。勾选和评分保存在浏览器 localStorage 里；“生成未满足清单”按钮按权重导出待办。
dev server 热更新导致页面重载时，run.mjs 会自动等待场景重新加载并重试，重载记录写进 errors。

## 自动循环
在 Claude Code 中：
```
/loop 30m 按 loop/PROMPT.md 跑一轮大观园真实度迭代
```
不写间隔则由模型自定节奏。每轮结束会往 `LOG.md` 追加一段，并产生一个 `loop iter N` commit。

## 扩展
- 加视角：在 `viewpoints` 里加 `{id, label, place, dist}` 或 `{id, label, pos, target}`；`time` 可填 0/1/2，或者填名称（需要页面提供 `__dgy.setTimeByName`），可选的视角标 `"optional": true`。
- 加清单项：`checklists.<spot>` 里加 `{id, text, weight, source}`；出处写回目或 refs 图号。

## R3 构建后巡检

在 web 目录执行。需要本机 Chrome 和项目依赖。

- `npm run check:garden` 构建并做一轮完整巡检。
- `npm run loop` 立即检查当前构建，之后每 10 秒查看 dist/index.html 的内容摘要。Vite 输出的脚本引用变化后启动下一轮。用 `npm run loop -- --next` 跳过当前构建。Ctrl+C 停止。
- 每次巡检启动仅本机可访问的临时 Vite 预览，依次执行 guide.mjs、encounters.mjs。两项也可单独运行，首个参数为站点 URL。encounters.mjs 的第二个参数是轮数。
- guide 检查推荐路线是否实际前进，按 10 厘米间距检查断路和高差，输出 route.json、沿路及景点截图。encounters 检查步行、对话、分层、隐藏与手机布局，输出报告和截图。
- 输出在 runs/guide-*、runs/people-* 和 runs/latest-check.json。changedDuringRun 表示中途构建有变化，需看下一轮结果。循环只做检测和记录，不修改代码。图像问题按 PROMPT.md 人工复核，修复后再次构建。

### 全园路线专项检查

- 在 web 目录运行 `npx vite --port 5291`，从仓库根目录运行 `node loop/survey.mjs http://localhost:5291/`。此项需要开发服务器和本地 Chrome，独立于构建监听。模拟走完全程并检查高度、碰撞及未合批场景中不同身高处的遮挡，输出异常所在的线段。射线检查不包括实例化物件。
- 修改路线后在根目录运行 `node loop/route-map.mjs`，从游园坐标重新生成 docs/r3/route.svg。

- `node loop/rooms.mjs` 启动独立的本机 Vite 服务和 Chrome，拍摄六处室内样板到 runs/rooms-*，供检查摆设比例和门窗。样板使用独立光照。
- 全园路线的虚线段不计步行里程。survey 会报告连续 3 米内的最大高差和位置，避免只检查单步时漏掉长陡坡。桥拱和实际踏步也计入，需结合截图复核。

## R4 画面复查

在 web 目录选一个监听命令运行。已有普通监听时，不必重复启动。

- `npm run loop` 每次构建变化复查全园步行、人物和日景。日景在同一次游园中读回 52 个画面，包含 16 段入园取样、32 个停靠点、4 个近景。每个机位读取 7 帧的三角形提交量中位数，降低倒影刷新峰值干扰。
- `npm run loop:craft` 在上述检查结束后，先运行 R5 游园测试，再追加 12 个固定机位，覆盖昼、暮、雨、雪、元宵。加 `-- --next` 等待下一次构建，加 `-- --once` 只跑一次。两个监听器不应同时占用 GPU。
- 在仓库根目录运行 `node loop/run.mjs --url http://localhost:5293/ --craft --diff latest` 可单独复拍这 12 处。指定 URL 必须已有预览服务。

日景查看 runs/guide-*/daylight.html。读数取自画布，排除工具栏。与前一轮的相机位置、方向和视场角一致时并排展示。runs/latest-daylight.json 记录最近一份完成的日景报告。若 latest-check.json 中 changedDuringRun 为真，需等待稳定版本再下结论。

日间目标沿用项目画风资料。亮度第 5 百分位至少 40，中位数 110–140，第 95 百分位至多 235，平均 HSV 饱和度 0.20–0.26。亮度中位数变化超过 15 或三角形提交量增长超过 15% 时优先检查。红柱近景、深廊和逆光水面不宜硬套全园阈值。

多时辰报告查看 runs/时间戳/report.html 和 audit.json。首要复查加载失败、渲染报错和缺图，再看最低帧率和相对退步。目标每秒 30 帧。与上轮相比帧率下滑超过 15%、加载耗时增加超过 50% 或亮度中位数变化超过 18 时，需在同一设备复拍核实。帧率和画面风格提示不作为脚本故障。数字无法判断章回、形制与构图，仍需对照原著及实景图人工取舍。监听只测量、记录和提示，不自动修改代码或发布。

## R5 游园测试

单跑可用 `node loop/experience.mjs http://localhost:5293/`，网址换成本地预览地址。脚本以无人物的秋日自动漫步开场，检查四处屋面高度、六个主题、三处登楼横移及下楼、摄影 PNG 下载和清屏，再切到 390 × 844 视口走一段导览。数据及照片保存在 `runs/experience-*/`。视口测试不代表真机性能。移动帧间隔包含换景后的资源加载，和固定机位的帧率分开解读。

`npm run loop:craft -- --once` 会把本轮各项结果写入 `runs/latest-check.json`。若 changedDuringRun 为 true，请等待新构建复查完成。自动测试不替代对原著、构图和材质的人工复核。

## R6 原文、室内与登楼检查

- 根目录运行 `node loop/evidence.mjs`，按人物配置声明的回目，逐字搜索标为原文的引用，打印章节及行号。此项独立于浏览器。
- 运行 `node loop/inside.mjs http://localhost:5293/` 可单独检查室内、实体木梯和按回目选景。网址换成当前预览地址。脚本对 19 个落点检查走面、墙体、落地家具和亮度，再模拟键盘实际经过三座楼的梯段、平台、回廊并返回。另检查七次选景是否进入正确人物层并出现交谈入口。截图及 report.json 在 runs/inside-*。
- web 目录的 `npm run loop:craft` 在摄影检查后、固定机位测试前串行运行 inside.mjs。检查状态按 guide、people、experience、inside、images 分开记录。images 表示完成拍摄并通过程序错误检查，性能未达标的项目另见对应 audit.json。运行监听只在构建结果变化后触发，不自动改代码、提交或发布。
- 在根目录运行 `node loop/stairs.mjs` 无需打开浏览器。它对三座楼各沿左、中、右三条路线往返，每 3.5 厘米以内采样，检查步高、两处转弯、回廊与下楼，同时验证旋转家具的碰撞方向。使用 web 的 three 依赖。
