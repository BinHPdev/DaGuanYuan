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
