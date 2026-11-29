import {retest} from './engine.mjs';

export function advance(record, step, detail, clock = new Date().toISOString()) {
  const previous = record?.status ?? '待核查';
  const next = {review:['待核查','待处置'], treat:['待处置','待复测'], verify:['待复测','已关闭']}[step];
  if (!next || previous !== next[0]) throw Error('请先完成上一步');
  if (!detail.note?.trim()) throw Error('请填写核查依据或处置记录');
  if (step === 'review' && !detail.finding?.trim()) throw Error('请选择核查结论');
  let status = next[1], measurements = [];
  if (step === 'verify') {
    const result = retest(detail.history,detail.rows,detail.config);
    status = result.passed ? '已关闭' : '待处置';
    measurements = result.points.map(p => ({stamp:p.row.stamp,kw:p.row.kw,base:p.ref.adjusted,
      deviation:p.adjusted, quality:p.row.quality, conclusion:p.code}));
  }
  return {status, log:[...(record?.log ?? []), {clock,step,status,note:detail.note.trim(),
    finding:detail.finding ?? '',measurements}]};
}
