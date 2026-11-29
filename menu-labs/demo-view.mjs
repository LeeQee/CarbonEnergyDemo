import * as model from './model.mjs'
import {cases} from './common/rules.mjs'

const samples=cases(model)
const byId=id=>document.getElementById(id)
const element=(tag,text)=>{
  const node=document.createElement(tag)
  node.textContent=String(text)
  return node
}
function display(value){
  return typeof value==='boolean'?(value?'是':'否'):String(value)
}
function showField(key,value){
  const block=document.createElement('section')
  block.append(element('h3',key))
  if(!Array.isArray(value)){
    block.append(element('p',display(value)))
    return block
  }
  if(typeof value[0]!=='object'){
    block.append(element('p',value.map(display).join(' → ')))
    return block
  }
  const table=document.createElement('table'), head=table.createTHead().insertRow()
  const columns=Object.keys(value[0])
  for(const field of columns) head.append(element('th',field))
  const body=table.createTBody()
  for(const record of value){
    const row=body.insertRow()
    for(const field of columns) row.insertCell().textContent=display(record[field])
  }
  const wrap=document.createElement('div')
  wrap.className='scroll';wrap.append(table);block.append(wrap)
  return block
}
const selector=byId('scenario')
for(const [i,sample] of samples.entries())selector.add(new Option(sample.name,String(i)))
const requested=Number(new URLSearchParams(location.search).get('case'))
selector.selectedIndex=samples[requested]?requested:0
function render(){
  const sample=samples[selector.selectedIndex]
  byId('verdict').textContent=sample.actual.status
  byId('facts').replaceChildren(...Object.entries(sample.actual.facts).map(([key,value])=>{
    const card=document.createElement('article')
    card.append(element('small',key),element('strong',value))
    return card
  }))
  byId('inputs').replaceChildren(...Object.entries(sample.input).map(([key,value])=>showField(key,value)))
  byId('practice').href='validation.html?case='+selector.selectedIndex
}
selector.onchange=render
render()
