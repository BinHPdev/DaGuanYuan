export const meta = {
  name: 'dgy-codex-loop',
  description: '大观园 R10：Fable 实玩找问题并写修改单 → Opus 监工指挥 Codex(gpt-6.3-astra) 在隔离副本里改、截图验收、打回重改 → 合并全量巡检 → Fable 前后对比打分出下一轮',
  phases: [
    { title: 'Review', detail: 'Fable 实际游玩 R9、对照 Codex 自己的方案与圆明园复原参考，列问题清单、拆成文件不重叠的修改单', model: 'fable' },
    { title: 'Direct', detail: '每张修改单一个 Opus 监工：建副本 → codex exec 实施 → 截图亲验 → 不达标写意见让 Codex 再改', model: 'opus' },
    { title: 'Integrate', detail: 'Opus 把各副本改动拷回主树，全量巡检，掉帧/报错交给 Codex 修', model: 'opus' },
    { title: 'Critique', detail: 'Fable 同机位前后对比打分，列回退与剩余问题，产出下一轮修改单', model: 'fable' },
  ],
}

const ROOT = '/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan'
const SCR = '/private/tmp/claude-501/s/495321936818/scratchpad/dgy'
const OUT = `${ROOT}/loop/codex`   // 每轮问题清单、修改单、Codex 日志、评审都落在这里，给用户看
const ROUNDS = (args && args.rounds) || 3
const START = (args && args.startRound) || 1
const PLAN_FILE = args && args.planFile

const CONTEXT = `
项目：${ROOT}（分支 visual/r10，GitHub 草稿 PR #1 https://github.com/BinHPdev/DaGuanYuan/pull/1）—— Three.js + vite 的《红楼梦》大观园 3D 游园（web/src/*.js，约 40 个模块）。R1–R9 由 Codex 实现；R10 第 1–4 轮由 Claude 评审、Codex（gpt-6.3-astra）实施，评分 3.0→4.7→5.3→5.6，各轮单据与验收在 loop/codex/（r4-critique.md 是最新验收）。已升级 three 0.187，并装好 three-gpu-pathtracer 0.0.31 与 three-mesh-bvh 0.10.1（web/node_modules，README 与源码可直接读）。
Codex 自己定下的方案与标准（评审必须逐条对照，看它说到没做到的地方）：
- research/plan_v3.md（总规划 v3：方位修订 L1–L7、新增条目、全局标准第 4 节、机位第 6 节）
- research/look/LOOK.md（统一画风：曝光分位 p5≥40 / p50 110–140 / p95≤235、平均饱和度 0.20–0.26、色板、院心硬铺装、全面做旧、时辰变体）及 research/look/*.jpg 模拟目标图
- docs/r9/README.md「仍影响真实感的地方」一节是 Codex 自认的缺口；docs/r9/*.jpg 是 R9 现状图（R8-* 为上轮）
- research/yuanwen_spec.md（原著考据 34 节）、research/yuanwen/*.txt（原文）、research/layout.json（唯一布局数据源，必须与 web/src/layout.json 逐字节一致）
用户本轮的目标质感：research/ref_video/ymy/y01..y12.jpg + sheet.jpg —— 一段 4K「复原圆明园」影片的帧。它真实的原因：扫描级材质（灰瓦有厚度和积尘、汉白玉有风化与缝、石板铺地有拼缝和色差）、建筑几何厚重繁密（斗拱、瓦当滴水、栏板望柱、台基层次）、植物是真实树形（垂柳千丝、荷叶成片有翻卷、乔木有体积和自阴影）、柔和的阴天/薄霾天光让阴影是有细节的蓝灰、远景空气透视、水面暗而深有真实倒影、低饱和克制调色、电影镜头（35–50mm、浅景深近景、航拍远景）。当前 R9 的典型病：天空卡通饱和蓝+贴片云、墙面平涂砖纹、瓦面像塑料波纹板、彩画像贴纸、绿柱发青发亮、树是团块、水色青绿发亮且倒影弱、整体像游戏素材。
用户新增的重点参考（第 5 轮起）：research/ref_video/ref2/article.md —— 圆明园复原作者本人的完整工作流长文，配图 m00..m21（sheet.jpg 总览；m17 成片截帧、m19 同镜头 Workbench/EEVEE/Cycles 对比、m05 采样 4/64/64+降噪对比、m00 四种树原型实例化铺林）。要点与本项目的对应：
- 质感主要来自 Cycles 路径追踪（AgX、自适应采样 24–64、8 次反弹、降噪）。用户已定方向：网页保持实时游园并继续打磨，另加「光追出片模式」——用 three-gpu-pathtracer 把选定机位/一镜到底的路线离线累积成照片级静帧与视频（先低分辨率预览运镜，再 1080p 试片，先糙后精）。
- 实例化与共享：同原型树木/构件共享几何、材质和风动计算；按需加载；不重复存储资产。
- 自动体检：每次重要修改后统计物体数、三角面、绘制调用、重复几何、实例化率、贴图尺寸与总量、加载耗时、帧率，并与上一版比较；异常增长要排查，明确错误拦截，禁止靠降画质或删资产过关。规则落在仓库根 AGENTS.md，能程序判断的写成 loop 检查脚本。
- 分专业交叉审查：建筑结构与史实、材质与光影、植被水体与空间、摄影构图与真实感，各自独立看图再汇总。
- 资源与清理：按负载排队，不留中间产物。
工具：dev server 在主树 http://localhost:5173（不在就 cd web && npx vite --port 5173 &）。
- node loop/run.mjs [--url U] [--only id1,id2] [--diff <stamp|latest>] [--tag ..]：渲染 loop/config.json 的 viewpoints 到 loop/runs/<stamp>/（png + manifest.json 含 fps/errors）。
- node loop/station-review.mjs <url>（32 站三机位）、node loop/guide.mjs <url>（导览走面）、node loop/inside.mjs <url>（室内）、loop/quality.mjs 等。URL 参数如 ?time=雨、?episode=moon、?room=xiaoxiang。
- 判断必须用 Read 亲眼看 png，不能凭代码推断。
资源护栏（上次因此整轮空转）：磁盘 /System/Volumes/Data 剩余 < 15GB 时不要开始任何渲染或 codex 调用，先停下在返回值里报告；不要在主树 loop/runs 留中间跑图（只留每轮 before/after 两次全量），自己的探测/复测跑图用完即删；副本里的 loop/runs 只留最后一次。测 fps 前看 uptime 的 1 分钟负载，>4 就等（sleep 60 循环，最多 15 分钟），仍高则把负载写进结果、不据此下结论。
护栏：fps ≥ config.fpsBudget、控制台 0 错误；贴图只能程序生成或 CC0（scripts/fetch_cc0.py，登记 assets/CC0_SOURCES.md，web/public/tex 总量 ≤ ~60MB，现 31MB）；参考视频帧、剧照、refs_web 绝不拷进 web/；方位改动在 layout.json note 写理由+回目，引文必须能在 research/yuanwen grep 到；不要 git commit。
`

