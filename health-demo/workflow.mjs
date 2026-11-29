import {retest} from './model.mjs';
export function advance(record,action,note,context){
  const state=record?.state??'待核查';
  const required={inspect:'待核查',service:'待处置',repeat:'待复测'};
  if(required[action]!==state)throw Error('当前状态不能执行此操作');
  if(!note?.trim())throw Error('请填写核查或处置依据');
  let next=action==='inspect'?'待处置':'待复测',measurements=null;
  if(action==='repeat'){
    const {rows,bundle,asset,lastDay}=context;
    const prior=record.log.filter(e=>e.measurements).at(-1);
    const previousEnd=prior?.measurements.at(-1).day??lastDay;
    if(rows.length!==3||rows[0].day<=previousEnd||rows.some(r=>r.asset!==asset.id||r.type!==asset.type))
      throw Error('复测需要同一设备的后续三个日读数');
    next=retest(bundle,rows).pass?'已关闭':'待处置';
    measurements=rows;
  }
  return {state:next,log:[...(record?.log??[]),{time:new Date().toISOString(),action,note:note.trim(),next,measurements}]};
}
