export const meta = {
  name: 'dgy-realism-loop',
  description: '大观园写实化 loop：Fable 评审规划 → Opus/Haiku 隔离副本并行实现 → Opus 合并验收 → Fable 批评并规划下一轮',
  phases: [
    { title: 'Plan', detail: 'Fable 拍现状、对照参考视频与原著，拆出文件不重叠的工作包', model: 'fable' },
    { title: 'Implement', detail: '每包一个 Opus/Haiku，在独立副本+独立 vite 端口里改并自拍验收' },
    { title: 'Integrate', detail: 'Opus 把各包文件拷回主树、接 main.js、全量跑 harness、守 fps≥30', model: 'opus' },
    { title: 'Critique', detail: 'Fable 前后对比打分，产出下一轮计划', model: 'fable' },
  ],
}

const ROOT = '/Users/bin/Project/project/soft/tool/explore/project/DaGuanYuan'
const SCR = '/private/tmp/claude-501/-Users-bin-Project-project-soft-tool-explore-project-DaGuanYuan/6f70e23f-5c26-42ca-a4e7-8defc5385b71/scratchpad'
const ROUNDS = (args && args.rounds) || 2

const CONTEXT = `
项目：${ROOT} —— Three.js r186 + vite 的《红楼梦》大观园 3D 重建（web/src/*.js）。目标：从“玩具/AI感”变成接近照片的写实古建园林，同时方位、建筑形制对齐红楼梦原著（research/yuanwen/*.txt 原文，research/layout.json 是唯一布局数据源，web/src/layout.json 是它的拷贝）。
视觉参考：research/ref_video/f1..f8.jpg + sheet.jpg（@javpixel_art 的 three.js 作品 "The Abduction"：雨夜加油站。真实感来自：扫描级 PBR 材质+污渍磨损、湿地面反射、高度雾把远景压成剪影、只靠实际灯具的暖光、厚重的几何细节、镜头感后期，以及克制、低饱和、物理正确的曝光）。research/tv86/ 是 87 版剧照仅作参考，research/refs.md 是全局样式表。
现状：已有 CC0 扫描材质（web/src/pbr.js 三平面 PBR + 湿润）、高度雾/雨/灯笼点光（web/src/atmosphere.js）、水面平面反射（water.js+main.js）、AgX+GTAO+Bloom+grade 后期（main.js）。用户反馈：整体“AI 感很严重，不像真实”。已知缺口：竹子是纸片、屋瓦/木构是程序贴图偏干净、晴天天空卡通蓝/水偏青、人物是Q版小人、湿地无建筑反射、岩石偏白偏光滑、原著元素缺（云步石梯、蜂腰板桥、嘉荫堂、潇湘馆引泉沟）。
Loop 工具：dev server 已在 http://localhost:5173 跑主树。node loop/run.mjs [--url U] [--only id1,id2] [--diff <stamp|latest>] [--tag ..] 渲染 loop/config.json 的 38 个视角到 loop/runs/<stamp>/（png+manifest.json 含 fps/errors）；URL 参数 ?time=雨 等可直达时辰。必须用 Read 工具亲眼看 png 判断，不能凭代码推断。
护栏（loop/PROMPT.md）：fps ≥ 30（manifest minFps）、控制台 0 错误；贴图只能程序生成或 CC0（Poly Haven/ambientCG，用 scripts/fetch_cc0.py，登记 assets/CC0_SOURCES.md，web/public/tex 总量别超过 ~60MB）；剧照/参考视频帧绝不拷进 web/；方位改动在 layout.json note 写理由+回目，引文必须能在 research/yuanwen grep 到；不要 git commit。
`

const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    diagnosis: { type: 'string', description: '为什么看起来像AI/玩具：按影响排序的根因，每条指向具体截图和代码位置' },
    baseline_run: { type: 'string', description: '本轮 before 的 loop/runs stamp' },
    packages: {
      type: 'array', minItems: 2, maxItems: 4,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '短英文 id，如 roof-timber' },
          title: { type: 'string' },
          model: { type: 'string', enum: ['opus', 'haiku'], description: '机械/资源类用 haiku，着色器/建模/构图用 opus' },
          owned_files: { type: 'array', items: { type: 'string' }, description: '该包独占可写的文件/目录（相对仓库根）。各包之间绝不重叠。web/src/main.js 最多分给一个包。' },
          spec: { type: 'string', description: '具体要做什么、怎么做（技术路线）、原著/参考依据' },
          main_js_hooks: { type: 'string', description: '若需要 main.js 接线但不拥有 main.js：写清要加的 import/调用，交给整合者' },
          verify_views: { type: 'array', items: { type: 'string' }, description: 'loop/config.json 里的视角 id' },
          acceptance: { type: 'string', description: '截图上看得到的验收标准' },
        },
        required: ['id', 'title', 'model', 'owned_files', 'spec', 'main_js_hooks', 'verify_views', 'acceptance'],
      },
    },
  },
  required: ['diagnosis', 'baseline_run', 'packages'],
}

