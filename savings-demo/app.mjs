import {generate,projects,scenarios} from './data.mjs';
import {assess,portfolio,reconcile,version} from './engine.mjs';
import {validate} from './validation.mjs';
import {review} from './review.mjs';

const el=id=>document.getElementById(id);
const fmt=(n,d=0)=>n.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
const percent=n=>fmt(n*100,2)+'%';
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const table=(head,rows)=>'<div class="scroll"><table><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+
  rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const key=(project,scenario)=>['metro-savings',version,project.id,scenario].join('/');
function load(id){
  const value=localStorage.getItem(id);
  return value?JSON.parse(value):{fixed:false,history:[]};
}
function save(id,entry){
  const state=load(id);
  if(entry.type==='补证')state.fixed=true;
  state.history.push(entry);
  localStorage.setItem(id,JSON.stringify(state));
}
function file(name,body,type){
  const url=URL.createObjectURL(new Blob([body],{type})),link=document.createElement('a');
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function csv(name,rows){
  const cols=Object.keys(rows[0]);
  const lines=[cols,...rows.map(row=>cols.map(c=>row[c]))];
  file(name,'\uFEFF'+lines.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n'),'text/csv;charset=utf-8');
}
el('project').innerHTML=projects.map(p=>'<option value="'+p.id+'">'+p.name+'</option>').join('');
el('scenario').innerHTML=Object.entries(scenarios).map(([id,s])=>'<option value="'+id+'">'+s+'</option>').join('');
let current, reports, data, selectedMonth=0;
const scenario=()=>el('scenario').value;
function recompute(){
  const sc=scenario();
  reports=projects.map(p=>{
    const raw=generate(p,sc),state=load(key(p,sc));
    const fixed=state.fixed?reconcile(p,raw.after,generate(p,'standard').after):{after:raw.after,replaced:0};
    if(p.id===el('project').value)data={...raw,used:fixed.after,replaced:fixed.replaced};
    return assess(p,raw.before,fixed.after);
  });
  current=reports.find(r=>r.project.id===el('project').value);
  const r=current;
  el('boundary').textContent=r.project.area+' · '+r.project.meter+' ｜ 年度净节能目标 '+fmt(r.project.target)+' kWh'+(data.replaced?' ｜ 已核对替换 '+data.replaced+' 条原始记录':'');
  el('result').hidden=!r.eligible;el('blocked').hidden=r.eligible;
  if(r.eligible)renderResult();
  else {
    el('blocked').innerHTML='<h2>暂缓核算</h2><p>'+esc(r.issue)+'</p><button id="fix">载入核对后的模拟分表并重算</button> <button id="badCsv">下载原始数据核查</button>';
    el('fix').onclick=()=>{
      const fixed=reconcile(r.project,data.after,generate(r.project,'standard').after);
      if(!fixed.replaced)return;
      save(key(r.project,sc),{type:'补证',created:new Date().toISOString(),note:'按日期核对原边界备份分表，替换 '+fixed.replaced+' 条记录。'});
      recompute();
    };
    el('badCsv').onclick=downloadRaw;
  }
  renderList();renderReview();
}
function renderResult(){
  const r=current,t=r.total;
  el('kpis').innerHTML=[['累计表观节电量',fmt(t.gross),'kWh · 去年同期减今年实测'],['净归因节能量',fmt(t.net),'kWh · 剥离三项外因'],
    ['净节能率',percent(r.rate),'净节能量 ÷ 校正基线'],['目标达成率',percent(r.attainment),'净节能量 ÷ 年度目标']]
    .map(([label,value,caption])=>'<div class="kpi"><label>'+label+'</label><b>'+value+'</b><small>'+caption+'</small></div>').join('');
  renderMonths();
  const parts=[['同期表观差额',t.gross],['气温贡献',t.weather],['客流贡献',t.passenger],['行车组织贡献',t.ops],['净归因节能量',t.net]];
  const max=Math.max(1,...parts.map(x=>Math.abs(x[1])));
  el('bridge').innerHTML=parts.map(([name,v])=>'<div class="bridgeRow"><span>'+name+'</span><span class="track"><i class="'+(v<0?'neg':'')+'" style="width:'+Math.abs(100*v/max)+'%"></i></span><b>'+fmt(v)+'</b></div>').join('');
  el('finding').textContent=r.conclusion+'。表观差额减去三项带正负号的贡献，得到净归因。外因贡献为正表示该因素本身减少了用电。';
  const m=r.model, b=m.beta;
  el('model').innerHTML='<p>旧设备每天用电 ≈ '+fmt(b[0],2)+' + '+fmt(b[1],2)+' × 高于 20°C 的度数 + '+fmt(b[2],2)+' × 千人客流 + '+fmt(b[3],2)+' × 百列次。各系数从改造前电量拟合。</p>'+
    '<p>训练截止 '+m.trainEnd+'（300 天），另留 '+m.testStart+' 至 '+m.testEnd+' 共 65 天检查。留出加权绝对百分比误差 '+percent(m.wape)+'，日均绝对误差 '+fmt(m.mae,2)+' kWh。</p>'+
    '<p>用去年同日电表读数作为起点，加上模型估算的今昔工况用电差，得到校正基线。全年净节能绝对值在 '+fmt(r.floor)+' kWh 以内时显示“成效未能分辨”（2 × 留出日均绝对误差 × 365，演示判定门槛）。</p>';
  potential();
}
function renderMonths(){
  const months=current.months,peak=Math.max(...months.flatMap(m=>[m.adjusted,m.actual]));
  el('bars').innerHTML=months.map((m,i)=>'<button class="barGroup" data-month="'+i+'" aria-pressed="'+(i===selectedMonth)+'" aria-label="'+m.month+' 月度明细" title="'+m.month+' 校正基线 '+fmt(m.adjusted)+' kWh，实测 '+fmt(m.actual)+' kWh"><span class="sticks"><i style="height:'+100*m.adjusted/peak+'%"></i><i style="height:'+100*m.actual/peak+'%"></i></span>'+Number(m.month.slice(-2))+'月</button>').join('');
  const m=months[selectedMonth];
  el('monthDetail').textContent=m.month+' ｜ 同期 '+fmt(m.reference/10000,2)+'、校正基线 '+fmt(m.adjusted/10000,2)+'、实测 '+fmt(m.actual/10000,2)+' 万 kWh。净节能 '+fmt(m.net)+' kWh。';
}
function potential(){
  if(!current?.eligible)return;
  const rate=Number(el('potentialRate').value),v=current.total.adjusted*rate/100;
  el('potential').textContent=rate+'% → 预计 '+fmt(v)+' kWh；本次核算 '+fmt(current.total.net)+' kWh。';
}
function renderList(){
  el('projects').innerHTML=table(['改造项目','分表','目标 kWh','净归因 kWh','评估结论','复核状态'],reports.map(r=>{
    const events=load(key(r.project,scenario())).history;
    return [r.project.name,r.project.meter,fmt(r.project.target),r.eligible?fmt(r.total.net):'—',r.conclusion??'暂缓核算',events.at(-1)?.type??'待核查'];
  }));
  const group=portfolio(reports);
  el('aggregate').textContent=group.count+' / '+reports.length+' 个项目具备核算条件。'+(group.total?
    '可核算项目合计净节能 '+fmt(group.total.net)+' kWh，加权净节能率 '+percent(group.rate)+'，目标达成率 '+percent(group.attainment)+'。':'合计暂不可用。');
}
function renderReview(){
  const r=current,sc=scenario(),id=key(r.project,sc),state=load(id),history=state.history;
  const last=history.at(-1);
  el('audit').innerHTML=(history.length?'<ol>'+history.map(e=>'<li><b>'+esc(e.type)+'</b> · '+esc(e.note)+' <small>'+esc(new Date(e.created).toLocaleString('zh-CN'))+'</small></li>').join('')+'</ol>':'')+
    (!r.eligible?'<p>请先核对日期、读数与电表边界，再进入复核。</p>':last?.type==='核算已复核'?
      '<p>本次核算已经复核，可导出包含逐月结果和复核依据的报告。</p><button id="report">下载核算报告 JSON</button>':
      '<label for="note">核查依据或补证说明</label><textarea id="note" maxlength="1200" rows="2" placeholder="记录核对的电表、日期、工况变化或附件编号"></textarea><button class="primary" id="accept">完成核算复核</button> <button id="return">退回补证</button> <span role="status" id="feedback"></span>');
  const commit=decision=>{
    try{
      if(load(id).history.length!==history.length){recompute();return;}
      const snap=review(r,sc,decision,el('note').value);
      save(id,{type:decision,note:snap.note,created:snap.created,report:snap});
      renderReview();renderList();
    }catch(e){el('feedback').textContent=e.message;}
  };
  if(el('accept')){el('accept').onclick=()=>commit('核算已复核');el('return').onclick=()=>commit('退回补证');}
  if(el('report'))el('report').onclick=()=>file(r.project.id+'-'+sc+'-核算报告.json',JSON.stringify({数据来源:'本地模拟',...last.report,
    history:history.map(({type,note,created})=>({type,note,created}))},null,2),'application/json');
}
function downloadRaw(){
  const label=(rows,period)=>rows.map(r=>({period,...r}));
  const rows=[...label(data.before,'基准期'),...label(data.after,'报告期原始')];
  if(data.replaced)rows.push(...label(data.used,'报告期补证后'));
  csv(current.project.id+'-'+scenario()+'-测点.csv',rows);
}
el('raw').onclick=downloadRaw;el('trace').onclick=()=>csv(current.project.id+'-'+scenario()+'-逐日归因.csv',current.rows);
el('potentialRate').oninput=potential;
el('bars').onclick=e=>{const b=e.target.closest('button');if(b){selectedMonth=Number(b.dataset.month);renderMonths();el('bars').children[selectedMonth].focus();}};
el('scenario').onchange=el('project').onchange=recompute;
el('run').onclick=()=>{
  const checks=validate();
  el('checks').innerHTML='<h3>'+checks.filter(c=>c.pass).length+' / '+checks.length+' 项通过</h3>'+table(['验收项','实算结果','结论'],checks.map(c=>[c.title,c.detail,c.pass?'通过':'失败']));
};
function route(){
  const page=['desk','guide','tests'].includes(location.hash.slice(1))?location.hash.slice(1):'desk';
  for(const p of ['desk','guide','tests'])el(p).hidden=p!==page;
  for(const link of document.querySelectorAll('nav a')){if(link.hash==='#'+page)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
}
for(const btn of document.querySelectorAll('[data-demo]'))btn.onclick=()=>{el('scenario').value=btn.dataset.demo;recompute();location.hash='desk';};
window.addEventListener('hashchange',route);
el('portal').hidden=!location.pathname.split('/').includes('savings-demo');
recompute();route();
