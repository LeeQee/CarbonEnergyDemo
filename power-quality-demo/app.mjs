import {zones,scenarios,run,generate,evaluate,balance} from './engine.mjs'
const $=id=>document.getElementById(id)
const fmt=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—'
const table=(head,rows)=>'<table><thead><tr>'+head.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
$('zone').innerHTML=zones.map((z,i)=>'<option value="'+i+'">'+z.name+'</option>').join('')
$('scene').innerHTML=Object.entries(scenarios).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
if(!location.pathname.includes('/power-quality-demo/')) $('portal').hidden=true
let result,raw,zone,scene,record,key
function draw(points){
 const c=$('scatter'),ctx=c.getContext('2d'),w=c.width,h=c.height
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#46665b';ctx.font='16px sans-serif'
 const xmax=Math.max(7,...points.map(p=>p.thdu)),ymax=Math.ceil(Math.max(4,...points.map(p=>p.rate)))
 for(let i=0;i<=4;i++){const y=h-40-i*(h-65)/4;ctx.fillText((ymax*i/4).toFixed(1),6,y+5);ctx.fillStyle='#dae5df';ctx.fillRect(43,y,w-68,1);ctx.fillStyle='#46665b'}
 for(let i=0;i<=6;i++)ctx.fillText((xmax*i/6).toFixed(1),39+i*(w-78)/6,h-19)
 ctx.fillText('线损率 %',4,16);ctx.fillText('THDu %',w-68,h-2)
 for(const p of points){ctx.beginPath();ctx.fillStyle=p.compensation==='正常'?'#00896d99':'#c7772c99';ctx.arc(44+p.thdu/xmax*(w-78),h-40-p.rate/ymax*(h-65),3.5,0,Math.PI*2);ctx.fill()}
}
function state(){
 $('note').value=record.note||''
 $('log').textContent=(record.log||[]).join(' → ') || '尚未复核'
 $('retest').disabled=!record.note || record.closed
 $('close').disabled=!record.passed || record.closed
 $('review').disabled=!!record.closed
 $('note').disabled=!!record.closed
 $('evidence').disabled=!record.closed
}
function save(){localStorage.setItem(key,JSON.stringify(record));state()}
function render(){
 zone=zones[Number($('zone').value)];scene=$('scene').value
 result=run(zone,scene);raw=generate(zone,scene,2,14)
 const metrics=[['有效时段损耗率',fmt(result.rate)+'%'],['损耗电量（有效时段）',fmt(result.loss,1)+' kWh'],['可用时段',result.points.length+' / '+raw.length],['判断',result.status]]
 $('metrics').innerHTML=metrics.map(([s,v])=>'<article><small>'+s+'</small><span class="kpi">'+v+'</span></article>').join('')
 $('regions').innerHTML=table(['线路 / 分区','计量边界','损耗率','平均真功率因数','THDu ≥ 4.5% 时段','结论'],zones.map(z=>{const r=run(z,scene);return [z.line+' · '+z.name,z.type,fmt(r.rate)+'%',fmt(r.avgPf,3),r.highThd,r.status]}))
 draw(result.points)
 const hints={comp:'核查补偿反馈异常时刻与功率因数下降是否同步。',harmonic:'核对 THDu、THDi 与同负荷损耗偏差的起止时刻。',load:'高负荷时谐波与损耗同时增长，扣除负荷基准后再判断。',gap:'下游读数缺失，先补齐同边界同时间段的计量。',normal:'可将正常回放作为误报对照。'}
 $('assessment').innerHTML='<p>THDu 与线损率的原始相关系数 <b>'+fmt(result.raw,3)+'</b>，与同负荷损耗偏差的相关系数 <b>'+fmt(result.adjusted,3)+'</b>。真功率因数与线损率的原始相关系数为 '+fmt(result.pfCorr,3)+'。</p><p>正常训练 '+result.history+' 个时段，独立正常回放平均绝对误差 '+fmt(result.validationMae,3)+' 个百分点。本次连续触发最长 '+result.longest+' 个时段。</p><p class="notice">'+hints[scene]+' 关联仅供排查。</p>'
 $('samples').innerHTML=table(['时间','负荷 kW','进口 kWh','出口 A','出口 B','损耗率 %','基准 %','PF','THDu %','THDi %','补偿反馈'],raw.map(r=>[r.stamp,fmt(r.load,0),fmt(r.incoming),fmt(r.feederA),fmt(r.feederB),fmt(balance(r)?.rate),fmt(result.baseline.get(r.load)),fmt(r.pf),fmt(r.thdu),fmt(r.thdi),r.compensation]))
 key='metro-pq-v1/'+zone.name+'/'+scene
 try{record=JSON.parse(localStorage.getItem(key))||{log:[]}}catch{record={log:[]}}
 state()
}
$('zone').onchange=$('scene').onchange=render
$('review').onclick=()=>{const note=$('note').value.trim();if(!note){$('log').textContent='请填写核查依据。';return}record.note=note;record.log.push('已复核');record.passed=false;save()}
$('retest').onclick=()=>{
 const next=$('next').value
 record.attempts ||= []
 const rows=generate(zone,next==='same'?scene:next,2,18+record.attempts.length*2)
 const r=evaluate(rows,result.baseline)
 record.passed=r.status==='通过'
 record.attempts.push({rows,status:r.status,rate:r.rate,valid:r.points.length})
 record.log.push(rows[0].stamp+' 起复测 · '+r.status+' · 损耗率 '+fmt(r.rate)+'% · 可用 '+r.points.length+'/192')
 save()
}
$('evidence').onclick=()=>{
 const report={zone:zone.name,scene,initial:{rows:raw,status:result.status},baseline:[...result.baseline],...record}
 const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download='供电损耗-复核证据.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(url),1000)
}
$('close').onclick=()=>{if(record.passed){record.closed=true;record.log.push('已归档');save()}}
$('csv').onclick=()=>{const cols=Object.keys(raw[0]);const s=[cols.join(','),...raw.map(r=>cols.map(k=>r[k]??'').join(','))].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+s],{type:'text/csv;charset=utf-8'}));a.download=zone.name+'-'+scene+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
render()
