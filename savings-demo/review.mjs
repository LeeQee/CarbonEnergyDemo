import {version} from './engine.mjs';
export function review(report,scenario,decision,note) {
  if(!report.eligible)throw Error('当前资料不足，请先补证再核算');
  if(!['核算已复核','退回补证'].includes(decision))throw Error('未知复核动作');
  if(!note?.trim())throw Error('请填写核查证据或退回原因');
  return {version,created:new Date().toISOString(),scenario,decision,note:note.trim(),
    project:report.project,period:[report.rows[0].date,report.rows.at(-1).date],model:report.model,
    totals:report.total,rate:report.rate,attainment:report.attainment,conclusion:report.conclusion,
    noiseThresholdKwh:report.floor,months:report.months};
}
