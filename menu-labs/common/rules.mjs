export const total = values => values.reduce((a,b)=>a+b,0)
export const average = values => total(values)/values.length
export const round = (value,places=2)=>Number(value.toFixed(places))
export const check = (condition,message)=>{if(!condition)throw new RangeError(message)}
function validate(value,example,field){
 if(Array.isArray(example)){
   check(Array.isArray(value) && value.length>0,field+'需提供至少一笔记录')
   value.forEach((item,index)=>validate(item,example[0],field+'['+index+']'))
 }else if(example!==null && typeof example==='object'){
   check(value && typeof value==='object' && !Array.isArray(value),field+'需提供记录')
   for(const [key,child] of Object.entries(example)) validate(value[key],child,key)
 }else if(typeof example==='number'){
   check(Number.isFinite(value) && value>=0,field+'需为非负有效数值')
 }else{
   check(typeof value===typeof example && (typeof value!=='string'||value.trim()),field+'缺失或类型错误')
 }
}
export function run(model,input){
 try{
   validate(input,model.spec.base,'输入')
   const result=model.calculate(input,{total,average,round,check})
   for(const v of Object.values(result.facts))check(typeof v!=='number'||Number.isFinite(v),'结果缺少可用分母')
   return result
 }catch(error){if(!(error instanceof RangeError))throw error;return {status:'资料不足',facts:{原因:error.message}}}
}
export function inputFor(spec,fixture){return structuredClone({...spec.base,...fixture.patch})}
export function cases(model){
 const fixtures=model.spec.cases.map(f=>({...f,input:inputFor(model.spec,f)}))
 const key=Object.keys(model.spec.base)[0]
 const incomplete=structuredClone(model.spec.base);delete incomplete[key]
 fixtures.push({name:'缺少必要字段 '+key,input:incomplete,status:'资料不足',facts:{}})
 return fixtures.map(f=>{
   const actual=run(model,f.input)
   const passed=actual.status===f.status && Object.entries(f.facts).every(([k,v])=>Object.is(v,actual.facts[k]))
   return {...f,actual,passed}
 })
}
