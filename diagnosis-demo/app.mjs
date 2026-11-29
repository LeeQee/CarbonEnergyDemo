import {cases,makeHistory,makeReplay} from './data.mjs';
import {analyze,rules,names,actions,median} from './engine.mjs';
import {advance} from './workflow.mjs';
import {validate} from './validation.mjs';

const el = id => document.getElementById(id);
const esc = v => String(v ?? '—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num = v => Number.isFinite(v) ? v.toFixed(1) : '—';
const pct = v => Number.isFinite(v) ? (v>0?'+':'')+num(v)+'%' : '—';
const table = (heads,rows) => '<table><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const history = makeHistory();
let selected=cases[0], replay, timer, frame, event, key, record;
const config = () => ({...rules,percent:Number(el('percent').value)});
function experiment(rows) {
  return rows.map((r,i)=>{
    if (i < 3) return r;
    if (el('variant').value==='logs') return {...r,source:null,permit:null};
    if (el('variant').value==='meter') return {...r,quality:'校验失败'};
    return r;
  });
}
function exportCsv(file,rows) {
  const columns=Object.keys(rows[0]);
  const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
  const csv=[columns,...rows.map(r=>columns.map(c=>r[c]))].map(line=>line.map(quote).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a'); a.href=url; a.download=file; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function draw() {
  if (!replay || el('desk').hidden) return;
  const canvas=el('chart'), w=canvas.clientWidth,h=canvas.clientHeight, dpr=window.devicePixelRatio||1;
  if (!w) return;
  canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
  const points=replay.points.slice(0,frame+1);
  const values=points.flatMap(p=>[p.row.kw,p.ref.adjusted]).filter(Number.isFinite);
  const lo=Math.floor((Math.min(...values)-6)/10)*10, hi=Math.ceil((Math.max(...values)+6)/10)*10;
  const left=48,right=w-17,top=24,bottom=h-27;
  const x=i=>left+(right-left)*i/11, y=v=>bottom-(bottom-top)*(v-lo)/(hi-lo);
  ctx.font='12px system-ui';ctx.fillStyle='#52665c';ctx.fillText('kW',5,14);
  for(let i=0;i<=4;i++){
    const v=lo+(hi-lo)*i/4, yy=y(v);ctx.fillText(v.toFixed(0),8,yy+4);
    ctx.strokeStyle='#d8e7df';ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(right,yy);ctx.stroke();
  }
  for (const i of [0,3,6,9,11]) ctx.fillText(replay.points[i].row.time,x(i)-17,h-6);
  function line(get,color,dash) {
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=2.5;ctx.setLineDash(dash);
    ctx.beginPath();let connected=false;
    points.forEach((p,i)=>{const v=get(p);if(!Number.isFinite(v)){connected=false;return;}
      if(connected)ctx.lineTo(x(i),y(v));else ctx.moveTo(x(i),y(v));connected=true;});
    ctx.stroke();ctx.setLineDash([]);
    const last=get(points.at(-1));if(Number.isFinite(last)){ctx.beginPath();ctx.arc(x(frame),y(last),3.5,0,2*Math.PI);ctx.fill();}
  }
  line(p=>p.ref.adjusted,'#008373',[6,4]);line(p=>p.row.kw,'#ce7515',[]);
}
function rebuild() {
  stop();
  replay=analyze(history,experiment(makeReplay(selected.id)),config());
  el('cases').innerHTML=cases.map(c=>'<button class="case" data-id="'+c.id+'" aria-pressed="'+(selected.id===c.id)+'"><b>'+c.title+'</b><small>'+c.subtitle+'</small></button>').join('');
  el('cursor').value=11;
  render();
}
function render() {
  frame=Number(el('cursor').value);
  const p=replay.points[frame], r=p.row, ref=p.ref;
  event=replay.events.find(e=>e.opened<=frame && (e.recovered??Infinity)>frame && (e.superseded??Infinity)>frame);
  const pending=['energy','quality','data'].includes(p.kind)&&!event;
  const code=pending?'watch':p.code;
  el('asset').textContent=r.asset+' · '+r.mode+' · '+r.stamp.slice(0,10);
  el('title').textContent=selected.title;
  el('tag').textContent=(event && ['equipment','manual','strategy'].includes(code)?'疑似':'')+names[code];
  el('tag').classList.toggle('alert',!!event);
  el('metrics').innerHTML=[['实测功率',num(r.kw),'kW'],['同期基准',num(ref.same),'kW'],['工况基准',num(ref.adjusted),'kW'],['工况偏差',pct(p.adjusted),'']].map(([label,v,u],i)=>
    '<div class="metric"><span>'+label+'</span><b>'+(i===3?'<em>'+v+'</em>':v)+' <small>'+u+'</small></b></div>').join('');
  el('time').textContent=r.time+' · '+(frame+1)+'/12';
  el('reason').textContent=p.evidence;
  el('trigger').textContent=event?'事件开始于 '+replay.points[event.first].row.time+'。从 '+replay.points[event.opened].row.time+' 开始的第三个 15 分钟时段结束后触发，连续读数合并为一条。':
    (pending?'本时段满足单点条件，尚未连续触发。':'当前未产生待处理事件。');
  el('action').textContent=actions[code];
  const trace = p.row.asset==='C-01' ? '按温度 ±2°C、客流 ±200 人、冷量 ±50 kW 再筛选。' : '此回路按夜间基础照明计划比较。';
  el('baseline').innerHTML='<p>同设备、同模式、同日型、同一时刻筛得 '+ref.pool.length+' 条有效历史，功率中位数 '+num(ref.same)+' kW。'+trace+'可比样本 '+ref.samples.length+' 条，中位数 '+num(ref.adjusted)+' kW。</p>'+
    '<p>纵向偏差 =（实测 − 同期基准）÷ 同期基准 = <b>'+pct(p.longitudinal)+'</b>。工况偏差使用校正后的基准，为 <b>'+pct(p.adjusted)+'</b>。'+(p.kind==='quality'?'当前电表读数仅供排查。':'')+'</p>'+
    '<p>当前温度 '+num(r.temp)+'°C、客流 '+r.passengers+' 人/15分钟；同期中位数 '+num(median(ref.pool.map(h=>h.temp)))+'°C、'+num(median(ref.pool.map(h=>h.passengers)))+' 人/15分钟。</p>'+
    '<div class="scroll">'+table(['匹配历史（前5条）','气温 °C','客流','冷量 kW','功率 kW'],ref.samples.slice(0,5).map(h=>[h.stamp.replace('T',' '),num(h.temp),h.passengers,num(h.cooling),num(h.kw)]))+'</div>'+
    (ref.samples.length?'<button id="samples">下载全部匹配样本</button>':'');
  if(el('samples'))el('samples').onclick=()=>exportCsv('baseline-samples.csv',ref.samples);
  el('telemetry').innerHTML=table(['时段开始','实测 kW','工况基准','纵向偏差','工况偏差','冷量 kW','计划/指令/反馈','来源','作业许可','表计质量'],replay.points.slice(0,frame+1).map(({row,ref,adjusted,longitudinal})=>[
    row.time,num(row.kw),num(ref.adjusted),pct(longitudinal),pct(adjusted),num(row.cooling),[row.planned,row.commanded,row.running].join('/'),row.source,row.permit===null?'未知':row.permit?'有':'无',row.quality]));
  key=event?['metro-diagnosis-v1',selected.id,event.id,config().percent,el('variant').value].join('|'):null;
  try {record=key?JSON.parse(localStorage.getItem(key)):null;} catch {record=null;}
  workflow();draw();
}
function workflow() {
  const box=el('workflow');
  if (!event) {box.textContent='出现待处理事件后，可在这里登记核查、处置并复测。';return;}
  const status=record?.status??'待核查', logs=record?.log??[];
  const logHtml=logs.map(l=>'<li><b>'+esc(l.status)+'</b> · '+esc(l.finding||l.note)+(l.finding?' · '+esc(l.note):'')+
    ' <small>'+esc(new Date(l.clock).toLocaleString('zh-CN'))+'</small>'+
    (l.measurements?.length?'<div class="scroll">'+table(['次日复测','实测 kW','基准 kW','偏差','读数状态'],l.measurements.map(m=>[m.stamp,num(m.kw),num(m.base),pct(m.deviation),names[m.conclusion]]))+'</div>':'')+'</li>').join('');
  box.innerHTML='<p><b>'+status+'</b> · '+esc(event.id)+'</p>'+(logs.length?'<ol>'+logHtml+'</ol>':'');
  if(status==='已关闭'){
    box.insertAdjacentHTML('beforeend','<button id="exportTicket">下载闭环记录 JSON</button>');
    el('exportTicket').onclick=()=>{
      const report={caseId:selected.id,event,config:config(),...record};
      const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download=selected.id+'-闭环记录.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    return;
  }
  const step={'待核查':'review','待处置':'treat','待复测':'verify'}[status];
  if(step==='review')box.insertAdjacentHTML('beforeend','<label>人工核查结论 <select id="finding">'+Object.keys(names).filter(k=>['equipment','strategy','manual','meter','missing','unknown','permit','normal','weather'].includes(k)).map(k=>'<option '+(k===replay.points[frame].code?'selected':'')+'>'+names[k]+'</option>').join('')+'</select></label>');
  if(step==='verify')box.insertAdjacentHTML('beforeend','<label>模拟次日现场状态 <select id="after"><option value="unchanged">问题仍在</option><option value="restored">已恢复</option></select></label>');
  if(step!=='verify')box.insertAdjacentHTML('beforeend','<label for="note">'+(step==='review'?'现场核查依据':'实际处置动作')+'</label><textarea id="note" rows="2" maxlength="1000" required></textarea>');
  box.insertAdjacentHTML('beforeend','<button class="primary" id="advance">'+({review:'登记核查',treat:'登记处置',verify:'运行复测'})[step]+'</button> <span role="status" id="feedback"></span>');
  el('advance').onclick=()=>{
    const detail={note:el('note')?.value??'次日模拟测点复测',finding:el('finding')?.value,config:config()};
    if(step==='verify'){
      detail.history=history;
      const after=el('after').value;
      const attempt=1+logs.filter(l=>l.step==='verify').length;
      const next=makeReplay(selected.id,after,attempt);
      detail.rows=after==='restored'?next:experiment(next);
    }
    try {
      const saved=JSON.parse(localStorage.getItem(key));
      if(JSON.stringify(saved)!==JSON.stringify(record)){record=saved;workflow();return;}
      const next=advance(record,step,detail);
      localStorage.setItem(key,JSON.stringify(next));record=next;workflow();
    } catch(e){el('feedback').textContent=e.message;}
  };
}
function stop(){clearInterval(timer);timer=null;el('play').textContent='从头回放';}
el('play').onclick=()=>{
  if(timer){stop();return;}
  el('cursor').value=0;render();el('play').textContent='暂停';
  timer=setInterval(()=>{el('cursor').value=Number(el('cursor').value)+1;render();if(frame===11)stop();},700);
};
el('cursor').oninput=()=>{stop();render();};
el('cases').onclick=e=>{const btn=e.target.closest('button');if(!btn)return;selected=cases.find(c=>c.id===btn.dataset.id);
  el('percent').value='20';el('variant').value='original';rebuild();};
el('variant').onchange=el('percent').onchange=rebuild;
el('history').onclick=()=>exportCsv('normal-history.csv',history);
el('export').onclick=()=>exportCsv(selected.id+'.csv',replay.points.map(p=>({...p.row,same:p.ref.same,adjustedBase:p.ref.adjusted,adjustedPercent:p.adjusted,candidate:names[p.code]})));
el('run').onclick=()=>{
  const results=validate();el('report').innerHTML='<h3>'+results.filter(r=>r.pass).length+' / '+results.length+' 项通过</h3><div class="scroll">'+
    table(['验收用例','预期','实际','结果'],results.map(r=>[r.title,r.expected,r.actual,r.pass?'通过':'失败']))+'</div>';
};
function tab(){
  const id=['desk','guide','tests'].includes(location.hash.slice(1))?location.hash.slice(1):'desk';
  for(const name of ['desk','guide','tests'])el(name).hidden=id!==name;
  for(const link of document.querySelectorAll('nav a')){if(link.hash==='#'+id)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
  stop();draw();
}
if(!location.pathname.split('/').filter(Boolean).includes('diagnosis-demo'))el('home').hidden=true;
window.addEventListener('hashchange',tab);new ResizeObserver(draw).observe(el('chart'));rebuild();tab();
