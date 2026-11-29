import {zones, scenarios, run} from './engine.mjs'
for(const zone of zones) for(const [key,name] of Object.entries(scenarios)){
 const r=run(zone,key)
 console.log(zone.name,name,r.status,'损耗率',r.rate?.toFixed(3)+'%','排除',r.missing,'THDu 原始 r',r.raw?.toFixed(3),'对基准偏差 r',r.adjusted?.toFixed(3))
}