const ISSUE = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    severity: { type: 'string', enum: ['P0', 'P1', 'P2'] },
    where: { type: 'string', description: '视角/站点 + 截图绝对路径' },
    problem: { type: 'string', description: '画面上看到的问题，具体到构件与颜色' },
    violates: { type: 'string', description: '违反了 plan_v3/LOOK.md/R9 README 的哪一条，或与圆明园参考帧 yNN 的哪点差距' },
    cause: { type: 'string', description: '代码根因（文件:函数/行）' },
  },
  required: ['id', 'severity', 'where', 'problem', 'violates', 'cause'],
}

const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    baseline_run: { type: 'string', description: '本轮 before 的 loop/runs stamp' },
    issues: { type: 'array', items: ISSUE, description: '完整问题清单，按严重度排序' },
    diagnosis: { type: 'string', description: '与圆明园参考差距的根因总结，按影响排序' },
    packages: {
      type: 'array', minItems: 2, maxItems: 5,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '短英文 id' },
          title: { type: 'string' },
          issue_ids: { type: 'array', items: { type: 'string' } },
          owned_files: { type: 'array', items: { type: 'string' }, description: '该包独占可写文件（相对仓库根），各包两两不相交；web/src/main.js 最多给一个包' },
          codex_brief: { type: 'string', description: '直接交给 Codex 的修改单：目标、逐条要改什么、技术路线（着色器/几何/参数的具体数值）、禁止事项、验收视角与截图上可见的验收标准、参考帧路径。要写得像艺术总监给资深 TA 的单子，具体、可检验，不写空话' },
          main_js_hooks: { type: 'string', description: '需要 main.js 接线但不拥有 main.js 时，写清 import/调用' },
          cc0_assets: { type: 'string', description: '需要下载的 CC0 贴图（Poly Haven/ambientCG 资产名），由监工下载，没有则空' },
          verify_views: { type: 'array', items: { type: 'string' }, description: 'loop/config.json viewpoints 的 id' },
          acceptance: { type: 'string' },
        },
        required: ['id', 'title', 'issue_ids', 'owned_files', 'codex_brief', 'main_js_hooks', 'cc0_assets', 'verify_views', 'acceptance'],
      },
    },
  },
  required: ['baseline_run', 'issues', 'diagnosis', 'packages'],
}

