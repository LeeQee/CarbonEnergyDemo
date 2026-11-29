import assert from 'node:assert/strict'
import {zones, run, balance, generate, corr} from './engine.mjs'
let checks=0
function check(flag,label){assert.ok(flag,label);console.log('PASS',label);checks++}
for(const zone of zones){
  const c=run(zone,'comp'), h=run(zone,'harmonic'), l=run(zone,'load')
  check(c.status==='建议复核' && c.points.some(p=>p.compensation==='反馈异常' && p.pf<0.9),zone.name+' 补偿反馈与偏差')
  check(h.status==='建议复核' && h.highThd===104 && h.longest>=4 && h.longest<=52,zone.name+' 谐波持续窗口')
  check(l.raw>0.9 && Math.abs(l.adjusted)<0.15 && l.status==='通过',zone.name+' 高负荷假相关')
  check(run(zone,'gap').missing===104 && run(zone,'gap').status==='计量待补',zone.name+' 缺测拦截')
  check(c.validationMae<0.03 && run(zone,'normal').status==='通过',zone.name+' 独立正常日期回放')
}
const r=generate(zones[0],'normal',1)[0]
check(Math.abs(balance(r).loss-(r.incoming-r.load/4))<1e-8,'同边界电量守恒')
check(balance({...r,incoming:1})===null && balance({...r,incoming:0})===null,'负损耗与零分母')
check(corr([1,1,1],[1,2,3])===null,'常量无相关系数')
console.log(checks+' 项通过')