const IMPL_SCHEMA = {
  type: 'object',
  properties: {
    sandbox: { type: 'string' },
    changed_files: { type: 'array', items: { type: 'string' }, description: '相对仓库根的路径，必须都在 owned_files 内' },
    new_assets: { type: 'array', items: { type: 'string' } },
    main_js_hooks: { type: 'string', description: '整合者需要在 main.js 里加的代码（精确片段），无则空' },
    evidence_run: { type: 'string', description: '沙箱里 after 的 runs 目录绝对路径' },
    acceptance_met: { type: 'boolean' },
    notes: { type: 'string', description: '做了什么、没做成什么、已知风险' },
  },
  required: ['sandbox', 'changed_files', 'main_js_hooks', 'evidence_run', 'acceptance_met', 'notes'],
}

const INTEG_SCHEMA = {
  type: 'object',
  properties: {
    before_run: { type: 'string' }, after_run: { type: 'string' },
    min_fps: { type: 'number' }, global_fps: { type: 'number' }, errors: { type: 'number' },
    merged: { type: 'array', items: { type: 'string' } },
    reverted: { type: 'array', items: { type: 'string' }, description: '因冲突/掉帧/回退而没合进来的包或文件及原因' },
    notes: { type: 'string' },
  },
  required: ['before_run', 'after_run', 'min_fps', 'global_fps', 'errors', 'merged', 'reverted', 'notes'],
}

const CRIT_SCHEMA = {
  type: 'object',
  properties: {
    scores: { type: 'string', description: '每个工作包：前后截图对比，真实感是否提升（具体到视角），是否有回退' },
    realism_score_before: { type: 'number', description: '0-10 整体照片真实感' },
    realism_score_after: { type: 'number' },
    regressions: { type: 'array', items: { type: 'string' } },
    next_plan: PLAN_SCHEMA,
  },
  required: ['scores', 'realism_score_before', 'realism_score_after', 'regressions', 'next_plan'],
}

const planPrompt = `${CONTEXT}
你是本轮的艺术总监兼技术规划（Fable）。任务：
1. 跑 \`node loop/run.mjs --tag "v2 round1 before"\`（主树，5173），用 Read 逐张看至少 12 张有代表性的截图（白天/雨/雪/夜/俯瞰/近景建筑/水面/竹林/人物），同时看 research/ref_video 的参考帧和 research/tv86 若干剧照。
2. 读相关代码（web/src 下 main.js、arch.js、places.js、textures.js、flora.js、water.js、pbr.js、atmosphere.js 等，按需），找出“AI 感/玩具感”的根因：比如光照比例与曝光、天空/环境光、材质反照率过亮过饱和、几何过于干净规则（无磨损、无高度变化、无散落物）、尺度错误、植被形态、阴影质量、后期过度等。
3. 拆成 3~4 个可并行的工作包，**owned_files 两两不相交**（每个包会在独立副本里改，最后按文件拷回主树，所以重叠必冲突）。优先全局影响最大的项。可以考虑（自行判断取舍）：光照/曝光/天空/后期整体重做（拥有 main.js）；屋瓦+木构+彩画改用 CC0 扫描 PBR 并加做旧（arch.js/textures.js）；竹子/树木写实化（flora.js）；水与岩石（water.js/rocks.js）；原著缺失要素（places.js+layout.json）。纯资源下载/配置类的包给 haiku，其余给 opus。
4. 每包写清技术路线、验收视角和截图上可见的验收标准。`

function implPrompt(pkg, round, idx) {
  const sb = `${SCR}/wt/r${round}-${pkg.id}`
  const port = 5181 + idx
  return `${CONTEXT}
你是实现者，负责工作包「${pkg.title}」(id=${pkg.id})。
规格：${pkg.spec}
你独占可写的文件：${JSON.stringify(pkg.owned_files)}（只能改这些；其他文件只读。需要 main.js 接线而你不拥有 main.js 时，写进返回值 main_js_hooks，并在沙箱里自己临时加上以便验收）。
规划给的 main.js 接线提示：${pkg.main_js_hooks || '无'}
验收视角：${JSON.stringify(pkg.verify_views)}；验收标准：${pkg.acceptance}

隔离方式（必须照做，避免与其他并行实现者互相干扰）：
- 建沙箱：rm -rf ${sb} && mkdir -p ${sb} && rsync -a --exclude 'web/node_modules' --exclude 'loop/runs' --exclude '.git' --exclude 'research/tv86' ${ROOT}/ ${sb}/ && ln -s ${ROOT}/web/node_modules ${sb}/web/node_modules && ln -s ${ROOT}/research/tv86 ${sb}/research/tv86
- 在沙箱起 vite：cd ${sb}/web && (npx vite --port ${port} --strictPort > ${sb}/vite.log 2>&1 &)；渲染用 cd ${sb} && node loop/run.mjs --url http://localhost:${port}/ --only <ids> --tag ...（先拍一次 before，再迭代 after，可多轮）。
- 只在沙箱里改代码，绝不碰 ${ROOT} 主树。
- 用 Read 亲眼看 before/after 截图，至少迭代到验收标准达成或明确不可行。注意其他实现者同时在跑 GPU，沙箱里测的 fps 偏低是正常的，但不要引入明显的性能浪费（大量重复构件用 InstancedMesh/合批，贴图 ≤2k）。
- 新 CC0 贴图：用/扩展 scripts/fetch_cc0.py 的方式下到沙箱 web/public/tex/<id>/{diff,nor,orm}.jpg 并登记 assets/CC0_SOURCES.md（这两个路径若不在 owned_files 中，也允许你新增 tex 子目录，并在 new_assets 里列出；CC0_SOURCES.md 只追加行，在 notes 里写明追加内容）。
- 结束前 kill 掉你的 vite（lsof -ti:${port} | xargs kill）。
返回 changed_files（相对路径）、main_js_hooks 精确片段、evidence_run 绝对路径、是否达成验收、notes。`
}

