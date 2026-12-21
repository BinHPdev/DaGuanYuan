// Stable order and viewport across releases. Daylight targets only apply to
// daytime frames. Performance and rendering errors apply to every weather.
export const views = [
  'zhengmen_eye','qinfangting_eye','xiaoxiang_in','yihong_in',
  'bamboo_close','roof_close','wall_base','hengwu_steps',
  'dusk','rain_qinfang','snow_longcui','yuanxiao'
];

export function assess(current, previous) {
  const misses=[], regressions=[];
  for (const id of views) {
    const f=current.shots.find(x=>x.id===id);
    const p=previous?.shots?.find(x=>x.id===id);
    if(!f?.file || !Number.isFinite(f.fps) || !Number.isFinite(f.p50)) {
      misses.push(id+' 未取得可用画面');
      continue;
    }
    if(f.fps<current.fpsBudget) misses.push(id+' 低于 '+current.fpsBudget+' 帧目标');
    if(p?.fps && f.fps < p.fps*0.85) regressions.push(id+' 帧率下降超过 15%');
    if(p?.file && Math.abs(f.p50-p.p50)>18) regressions.push(id+' 核对亮度变化');
  }
  if(previous?.loadMs && current.loadMs>previous.loadMs*1.5) regressions.push('检查加载时间');
  return {misses,regressions,errors:current.errors};
}