const DIRECT_SCHEMA = {
  type: 'object',
  properties: {
    sandbox: { type: 'string' },
    codex_rounds: { type: 'number', description: '调用 codex exec 的次数' },
    changed_files: { type: 'array', items: { type: 'string' }, description: '相对路径，必须都在 owned_files 内' },
    new_assets: { type: 'array', items: { type: 'string' } },
    main_js_hooks: { type: 'string' },
    before_run: { type: 'string' }, evidence_run: { type: 'string', description: 'after 截图目录绝对路径' },
    acceptance_met: { type: 'boolean' },
    review_notes: { type: 'string', description: '每一轮你给 Codex 的打回意见摘要、最终还差什么' },
  },
  required: ['sandbox', 'codex_rounds', 'changed_files', 'main_js_hooks', 'evidence_run', 'acceptance_met', 'review_notes'],
}

const INTEG_SCHEMA = {
  type: 'object',
  properties: {
    before_run: { type: 'string' }, after_run: { type: 'string' },
    min_fps: { type: 'number' }, global_fps: { type: 'number' }, errors: { type: 'number' },
    merged: { type: 'array', items: { type: 'string' } },
    reverted: { type: 'array', items: { type: 'string' } },
    notes: { type: 'string' },
  },
  required: ['before_run', 'after_run', 'min_fps', 'global_fps', 'errors', 'merged', 'reverted', 'notes'],
}

const CRIT_SCHEMA = {
  type: 'object',
  properties: {
    scores: { type: 'string', description: '每个包：同机位前后对比，具体到视角，是否真的更像圆明园参考' },
    realism_before: { type: 'number', description: '0-10，10 = 圆明园参考片的质感' },
    realism_after: { type: 'number' },
    regressions: { type: 'array', items: { type: 'string' } },
    next_plan: PLAN_SCHEMA,
  },
  required: ['scores', 'realism_before', 'realism_after', 'regressions', 'next_plan'],
}

const CODEX_HOWTO = (sb, tag) => `
调用 Codex（ChatGPT 6.3 astra，本机 codex CLI 默认模型 gpt-6.3-astra）的方式——你自己不写业务代码，只写修改单、看图、打回：
- 把修改单写到 ${sb}/codex/${tag}-N.md（N 为第几次），然后后台运行并轮询（单次 Bash 最多 10 分钟，Codex 可能跑 20–40 分钟）：
  cd ${sb} && nohup codex exec -m gpt-6.3-astra -C ${sb} -s workspace-write --skip-git-repo-check -o ${sb}/codex/${tag}-N.out.md - < ${sb}/codex/${tag}-N.md > ${sb}/codex/${tag}-N.log 2>&1 &
  轮询：sleep 280; ls ${sb}/codex/${tag}-N.out.md; tail -5 ${sb}/codex/${tag}-N.log  —— 直到 out.md 出现且进程结束（pgrep -f "codex exec.*${sb}"）。
- 修改单开头写明：工作目录是一个独立副本；只允许改哪些文件；不能 git commit；不要启动 dev server、不要跑 loop/*.mjs 截图（截图由你来做）；可以 node --check 语法检查；改完在最后回复里列出改了哪些文件、每处做了什么、自评哪里可能还不够。
- Codex 沙箱无网络，需要的 CC0 贴图由你先用 scripts/fetch_cc0.py（或 curl Poly Haven/ambientCG 的 CC0 下载链接）下到副本 web/public/tex/<id>/ 再告诉它路径，并在副本 assets/CC0_SOURCES.md 追加登记。
- 如果 codex 退出码非 0 或报认证/额度错误，在 review_notes 里如实写明，不要自己代写来冒充。
`

