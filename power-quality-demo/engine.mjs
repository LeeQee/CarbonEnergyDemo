export const zones = [
  {name:'罗湖主变电所', type:'主变', line:'1号线', scale:1},
  {name:'田贝牵引变电所', type:'牵变交流进线段', line:'3号线', scale:1.25},
  {name:'11号线中压环网', type:'中压环网', line:'11号线', scale:0.85}
]
export const scenarios = {comp:'无功补偿反馈异常', harmonic:'谐波伴随损耗升高', load:'高负荷共同变化', gap:'下游计量缺失', normal:'正常对照'}
const sum = xs => xs.reduce((a,b)=>a+b,0)
const mean = xs => sum(xs)/xs.length
export function corr(a,b) {
  if(a.length<3 || a.length!==b.length) return null
  const meanA=mean(a), meanB=mean(b)
  const x=a.map(v=>v-meanA), y=b.map(v=>v-meanB)
  const denom=Math.sqrt(sum(x.map(v=>v*v))*sum(y.map(v=>v*v)))
  return denom ? sum(x.map((v,i)=>v*y[i]))/denom : null
}
export function generate(zone, scene, days, start=0) {
  const rows=[]
  for(let day=start;day<start+days;day++) for(let q=0;q<96;q++) {
    const t=day*96+q, band=q%12, load=(520+band*65)*zone.scale
    const active=q>=24 && q<76, bad=active && scene==='comp', harmonic=active && scene==='harmonic'
    const disturbance=0.5+0.5*Math.sin(t*0.61)
    const dpf=bad ? 0.75-0.06*disturbance : 0.97
    const thdi=harmonic ? 46+12*disturbance : 6+1.2*Math.cos(t*0.8)
    const thdu=harmonic ? 5.4+disturbance : scene==='load' ? 1.3+band*0.31+0.13*Math.sin(t) : 2.2+0.45*Math.sin(t)
    const pf=dpf/Math.sqrt(1+(thdi/100)**2)
    const lossKw=1.5+0.000022*load**2/(zone.scale*pf**2)+0.1*Math.sin(t*0.94)
    const stamp=new Date(Date.UTC(2026,9,1+day,0,q*15)).toISOString().slice(0,16).replace('T',' ')
    rows.push({stamp, band, load, incoming:(load+lossKw)/4, feederA:load*0.6/4,
      feederB:scene==='gap' && active ? null : load*0.4/4, pf, thdi, thdu, compensation:bad?'反馈异常':'正常'})
  }
  return rows
}
export function balance(r) {
  if(![r.incoming,r.feederA,r.feederB,r.load,r.thdu,r.pf].every(Number.isFinite) || r.incoming<=0 || r.feederA<0 || r.feederB<0 || r.pf<=0 || r.pf>1) return null
  const loss=r.incoming-r.feederA-r.feederB
  return loss<0 ? null : {loss,rate:100*loss/r.incoming}
}
export function train(rows) {
  const buckets=new Map()
  for(const r of rows) {
    const metered=balance(r)
    if(!metered) continue
    if(!buckets.has(r.load)) buckets.set(r.load,[])
    buckets.get(r.load).push(metered.rate)
  }
  return new Map([...buckets].map(([load,values])=>[load,mean(values)]))
}
export function evaluate(rows, baseline) {
  const points=[]
  let consecutive=0, longest=0, hazardCount=0
  for(const r of rows) {
    const metered=balance(r), expected=baseline.get(r.load)
    if(!metered || !Number.isFinite(expected)) {consecutive=0;continue}
    const excess=metered.rate-expected
    const risk=excess>0.30 && (r.pf<0.9 || r.thdu>=4.5)
    consecutive=risk ? consecutive+1 : 0
    longest=Math.max(longest,consecutive)
    if(risk) hazardCount++
    points.push({...r,...metered,expected,excess})
  }
  const rate=points.map(r=>r.rate), thd=points.map(r=>r.thdu), pf=points.map(r=>r.pf)
  const totalIn=sum(points.map(r=>r.incoming)), loss=sum(points.map(r=>r.loss))
  const valid=points.length>0 && points.length>=rows.length*0.95
  const status=!valid?'计量待补':longest>=4?'建议复核':'通过'
  return {status,points,missing:rows.length-points.length,rate:totalIn?100*loss/totalIn:null,loss,
    raw:corr(thd,rate), adjusted:corr(thd,points.map(r=>r.excess)), pfCorr:corr(pf,rate),
    avgPf:points.length?mean(pf):null,highThd:thd.filter(x=>x>=4.5).length,hazardCount,longest}
}
export function run(zone=zones[0],scene='comp') {
  const history=generate(zone,'normal',14), baseline=train(history)
  const result=evaluate(generate(zone,scene,2,14),baseline)
  const holdout=evaluate(generate(zone,'normal',2,16),baseline)
  return {...result,history:history.length,validationMae:mean(holdout.points.map(p=>Math.abs(p.excess))),baseline}
}