function integPrompt(plan, impls, round) {
  return `${CONTEXT}
你是整合者（第 ${round} 轮）。本轮计划与各包结果如下：
PLAN=${JSON.stringify(plan.packages)}
RESULTS=${JSON.stringify(impls)}
沙箱在 ${SCR}/wt/r${round}-<id>/。
步骤：
1. 对每个结果：把 changed_files 从沙箱拷回 ${ROOT} 对应路径（只拷声明且属于该包 owned_files 的文件；new_assets 的 tex 目录也拷；CC0_SOURCES.md 合并追加行而不是覆盖）。若 research/layout.json 改了，同步拷到 web/src/layout.json。
2. 把所有 main_js_hooks 合进 ${ROOT}/web/src/main.js（若某包本身拥有 main.js，以它的版本为底再加其他包的 hook）。
3. 主树 5173 的 dev server 应在跑（不在就 cd web && npx vite --port 5173 &）。跑全量 node loop/run.mjs --diff ${plan.baseline_run} --tag "v2 round${round} after"。看 manifest：errors 必须 0，minFps 必须 ≥ 30。不满足就修（降采样、降数量、合批），实在修不好就回退该包（从 git 或沙箱前状态恢复——注意主树有大量未提交的改动，回退只能针对本轮拷入的文件，事先备份到 ${SCR}/backup-r${round}/）。
4. 用 Read 抽看 8 张以上 after 截图确认无明显破图。
5. 在 loop/LOG.md 末尾追加本轮记录（格式见 loop/PROMPT.md 第 5 步，但不要 git commit）。
返回 before/after run stamp、fps、errors、合入/回退清单。`
}

function critPrompt(plan, integ, round) {
  return `${CONTEXT}
你是艺术总监（Fable），评审第 ${round} 轮。计划诊断：${plan.diagnosis}
工作包：${JSON.stringify(plan.packages.map(p => ({ id: p.id, title: p.title, acceptance: p.acceptance, verify_views: p.verify_views })))}
整合结果：${JSON.stringify(integ)}
用 Read 对比 loop/runs/${integ.before_run}/ 与 loop/runs/${integ.after_run}/ 的同名截图（至少 12 对，覆盖各包的验收视角和全局视角），并再看一眼 research/ref_video 参考帧。
严格打分：真实感是否真的提升、哪些仍然有 AI/玩具感、有无回退。然后产出下一轮计划 next_plan（同样 2~4 个 owned_files 不相交的包；baseline_run 填 ${integ.after_run}；优先解决仍然最出戏的问题和本轮的回退）。`
}

let plan = (args && args.plan) || null   // 传入 loop/next_plan.json 可跳过首轮规划
const history = []
for (let round = 1; round <= ROUNDS; round++) {
  if (!plan) {
    phase('Plan')
    plan = await agent(planPrompt, { label: `plan r${round}`, phase: 'Plan', model: 'fable', schema: PLAN_SCHEMA })
  }
  log(`Round ${round}: ${plan.packages.map(p => p.id + '(' + p.model + ')').join(', ')}`)
  phase('Implement')
  const impls = (await parallel(plan.packages.map((p, i) => () =>
    agent(implPrompt(p, round, i), { label: `r${round} ${p.id}`, phase: 'Implement', model: p.model, schema: IMPL_SCHEMA })
      .then(r => r && ({ id: p.id, ...r }))))).filter(Boolean)
  phase('Integrate')
  const integ = await agent(integPrompt(plan, impls, round), { label: `integrate r${round}`, phase: 'Integrate', model: 'opus', schema: INTEG_SCHEMA })
  if (!integ) { log('integration failed; stopping'); break }
  phase('Critique')
  const crit = await agent(critPrompt(plan, integ, round), { label: `critique r${round}`, phase: 'Critique', model: 'fable', schema: CRIT_SCHEMA })
  history.push({ round, packages: plan.packages.map(p => p.id), integ, crit: crit && { scores: crit.scores, before: crit.realism_score_before, after: crit.realism_score_after, regressions: crit.regressions } })
  if (!crit) break
  log(`Round ${round} realism ${crit.realism_score_before} → ${crit.realism_score_after}, fps min ${integ.min_fps}`)
  plan = crit.next_plan
}
return { history, next_plan: plan }
