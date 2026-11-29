import {types,lines,fleet,scenarios,histories,liveRows,followup} from './data.mjs';
import {train,predict,benchmark,releasable,publish,mean} from './model.mjs';
import {advance} from './workflow.mjs';
import {validate} from './validation.mjs';

const el=id=>document.getElementById(id);
const esc=v=>String(v??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fmt=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'—';
const table=(heads,rows)=>'<table><thead><tr>'+heads.map(v=>'<th>'+esc(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
function file(name,body,type){const url=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const json=(name,value)=>file(name,JSON.stringify(value,null,2),'application/json');
const badge=r=>'<span class="badge '+({'预警':'alert','关注':'warn','待核查':'unknown'}[r]??'')+'">'+esc(r)+'</span>';
const prefix='metro-health-1/';
const load=(k,def)=>JSON.parse(localStorage.getItem(prefix+k)??'null')??def;
const store=(k,v)=>localStorage.setItem(prefix+k,JSON.stringify(v));
const initial=train(histories(),'H1');
let deployments=load('lines',{}),candidate=load('candidate',null),assessment=candidate?benchmark(candidate,histories('test')):null;
let asset=fleet[0],rows=[],result,record,recordKey;
const modelFor=d=>deployments[d.line]??initial;
el('filter').innerHTML=['全部线路',...lines].map(l=>'<option>'+l+'</option>').join('');
el('scenario').innerHTML=Object.entries(scenarios).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
function dashboard(){
  const day=Number(el('day').value),scenario=el('scenario').value;
  const states=fleet.map(d=>{
    const data=liveRows(d,d===asset?scenario:'fleet',day);
    const p=predict(modelFor(d),data);
    if(d===asset){rows=data;result=p;}
    return {d,p};
  });
  const scores=states.map(s=>s.p.score).filter(Number.isFinite);
  el('kpis').innerHTML=[['线网设备','12 台'],['关注 / 预警',states.filter(s=>s.p.risk==='关注').length+' / '+states.filter(s=>s.p.risk==='预警').length+' 台'],
    ['平均健康度',fmt(mean(scores))+' 分'],['训练样本线路',initial.lineCount+' 条']].map(([label,value])=>'<div>'+label+'<b>'+value+'</b></div>').join('');
  const filtered=states.filter(s=>el('filter').value==='全部线路'||s.d.line===el('filter').value);
  el('devices').innerHTML='<table><thead><tr><th>设备 / 线路</th><th>类型</th><th>分数</th><th>寿命¹</th><th>风险</th></tr></thead><tbody>'+filtered.map(({d,p})=>
    '<tr class="'+(d===asset?'selected':'')+'"><td><button class="selectAsset" aria-pressed="'+(d===asset)+'" data-asset="'+d.id+'">'+d.id+'</button></td><td>'+types[d.type].name+'</td><td>'+fmt(p.score)+'</td><td>'+(p.rul===null?'—':p.rul+' 天')+'</td><td>'+badge(p.risk)+'</td></tr>').join('')+'</tbody></table><p class="hint">¹ 距模拟失效边界的估计。L1 / L2 / L3 对应三条模拟线路。情景只作用于选中设备。</p>';
  const model=modelFor(asset),meta=types[asset.type],r=rows.at(-1);
  el('identity').textContent=asset.line+' / 模拟站 '+asset.id.slice(1,2)+' / '+asset.id+' · 模型 '+model.version;
  el('name').textContent=meta.name+'健康详情';el('risk').innerHTML=badge(result.risk);
  el('score').textContent=result.score===null?'待核查':fmt(result.score)+' 分';el('remaining').textContent=result.rul===null?'暂不估计':result.rul+' 天';
  el('date').textContent=r.date;el('basis').textContent=result.reason+'。负载率 '+fmt(r.load)+'%，环境温度 '+fmt(r.ambient)+'°C，采集状态为'+r.quality+'。';
  el('evidence').innerHTML=table(['测点','当前实测','健康基准','劣化比例'],meta.signals.map((s,i)=>[s,fmt(r[i?'b':'a'],2),fmt(result.evidence?.refs?.[i],2),fmt(result.evidence?.levels?.[i],3)]));
  el('advice').textContent=result.risk==='待核查'?'先核对测点质量与两个信号的一致性，补齐证据后再评估设备。':result.risk==='正常'?'保持常规巡检，继续采集同工况数据。':meta.advice+' 记录核查结论，安排后续复测。';
  const typeModel=model.models[asset.type];
  el('formula').textContent=meta.signals.map((s,i)=>{const c=typeModel.channels[i];return s+' 的正常值 = '+fmt(c.beta[0],3)+' + '+fmt(c.beta[1],3)+' × 负载率 + '+fmt(c.beta[2],3)+' × 环境温度；终点典型偏离幅度 '+fmt(c.span,3);}).join('。')+
    '。各测点劣化比例 =（实测 − 正常值）÷ 终点幅度，两者取平均。单日健康度 = 100 − 50 × 劣化比例，限制在 0–100；看板取最近三日中位数。最近 21 天拟合日增量 '+fmt(result.slope,4)+'，由拟合直线推至比例 1，再扣除训练期典型偏差 '+typeModel.biasDays+' 天。';
  chart(model);
  recordKey=['ticket',asset.id,scenario==='fleet'?asset.profile:scenario,model.version].join('/');
  record=load(recordKey,null);workflow();
}
function chart(model){
  const months=new Map();
  rows.forEach((r,i)=>months.set(r.date.slice(0,7),i));
  const pts=[...months].map(([month,i])=>({month,score:predict(model,rows.slice(Math.max(0,i-20),i+1)).score}));
  const x=i=>35+570*i/11,y=v=>12+112*(100-v)/100;
  let path='',connected=false;
  for(const [i,p] of pts.entries()){
    if(p.score===null){connected=false;continue;}
    path+=(connected?' L':' M')+x(i)+' '+y(p.score);connected=true;
  }
  el('chart').innerHTML='<svg role="img" aria-label="逐月健康度，预警线60分" viewBox="0 0 634 156">'+[0,60,100].map(v=>'<line x1="35" x2="612" y1="'+y(v)+'" y2="'+y(v)+'" stroke="'+(v===60?'#bd7b3d':'#d9e4dd')+'" stroke-dasharray="'+(v===60?'5 4':'0')+'"/><text x="1" y="'+(y(v)+4)+'">'+v+'</text>').join('')+
    '<path d="'+path+'" fill="none" stroke="#00755a" stroke-width="3"/>'+pts.map((p,i)=>(p.score===null?'':'<circle cx="'+x(i)+'" cy="'+y(p.score)+'" r="3.7" fill="#00755a"><title>'+p.month+'　'+fmt(p.score)+' 分</title></circle>')+'<text text-anchor="middle" x="'+x(i)+'" y="148">'+p.month.slice(5)+'月</text>').join('')+'</svg>';
}
function workflow(){
  const box=el('work');
  if(rows.length!==365){box.textContent='当前为历史回放，拖到最新日可进入核查流程。';return;}
  if(result.risk==='正常'&&!record){box.textContent='当前设备运行正常，暂无需核查的预警。';return;}
  const state=record?.state??'待核查',log=record?.log??[];
  box.innerHTML='<p><b>'+esc(state)+'</b> · '+asset.id+' · '+modelFor(asset).version+'</p>'+
    (log.length?'<ol>'+log.map(e=>'<li>'+esc(e.next)+' · '+esc(e.note)+'<small>'+esc(new Date(e.time).toLocaleString('zh-CN'))+'</small>'+
      (e.measurements?'<div class="scroll">'+table(['复测日',...types[asset.type].signals,'质量'],e.measurements.map(r=>[r.date,r.a,r.b,r.quality]))+'</div>':'')+'</li>').join('')+'</ol>':'');
  if(state==='已关闭'){
    box.insertAdjacentHTML('beforeend','<button id="exportTicket">下载闭环记录 JSON</button>');
    el('exportTicket').onclick=()=>json(asset.id+'-闭环记录.json',{asset,scenario:el('scenario').value,model:modelFor(asset),prediction:result,...record});
    return;
  }
  const action={'待核查':'inspect','待处置':'service','待复测':'repeat'}[state];
  box.insertAdjacentHTML('beforeend',action==='repeat'?'<label>模拟复测工况 <select id="repair"><option value="no">问题仍在</option><option value="yes">恢复稳定</option></select></label>':
    '<label for="note">'+(action==='inspect'?'核查依据':'处置动作')+'</label><textarea id="note" rows="2" maxlength="1000"></textarea>');
  box.insertAdjacentHTML('beforeend',' <button class="primary" id="next">'+{inspect:'登记核查',service:'登记处置',repeat:'运行复测'}[action]+'</button> <span id="msg" role="status"></span>');
  el('next').onclick=()=>{
    const saved=load(recordKey,null);
    if(JSON.stringify(saved)!==JSON.stringify(record)){record=saved;workflow();return;}
    const attempt=log.filter(e=>e.measurements).length+1;
    try{
      const ctx={asset,bundle:modelFor(asset),lastDay:365,rows:action==='repeat'?followup(asset,365,attempt,el('repair').value==='yes'):[]};
      record=advance(record,action,el('note')?.value??'后续三日模拟测点复测',ctx);
      store(recordKey,record);workflow();
    }catch(e){el('msg').textContent=e.message;}
  };
}
function center(){
  el('versions').innerHTML=table(['线路','推理版本','训练设备数'],lines.map(l=>[l,(deployments[l]??initial).version,(deployments[l]??initial).unitCount]));
  if(!candidate){el('candidate').textContent='初始 H1 使用 48 台历史设备。增加同类样本后，可训练 H2 并查看独立回测。';el('release').innerHTML='';return;}
  const m=assessment;
  el('candidate').innerHTML='<h3>候选 H2 · '+(releasable(m)?'回测达标':'暂缓发布')+'</h3>'+table(['设备类型','历史设备','健康日记录','已观测终点'],Object.entries(candidate.models).map(([k,v])=>[types[k].name,v.units,v.healthy,v.ends]))+
    '<p>60 台独立设备，'+m.windows+' 个回放窗口。寿命平均绝对误差 <b>'+fmt(m.mae,2)+' 天</b>，可估覆盖 '+m.paired+' / '+m.known+'。30 天终点预警命中 '+m.tp+'，漏报 '+m.fn+'，误报 '+m.fp+'；召回率 '+fmt(100*m.recall)+'%，误报率 '+fmt(100*m.fp/m.negative)+'%（分母 '+m.negative+' 个已知阴性窗口）。</p>'+
    '<p class="hint">演示发布门槛为平均误差 ≤10 天、覆盖率与召回率均 ≥85%、误报率 ≤15%。工作台风险等级由当前分数判定，回测的 30 天事件预警由预计剩余天数判定。</p>'+
    '<button id="report">下载逐窗口回测结果</button>';
  el('report').onclick=()=>json('H2-回测.json',{candidate,assessment});
  el('release').innerHTML='<label>目标线路 <select id="target">'+lines.map(l=>'<option>'+l+'</option>').join('')+'</select></label> <button id="publish" class="primary">发布 H2</button> <button id="rollback">恢复 H1</button> <span id="notice" role="status"></span>';
  function update(restore){
    const line=el('target').value;
    deployments=load('lines',{});
    if(restore)deployments={...deployments,[line]:initial};
    else deployments=publish(deployments,line,candidate,assessment);
    store('lines',deployments);center();el('target').value=line;
    el('notice').textContent=line+' 当前使用 '+deployments[line].version;dashboard();
  }
  el('publish').disabled=!releasable(m);
  el('publish').onclick=()=>update(false);el('rollback').onclick=()=>update(true);
}
el('train').onclick=()=>{candidate=train(histories('train',2),'H2');assessment=benchmark(candidate,histories('test'));store('candidate',candidate);center();};
el('samples').onclick=()=>json('H2-历史训练设备.json',histories('train',2));
el('run').onclick=()=>{const results=validate();el('checks').innerHTML='<h3>'+results.filter(r=>r.pass).length+' / '+results.length+' 项通过</h3><div class="scroll">'+table(['验收项','实际结果','结论'],results.map(r=>[r.title,r.detail,r.pass?'通过':'失败']))+'</div>';};
el('devices').onclick=e=>{const b=e.target.closest('[data-asset]');if(b){asset=fleet.find(d=>d.id===b.dataset.asset);el('scenario').value='fleet';dashboard();}};
el('filter').onchange=()=>{if(el('filter').value!=='全部线路'&&asset.line!==el('filter').value){asset=fleet.find(d=>d.line===el('filter').value);el('scenario').value='fleet';}dashboard();};
el('scenario').onchange=dashboard;el('day').oninput=dashboard;
el('csv').onclick=()=>{const keys=Object.keys(rows[0]);file(asset.id+'-测点.csv','\uFEFF'+[keys,...rows.map(r=>keys.map(k=>r[k]))].map(v=>v.join(',')).join('\r\n'),'text/csv;charset=utf-8');};
function route(){
  const pages=['desk','center','guide','tests'],id=pages.includes(location.hash.slice(1))?location.hash.slice(1):'desk';
  for(const page of pages)el(page).hidden=page!==id;
  for(const a of document.querySelectorAll('nav a')){if(a.hash==='#'+id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
}
for(const btn of document.querySelectorAll('[data-case]'))btn.onclick=()=>{el('day').value=365;el('scenario').value=btn.dataset.case;dashboard();location.hash='desk';};
el('portal').hidden=!location.pathname.split('/').includes('health-demo');window.addEventListener('hashchange',route);center();dashboard();route();