let LENS_NOTES = ''
const PHOTO_PKG = `本轮必须包含一张修改单 id=photo-mode「光追出片模式」，独占新文件 web/src/photo/*.js 与 loop/photo.mjs（main.js 不归它，只给 main_js_hooks）。要求写进 codex_brief：
- 用 three-gpu-pathtracer 的 WebGLPathTracer（先让 Codex 读 web/node_modules/three-gpu-pathtracer/README.md 和源码，按 0.0.31 的实际 API 写）。入口：URL ?photo=1 或 P 面板里的「光追出片」按钮；进入后冻结风动和动画，按当前相机累积采样，界面显示进度与已用时间，达到目标采样（默认 128，可调）后可保存 PNG。
- 场景转换：路径追踪只认 MeshStandard/MeshPhysical。为 onBeforeCompile 改过的材质和自定义 ShaderMaterial（地面、草、水、树叶卡、天空）建立出片用的等价物理材质（把程序色烘成贴图或取平均色+原有贴图；水用低粗糙度带法线的物理材质出真实倒影；叶片用 alphaTest 卡片）；InstancedMesh 按实例展开或用库支持的方式；按相机视锥+半径裁掉远处物体控制 BVH 内存；天空/环境用现有 HDRI。
- 色彩：AgX 或与实时一致的色调映射，曝光与实时版同一机位基本一致。降噪：库若无内置降噪，就用多帧累积+简单双边滤波，不要引入新网络依赖。
- loop/photo.mjs（playwright）：node loop/photo.mjs --only id1,id2 --samples N --size 1280x720 → loop/photo/<stamp>/<id>.png + manifest（每张耗时、采样数）；--path <名> 沿已有导览路线按帧输出序列再用 ffmpeg 合成 mp4（先 960x540 低采样预览）。
- 验收：w_pond_bank、zhengmen_eye、yihong_in、dusk 四个机位出片 1280x720、128 采样，每张 ≤ 3 分钟；无纯黑/纯白材质、无萤火虫噪点、有柔和间接光和接触阴影、水面有真实倒影；与实时截图并排看明显更接近 ref2/m17。实时模式的帧率和画面不得受影响（不进入出片模式时零开销）。
若计划已满 4 包，就把与 photo-mode 关系最小的一包延到下一轮，或合并到其他包，总数 ≤ 5。`
const reviewPrompt = (round) => `${CONTEXT}
${LENS_NOTES ? '三位专项评审（建筑结构与史实、材质光影与真实感、植被水体与空间镜头）已独立看图，结果如下，必须吸收进 issues 与 packages，冲突时以截图为准：' + LENS_NOTES : ''}
${round === START ? PHOTO_PKG : (round === START + 1 ? '本轮应包含一张修改单 id=engine-health：在仓库根写 AGENTS.md（把上面 ref2 工作流要点、LOOK.md 标准、资源与清理规则、单据流程写成 Codex 每次都要遵守的规则），新增 loop/health.mjs 自动体检（物体数、三角面、绘制调用、重复几何、实例化率、贴图尺寸与总量、加载耗时、fps，与上一版 JSON 对比并对异常增长报警），并据体检结果把同原型树木/构件改为共享几何材质的实例化（只改它独占的文件）。若 photo-mode 上轮未达标，本轮继续它。' : '')}
${round === START && PLAN_FILE ? `注意：上一轮验收已写好本轮修改单底稿 ${ROOT}/${PLAN_FILE}（15 条 issues、4 个 packages；可读版 loop/codex/r4-critique.md；基线截图 loop/runs/20261218-123708，即第 4 轮 after）。代码未变（之后只升级了 three 0.187）。以它为底稿：吸收专项评审意见、核对行号与根因、修正不准的数值，再加上 photo-mode 包后输出。` : ''}
你是本项目的艺术总监兼总评审（第 ${round} 轮，R10 起）。你只负责发现问题、给 Codex 下修改单，不写代码。按最高的审美标准执行。
1. 确认主树 dev server 在跑，跑 \`node loop/run.mjs --tag "R10 r${round} before"\` 拍现状（这次全量就是本轮 baseline_run）；再跑 station-review 或抽 guide 看实际游玩体验（第一人称走一段、进一处室内、切雨/黄昏/雪各看一张）。
2. 用 Read 亲眼看：至少 20 张现状截图（俯瞰、正门翠嶂、沁芳亭、怡红院、潇湘馆竹林、稻香村、蘅芜苑、紫菱洲、藕香榭、大观楼群、水面近景、室内、雨夜、雪）+ research/ref_video/ymy 全部 12 帧 + research/look 模拟目标图若干。
3. 逐条对照 research/plan_v3.md、research/look/LOOK.md、docs/r9/README.md：Codex 承诺的标准哪些没做到、做歪了（例如曝光分位、饱和度、院心铺装、做旧、漆色、翠嶂宽度、大观楼高度、紫菱洲/芦雪广方位、牌坊形制、植物形态等）。能量化的用截图算一下（python 读 png 算亮度分位与饱和度）。
4. 再对照圆明园参考帧，指出质感差距的根因（材质、几何密度、光照与天空、植被、水、后期、镜头）。
5. 输出完整 issues 清单（每条带截图路径和代码根因），并把最影响观感的问题拆成 3~4 张修改单 packages，owned_files 两两不相交。每张 codex_brief 要具体到数值和做法，直接可交给 Codex 执行。优先全局影响最大的：天空/光照/曝光/后期（拥有 main.js 与 sky.js/atmosphere.js 的包）、屋面瓦作与木构彩画材质几何、植被（柳/乔木/荷）、水与驳岸石。
6. 把问题清单和修改单另存一份可读的 Markdown 到 ${OUT}/r${round}-review.md（这是给用户看的，中文，按严重度分组）。`

