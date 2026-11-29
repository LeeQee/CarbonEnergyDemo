// Fit daily electricity to a constant, cooling degrees, passenger count and train count.
export const factors=['气温','客流','行车组织'];
export const features=r=>[Math.max(0,r.temp-20),r.passengers/1000,r.trains/100];
export const sum=a=>a.reduce((s,x)=>s+x,0);
const dot=(a,b)=>sum(a.map((x,i)=>x*b[i]));
export const valid=r=>r && r.quality==='有效' && [r.kwh,r.temp,r.passengers,r.trains].every(Number.isFinite)
  && r.kwh>=0 && r.passengers>=0 && r.trains>=0;
export const predict=(model,r)=>model.beta[0]+dot(model.beta.slice(1),features(r));

export function fit(before) {
  if(before.length!==365 || before.some((r,i)=>!valid(r) || r.meter!==before[0].meter || (i && r.date<=before[i-1].date)))
    throw Error('基准期需有按日期排序的 365 条同边界有效日记录');
  const train=before.slice(0,300), hold=before.slice(300);
  const x=train.map(r=>[1,...features(r)]), y=train.map(r=>r.kwh);
  // Modified Gram-Schmidt QR. Reject collinear inputs instead of returning unstable coefficients.
  const q=[], upper=Array.from({length:4},()=>Array(4).fill(0));
  for(let j=0;j<4;j++){
    let v=x.map(row=>row[j]);
    for(let k=0;k<j;k++){upper[k][j]=dot(q[k],v);v=v.map((n,i)=>n-upper[k][j]*q[k][i]);}
    upper[j][j]=Math.sqrt(dot(v,v));
    if(upper[j][j]<1e-7) throw Error('基准期因素缺少独立变化，无法拆分贡献');
    q.push(v.map(n=>n/upper[j][j]));
  }
  const beta=Array(4).fill(0);
  for(let j=3;j>=0;j--) beta[j]=(dot(q[j],y)-dot(upper[j],beta))/upper[j][j];
  const residuals=hold.map(r=>Math.abs(predict({beta},r)-r.kwh));
  const wape=sum(hold.map(r=>r.kwh))>0 ? sum(residuals)/sum(hold.map(r=>r.kwh)):Infinity;
  return {beta,trainDays:train.length,testDays:hold.length,mae:sum(residuals)/hold.length,wape,
    trainEnd:train.at(-1).date,testStart:hold[0].date,testEnd:hold.at(-1).date};
}