function directPrompt(pkg, round, idx) {
  const sb = `${SCR}/r${round}-${pkg.id}`
  const port = 5181 + idx
  return `${CONTEXT}
你是工作包「${pkg.title}」(id=${pkg.id}) 的监工。用户要求：由你发现问题、指导 Codex 操作，代码由 Codex 写。你的职责：给 Codex 下单 → 截图亲验 → 严格打回 → 直到达到验收标准（最多 4 次 codex 调用）。审美标准按圆明园参考帧 research/ref_video/ymy/*.jpg，不达标不放行。
修改单（艺术总监写的，第一次调用时原样带上，并补充你看现状截图后发现的具体细节）：
${pkg.codex_brief}
独占可写文件：${JSON.stringify(pkg.owned_files)}；需要的 main.js 接线：${pkg.main_js_hooks || '无'}（不拥有 main.js 时，让 Codex 在副本里临时接上以便验收，并把精确片段写进返回的 main_js_hooks）。
需要的 CC0 贴图：${pkg.cc0_assets || '无'}
验收视角：${JSON.stringify(pkg.verify_views)}；验收标准：${pkg.acceptance}

步骤：
1. 建副本：rm -rf ${sb} && mkdir -p ${sb}/codex && rsync -a --exclude 'web/node_modules' --exclude 'loop/runs' --exclude '.git' --exclude 'research/tv86' --exclude 'research/refs_web' --exclude 'video' --exclude 'shots' ${ROOT}/ ${sb}/ && ln -s ${ROOT}/web/node_modules ${sb}/web/node_modules && cd ${sb} && git init -q && git add -A >/dev/null && git -c user.name=snap -c user.email=snap@local commit -qm base（本地快照只为让你 git diff 看 Codex 改了什么）。
2. 起副本 vite：cd ${sb}/web && (npx vite --port ${port} --strictPort > ${sb}/vite.log 2>&1 &)；拍 before：cd ${sb} && node loop/run.mjs --url http://localhost:${port}/ --only ${pkg.verify_views.join(',')} --tag before。Read 看 before 和参考帧。
${CODEX_HOWTO(sb, pkg.id)}
3. 每次 Codex 结束：git -C ${sb} diff --stat 确认只动了 owned_files（越界改动用 git checkout 还原并在下一张单里警告）；拍 after（--diff before 的 stamp），Read 逐张对比 before/after/参考帧；性能看 manifest（并行时 fps 偏低正常，但不得出现成倍下跌）。
4. 不达标：写下一张修改单 ${pkg.id}-(N+1).md，逐条写「截图 xx 上看到什么不对 → 要改成什么样 → 建议做法」，再调 Codex。达标或 4 次用完就停。
5. 收尾：kill 副本 vite（lsof -ti:${port} | xargs kill）；把 ${sb}/codex/ 拷到 ${OUT}/r${round}/${pkg.id}/（Codex 单据与回复留档）。返回 changed_files（git diff --name-only 相对路径，含新增贴图目录）、main_js_hooks、before/after 目录、是否达标、review_notes。`
}

function integPrompt(plan, results, round) {
  return `${CONTEXT}
你是整合者（第 ${round} 轮）。计划 PLAN=${JSON.stringify(plan.packages.map(p => ({ id: p.id, owned_files: p.owned_files, main_js_hooks: p.main_js_hooks })))}
各包结果 RESULTS=${JSON.stringify(results)}；副本在 ${SCR}/r${round}-<id>/。
1. 先备份将被覆盖的主树文件到 ${SCR}/backup-r${round}/（保持相对路径）。
2. 把每包 changed_files 从副本拷回主树（只拷属于该包 owned_files 或新增贴图目录的；CC0_SOURCES.md 合并追加行；research/layout.json 改了就同步到 web/src/layout.json 并 cmp 确认一致）。合入所有 main_js_hooks。
3. 主树 5173 dev server（不在就起），跑 node loop/run.mjs --diff ${plan.baseline_run} --tag "R10 r${round} after"，再跑 node loop/guide.mjs http://localhost:5173/ 确认走面无断。errors 必须 0，minFps ≥ fpsBudget。
4. 若有报错/掉帧/包之间冲突：写修改单交给 Codex 在主树修（codex exec -m gpt-6.3-astra -C ${ROOT} -s workspace-write -o ${OUT}/r${round}/integrate-N.out.md - < 单据，后台运行+轮询，说明不许 commit、只改哪些文件）；修不好就从备份回退对应包。
5. Read 抽看 10 张以上 after，确认无破图。在 loop/LOG.md 末尾追加本轮记录。
6. 清理：只删除 ${SCR}/r${round}-*/ 副本（先确认已拷回）与 ${SCR}/backup-r${round}/（提交后），${SCR} 以外和 ${SCR} 里的其他东西一律不动、本轮主树 loop/runs 里除 before 与最终 after 以外的探测/复测目录和本轮新增的 guide-* 目录；删除 ${OUT}/r${round}/ 下的 *.log 原始日志（保留 .md 单据与回复）。
7. 全部检查通过后在当前分支 git add 本轮改动的源码、贴图、loop/LOG.md、loop/config.json、loop/run.mjs、${OUT} 并 commit：「R10 第${round}轮：<摘要>」，结尾加一行 Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>。不要 add research/look 和根目录那张 png。用户已同意每轮存档提交。
8. GitHub 管理（用户要求）：git push origin visual/r10；然后 gh pr comment 1 写本轮小结（中文：合入哪些修改单、Codex 调用次数、fps/错误、遗留问题，附提交号）。不要合并 PR，不要改 PR 的标题和状态。`
}

function critPrompt(plan, integ, round) {
  return `${CONTEXT}
你是艺术总监（第 ${round} 轮评审）。上轮诊断：${plan.diagnosis}
修改单：${JSON.stringify(plan.packages.map(p => ({ id: p.id, title: p.title, issue_ids: p.issue_ids, acceptance: p.acceptance, verify_views: p.verify_views })))}
整合结果：${JSON.stringify(integ)}
1. Read 对比 loop/runs/${integ.before_run}/ 与 loop/runs/${integ.after_run}/ 同名截图至少 16 对，再看圆明园参考帧。严格打分：10 分 = 参考片质感。哪些真改善、哪些仍像游戏、有无回退。
2. 列出仍未解决的问题与新问题（同样带截图路径与代码根因），产出下一轮修改单 next_plan（baseline_run 填 ${integ.after_run}，3~4 包，owned_files 不相交，优先最出戏的问题和本轮回退）。
3. 把评分、对比结论和下一轮问题清单写成 ${OUT}/r${round}-critique.md（中文，给用户看）。若本轮有 photo-mode，另看 loop/photo/ 下的出片，与同机位实时截图、ref2/m17 并排评价，单独打一个「出片质感」分。
4. git add ${OUT}/r${round}-critique.md 并 commit「R10 第${round}轮验收」（结尾 Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>），git push origin visual/r10，gh pr comment 1 贴评分与前五个问题。不要合并 PR。`
}

const LENS_SCHEMA = { type: 'object', properties: { lens: { type: 'string' }, issues: { type: 'array', items: ISSUE }, summary: { type: 'string' } }, required: ['lens', 'issues', 'summary'] }
const LENSES = [
  { key: 'arch', name: '建筑结构与史实', focus: '屋面瓦作（筒瓦/板瓦/垄线/瓦当滴水/正脊正吻与小式平收）、木构与彩画、柱色、台基栏板、铺地拼缝、墙体做旧；对照原著考据与 plan_v3 方位、形制。' },
  { key: 'light', name: '材质与光影、真实感', focus: '曝光分位与饱和度（LOOK.md）、天空与空气透视、阴影的颜色与细节、材质是否像扫描实物（石、瓦、木、灰泥）、哪里一眼像游戏；对照 ref2/m17、m19 的 Cycles 与 EEVEE 差别、ymy 参考帧。' },
  { key: 'nature', name: '植被、水体与空间镜头', focus: '乔木/柳/竹/荷/草的形态与暗部、水色与倒影、驳岸与假山、俯瞰与远景的空间尺度、墙外背景；机位构图是否像电影镜头（35–50mm、浅景深近景、航拍远景）。' },
]
const lensPrompt = (round, L) => `${CONTEXT}
你是第 ${round} 轮的专项评审之一：「${L.name}」。只从这个专业视角找问题，不写代码。重点：${L.focus}
1. 主树 dev server 在 http://localhost:5173。不要自己跑全量截图（会和其他评审抢 GPU）：用最新全量截图 ${LAST_RUN}，必要时只用 node loop/run.mjs --only 补拍 ≤6 个机位，看完删掉补拍目录。
2. 用 Read 亲眼看至少 15 张相关截图 + research/ref_video/ymy 参考帧 + research/ref_video/ref2 的 m17/m19/m05。能量化的用 python 读 png 算。
3. 每条问题给截图绝对路径、看到的具体构件与颜色、违反哪条标准/差在参考哪一点、代码根因（grep 到 文件:行）。按严重度排序，P0 = 一眼出戏。`

let LAST_RUN = `${ROOT}/loop/runs/20261218-123708`
let plan = (args && args.plan) || null
const history = []
for (let round = START; round < START + ROUNDS; round++) {
  if (!plan) {
    phase('Review')
    const lens = (await parallel(LENSES.map(L => () => agent(lensPrompt(round, L), { label: `lens r${round} ${L.key}`, phase: 'Review', model: 'fable', schema: LENS_SCHEMA })))).filter(Boolean)
    LENS_NOTES = JSON.stringify(lens)
    plan = await agent(reviewPrompt(round), { label: `review r${round}`, phase: 'Review', model: 'fable', schema: PLAN_SCHEMA })
    if (!plan) { log('review failed; stopping'); break }
  }
  log(`Round ${round}: ${plan.issues.length} issues → ${plan.packages.map(p => p.id).join(', ')}`)
  phase('Direct')
  // 最多两包并行：上次四包同时跑图把负载推到 100–285
  const results = []
  for (let k = 0; k < plan.packages.length; k += 2) {
    const pair = plan.packages.slice(k, k + 2)
    const got = await parallel(pair.map((p, j) => () =>
      agent(directPrompt(p, round, k + j), { label: `r${round} ${p.id}`, phase: 'Direct', model: 'opus', schema: DIRECT_SCHEMA })
        .then(r => r && ({ id: p.id, ...r }))))
    results.push(...got.filter(Boolean))
  }
  if (!results.length) { log('no package produced results; stopping'); break }
  phase('Integrate')
  const integ = await agent(integPrompt(plan, results, round), { label: `integrate r${round}`, phase: 'Integrate', model: 'opus', schema: INTEG_SCHEMA })
  if (!integ) { log('integration failed; stopping'); break }
  phase('Critique')
  const crit = await agent(critPrompt(plan, integ, round), { label: `critique r${round}`, phase: 'Critique', model: 'fable', schema: CRIT_SCHEMA })
  history.push({ round, packages: results.map(r => ({ id: r.id, codex_rounds: r.codex_rounds, met: r.acceptance_met })), integ, crit: crit && { before: crit.realism_before, after: crit.realism_after, regressions: crit.regressions, scores: crit.scores } })
  if (!crit) break
  log(`Round ${round}: realism ${crit.realism_before} → ${crit.realism_after}; fps min ${integ.min_fps}; errors ${integ.errors}`)
  LAST_RUN = integ.after_run
  plan = crit.next_plan
}
return { history, next_plan: plan }
