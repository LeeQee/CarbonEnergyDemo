/* 负荷预测与建议 · 四个可独立打开的业务页面。 */
(() => {
  "use strict";
  const F = PeakForecast, E = EUI, esc = APP.esc;
  const params = new URLSearchParams(location.search);
  const pages = {
    monitor:["monitor-load","负荷预测监测"], events:["peak-events","越限预警与削峰处置"],
    plans:["peak-plans","削峰规则与作业计划"], models:["forecast-models","预测效果与模型管理"]
  };
  const page = Object.hasOwn(pages,params.get("page")) ? params.get("page") : "monitor";
  const objects = ["车辆段进线 P01","线网","1号线","典型车站","通风空调系统"];
  const factors = [1,85,12,0.72,0.28];
  const scenarios = ["常态","节假日大客流","新线开通","极端气象","检修停运"];
  const multipliers = [1,1.09,0.85,1.12,0.82];
  const assumptions = ["原定洗车作业已计入预测","客流与列次增加","按相似线路试运行水平估算","持续高温，环控用电上升","部分设备停运"];
  const view = {period:"未来1小时", object:0, scene:0, tab:"监测点与限值", run:Number(params.get("run")) || 0, modelTab:"预测对账", lead:"all"};
  let s = F.read();
  const num = n => Number(n).toLocaleString("zh-CN");
  const url = (page,run) => "bigdata.html?page="+page+(run ? "&run="+run : "");
  const link = (page,label,run) => '<a class="btn btn-sm" href="'+url(page,run)+'">'+esc(label)+'</a>';
  const badge = (label,kind="normal") => '<span class="pf-badge '+kind+'">'+esc(label)+'</span>';
  function panel(title,body,action="") {
    return '<section class="panel pf-panel"><div class="panel-head"><h3>'+esc(title)+'</h3>'+action+'</div><div class="panel-body">'+body+'</div></section>';
  }
  function table(headers,rows) {
    return '<div class="table-wrap"><table class="table"><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+
      rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
  }
  function metrics(items) {
    return '<div class="pf-metrics">'+items.map(([label,value,sub])=>'<div><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong><span>'+esc(sub)+'</span></div>').join("")+'</div>';
  }
  function options(items,current) {
    return items.map(([v,l])=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?" selected":"")+'>'+esc(l)+'</option>').join("");
  }
  function select(label,id,items,value) {
    return '<label>'+esc(label)+'<select class="select" id="'+id+'" name="'+id+'">'+options(items,value)+'</select></label>';
  }
  function input(label,name,value,type="text",attrs="required") {
    return '<label>'+esc(label)+'<input class="input" name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
  }
  const button = (id,label,primary=false) => '<button type="button" class="btn '+(primary?"btn-primary":"")+'" data-action="'+id+'">'+esc(label)+'</button>';
  const pairs = xs => xs.map((v,i)=>[i,v]);
  function tabs(names,current,key) {
    return '<div class="chips pf-tabs">'+names.map(v=>'<button class="chip '+(v===current?"on":"")+'" data-view="'+key+'" value="'+esc(v)+'">'+esc(v)+'</button>').join("")+'</div>';
  }
  function plot(labels,series,onRisk) {
    if (!window.echarts) {
      document.querySelector("#pf-chart").innerHTML=table(["时段",...series.map(x=>x.name)],labels.map((t,i)=>[t,...series.map(x=>x.data[i] == null ? "—" : num(x.data[i]))]));
      return;
    }
    const chart=E.chart(document.querySelector("#pf-chart"),{
      tooltip:{trigger:"axis"}, legend:{bottom:0}, grid:{left:68,right:24,top:30,bottom:52},
      xAxis:{type:"category",data:labels,boundaryGap:false}, yAxis:{type:"value",name:"kW",scale:true},
      series:series.map((x,i)=>({...x,type:"line",symbolSize:7,lineStyle:{width:2,type:x.name==="负荷上限"?"dashed":"solid"},itemStyle:{color:["#047857","#cf7931","#3684b3"][i]}}))
    });
    if(onRisk)chart.on("click",p=>{if(p.seriesIndex===0 && series[0].data[p.dataIndex]>series[1].data[p.dataIndex])onRisk();});
  }
  function monitor(run) {
    const scoped = view.object===0 && view.scene===0 && view.period==="未来1小时";
    const short = view.period==="未来1小时";
    const scale = factors[view.object]*multipliers[view.scene];
    const peak = Math.max(...run.forecast);
    const weekly = [1,.97,1.04,1.02,.98,.91,.94], monthly=[1,.96,.92,.98,1.03,1.08,1.14,1.13,1.07,1.01,.96,.98];
    const profile = view.period==="未来7天" ? weekly : monthly;
    const dateLabel = (i) => {
      const d=new Date(Date.UTC(2026,10,28+i));
      return (d.getUTCMonth()+1)+"/"+d.getUTCDate();
    };
    const labels = short ? F.slots.slice(0,4) : profile.map((_,i)=>view.period==="未来7天"?dateLabel(i):new Date(Date.UTC(2026,11+i,1)).toISOString().slice(0,7));
    const values = (short ? run.forecast : profile.map(v=>peak*v)).map(v=>Math.round(v*scale));
    const limit = Math.round(run.config.limit*factors[view.object]);
    const peakIndex=values.indexOf(Math.max(...values));
    const diff=Math.max(0,values[peakIndex]-limit);
    const content = '<div class="pf-filter">'+select("预测对象","object",pairs(objects),view.object)+select("预测场景","scene",pairs(scenarios),view.scene)+tabs(["未来1小时","未来7天","未来12个月"],view.period,"period")+'</div>'+
      metrics([[short?"预测峰值":"最高预测峰值",num(values[peakIndex])+" kW",short?F.interval(peakIndex):labels[peakIndex]],["负荷上限",num(limit)+" kW",scoped?"15 分钟平均功率":"示例对象容量"],["最大超限幅度",num(diff)+" kW",diff?"高于上限":"在上限以内"],["起报时间","17:00",F.date+" · "+run.version]])+
      panel(short?"分时负荷预测":view.period==="未来7天"?"逐日峰值预测":"逐月峰值预测",'<div id="pf-chart" class="chart-box"></div>',badge(scoped?"监测点预测":"场景试算","neutral"))+
      panel(scoped?"监测点预警":"试算条件",scoped?
        '<div class="pf-callout"><div><strong>'+esc(F.point)+'</strong><p>'+(diff?F.interval(peakIndex)+" 预计超限 "+num(diff)+" kW · "+esc(run.status):"四个时段均未超过限值")+'</p></div>'+link("events","查看预警与处置",run.number)+'</div>':
        '<p>'+esc(objects[view.object]+" · "+scenarios[view.scene]+" · "+assumptions[view.scene])+'。按示例对象与工况系数试算。</p>');
    return {content,draw:()=>{const series=[{name:"预测负荷",data:values},{name:"负荷上限",data:labels.map(()=>limit)}];if(scoped && run.actual)series.push({name:"实测负荷",data:run.actual});plot(labels,series,scoped?()=>{location.href=url("events",run.number);}:null);}};
  }
  function configPage() {
    const c=s.config;
    const slots=pairs(F.slots);
    const checks=(name,value,yes,no)=>select(name==="allowed"?"批准状态":"当天安排",name,[[1,yes],[0,no]],Number(value));
    let fields;
    if(view.tab==="监测点与限值") fields=input("监测点", "point",F.point,"text","readonly")+input("适用窗口","window","17:00–18:00 · 15 分钟","text","readonly")+input("平均负荷上限（kW）","limit",c.limit,"number",'required min="1" max="100000"');
    else if(view.tab==="可调作业规则") fields=checks("allowed",c.allowed,"已批准","停用")+input("适用作业","jobType","车辆段洗车","text","readonly")+
      select("最早移入时间","earliest",slots.slice(0,4),c.earliest)+select("最晚完成时间","end",slots.slice(1),c.end)+select("最长延期","delay",[[1,"15 分钟"],[2,"30 分钟"],[3,"45 分钟"]],c.delay)+input("责任人","owner",c.owner,"text",'required maxlength="32"');
    else fields=checks("planned",c.planned,"已排定","无当日计划")+input("计划日期","date",F.date,"text","readonly")+input("作业名称","job",c.job,"text",'required maxlength="40"')+
      select("原定开始","start",slots.slice(0,4),c.start)+select("持续时间","duration",[[1,"15 分钟"],[2,"30 分钟"]],c.duration)+input("典型平均负荷（kW）","power",c.power,"number",'required min="1" max="5000"');
    return {content:tabs(["监测点与限值","可调作业规则","当天作业计划"],view.tab,"tab")+
      panel(view.tab,(view.tab==="当天作业计划" ? '<details class="pf-import"><summary>导入一项当日计划</summary><p>粘贴一行，顺序为作业名称、开始时间、持续分钟、平均功率（kW）。例如：洗车作业,17:30,15,250</p><label>计划数据<input id="plan-line" maxlength="120"></label>'+button("import","填入表单")+'</details>' : "")+'<form id="config"><div class="pf-fields">'+fields+'</div><p class="muted">保存后按当前配置生成新的模拟预测批次，历史处置保留当时的规则和计划。</p><button class="btn btn-primary">保存并生成预测</button></form>')+
      panel("当前批次依据",table(["监测点","限值","可调作业","原定时段","责任人"],[[esc(F.point),num(c.limit)+" kW",esc(c.job),c.planned?F.interval(c.start,c.duration):"未排定",esc(c.owner)]]),link("monitor","查看预测"))};
  }
  function eventPage(run) {
    const c=run.config, m=run.move;
    const list=select("预测批次","batch",s.runs.map(r=>[r.number,"批次 "+r.number+" · "+r.status]),run.number);
    const rows=F.slots.slice(0,4).map((t,i)=>[F.interval(i),num(run.forecast[i]),m?num(m.after[i]):"—",num(c.limit),m?num(c.limit-m.after[i]):"—",run.actual?num(run.actual[i]):"待实测"]);
    const alerts=s.runs.filter(r=>r.forecast.some(v=>v>r.config.limit));
    const alertList=alerts.length ? table(["批次","预计越限时段","峰值 kW","超限 kW","责任人","状态","详情"],alerts.map(r=>{
      const peak=Math.max(...r.forecast);
      return [r.number,F.interval(r.forecast.indexOf(peak)),num(peak),num(peak-r.config.limit),esc(r.config.owner),esc(r.status),'<button class="btn btn-sm" data-action="open-run" value="'+r.number+'">查看</button>'];
    })) : '<p>当前没有越限预警。</p>';
    const summary=m?'<strong>'+esc(c.job)+'</strong><p>'+F.interval(c.start,c.duration)+' → '+F.interval(m.start,c.duration)+' · '+num(c.power)+' kW · '+esc(c.owner)+'</p>':
      '<strong>'+esc(run.reason||"全部时段均在限值内")+'</strong>';
    let action="";
    if(run.status==="待确认") action='<form id="decision"><div class="pf-fields">'+input("处理人","operator",c.owner)+input("处理意见","note","已核对作业窗口与负荷余量","text",'required maxlength="160"')+'</div><button class="btn btn-primary" name="choice" value="confirm">确认方案</button> <button class="btn" name="choice" value="reject">驳回方案</button></form>';
    if(run.status==="待执行") action='<form id="receipt"><div class="pf-fields">'+select("执行结果","result",[["done","已执行"],["skipped","未执行"]],"done")+input("现场责任人","operator",c.owner)+input("实际开始／登记时间","time",F.slots[m.start],"time")+input("回填说明（未执行时填写原因）","note","","text",'required maxlength="160"')+'</div><button class="btn btn-primary">提交现场回执</button></form>';
    if(["待实测复核","已驳回","仅预警","未越限"].includes(run.status) && !run.actual)
      action+='<form id="review"><p class="muted">录入四段实测平均负荷后，核对原时段与移入时段。可载入演示读数。</p><div class="pf-fields">'+F.slots.slice(0,4).map((_,i)=>input(F.interval(i)+"（kW）","actual"+i,"","number",'required min="0" max="200000"')).join("")+'</div>'+button("fill","载入模拟实测")+' <button class="btn btn-primary">保存并复核</button></form>';
    if(run.actual) action='<p><strong>'+esc(run.verdict)+'</strong></p>'+link("models","查看预测对账",run.number);
    const history=run.log.length ? table(["登记时间","处理记录","人员","说明"],run.log.map(x=>x.map(esc))) : '<p class="muted">等待处置记录。</p>';
    return {content:panel("越限预警列表",alertList)+'<div id="pf-event-detail" class="pf-filter">'+list+badge(run.status,run.status==="待确认"?"warn":"neutral")+'</div>'+
      panel("作业与调整建议",'<div class="pf-callout"><div>'+summary+'</div>'+link("plans","查看规则与计划")+'</div>')+
      panel("移峰前后对比 · kW",table(["目标时段","原预测","方案试算","限值","试算余量","实测"],rows))+
      (action?panel("处置与复核",action):"")+panel("处理记录",history)};
  }
  function modelPage(run) {
    const old=F.score("v2.3"), newer=F.score("v2.4"), current=F.score(s.version);
    const tabsHtml=tabs(["预测对账","漂移与模型版本"],view.modelTab,"modelTab");
    let peakComparison="";
    if(run.actual){
      const fi=run.forecast.indexOf(Math.max(...run.forecast)), ai=run.actual.indexOf(Math.max(...run.actual));
      peakComparison='<p>原预测峰值 '+F.slots[fi]+'，实测峰值 '+F.slots[ai]+'，峰值时刻相差 '+Math.abs(fi-ai)*15+' 分钟，峰值功率相差 '+num(Math.abs(Math.max(...run.forecast)-Math.max(...run.actual)))+' kW。'+(run.executed?'本批次已执行削峰。':'')+'</p>';
    }
    const demoPath=decodeURI(location.pathname).includes("/CarbonEnergyManagement/")?"../../../../forecast-demo/index.html":"../forecast-demo/index.html";
    if(view.modelTab==="预测对账")return {content:tabsHtml+metrics([["历史平均绝对误差",num(current.mae)+" kW","6 个独立日期"],["示例预测准确率",current.accuracy.toFixed(1)+"%","1 − 平均绝对百分比误差"],["越限漏报",current.missed+" / "+current.peaks,"实际超限样本"],["当前模型",s.version,"演示回测"]])+
      panel("独立日期回放 · 提前 30 分钟",table(["日期","监测点","实测 kW","预测 kW","判定"],F.samples.map(r=>{const v=r[s.version==="v2.3"?2:3];return [r[0],"P01",num(r[1]),num(v),r[1]>5000?(v>5000?"命中":"漏报"):(v>5000?"误报":"正常")];})))+
      panel("本次起报对账",'<div class="pf-filter">'+select("预测批次","batch",s.runs.map(r=>[r.number,"批次 "+r.number+" · "+r.status]),run.number)+select("提前量","lead",[["all","全部"],[0,"0 分钟"],[15,"15 分钟"],[30,"30 分钟"],[45,"45 分钟"]],view.lead)+badge(run.version,"neutral")+'</div>'+peakComparison+table(["时段","提前量","原预测 kW","实测 kW","偏差 kW","样本说明"],run.forecast.map((v,i)=>{const affected=F.executionEffect(run,i)!==0;return [F.interval(i),i*15+" 分钟",num(v),run.actual?num(run.actual[i]):"待回填",run.actual?num(v-run.actual[i]):"—",affected?"已削峰 · 单独复核":"常规"]; }).filter((_,i)=>view.lead==="all" || i*15===Number(view.lead))),link("events","查看处置",run.number))};
    const drift=MOCK.forecastDrift;
    const compare=table(["版本","平均绝对误差","准确率","超限漏报"],(s.tested?[["v2.3",old],["v2.4",newer]]:[["v2.3",old]]).map(([v,k])=>[v,k.mae+" kW",k.accuracy.toFixed(1)+"%",k.missed+" / "+k.peaks]));
    return {content:tabsHtml+panel("历史漂移监测",table(["周次","平均绝对百分比误差","参考阈值","监测结果"],drift.slice(-4).map(d=>[esc(d.week),d.mape+"%",d.threshold+"%",d.mape>=d.threshold?"超阈 · 复核":"正常"])))+
      panel("候选版本回测",'<p>现用版本 <b>'+s.version+'</b>。同一批独立日期比较绝对误差与漏报，达到示例门槛后可启用候选版本。</p>'+compare+'<div class="pf-actions">'+button("test","运行模拟回测")+(s.tested && s.version==="v2.3"?button("publish","启用 v2.4",true):"")+'<a class="btn" href="'+demoPath+'">打开独立训练与验证演示</a></div>')};
  }
  function render() {
    E.disposeAll();
    const run=s.runs.find(x=>x.number===view.run)||s.runs[0];
    const result=({monitor,events:eventPage,plans:configPage,models:modelPage})[page](page==="monitor"?s.runs[0]:run);
    const main=document.querySelector("#page-content");
    main.classList.add("pf");
    main.innerHTML='<div class="pf-heading"><div><div class="pf-context">关联建模分析 / 负荷预测与建议</div><h1>'+pages[page][1]+'</h1></div>'+badge("模拟运行日 · "+F.date,"neutral")+'</div>'+
      '<nav aria-label="负荷预测子页面" class="pf-mobile-nav">'+Object.entries(pages).map(([k,p])=>'<a class="'+(k===page?"current":"")+'" href="'+url(k)+'">'+p[1]+'</a>').join("")+'</nav>'+result.content;
    if(result.draw)result.draw();
  }
  function addLog(run,action,who,note) {
    run.log.push([new Date().toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}),action,who,note]);
  }
  function save(message) { F.write(s);render();APP.toast(message,"success"); }
  document.addEventListener("change",e=>{
    if(e.target.id==="lead"){view.lead=e.target.value;render();}
    if(e.target.id==="batch"){view.run=Number(e.target.value);render();}
    if(["scene","object"].includes(e.target.id)){view[e.target.id]=Number(e.target.value);render();}
  });
  document.addEventListener("click",e=>{
    const b=e.target.closest("[data-view],[data-action]");
    if(!b)return;
    if(b.dataset.view){view[b.dataset.view]=b.value;render();return;}
    const run=s.runs.find(x=>x.number===view.run)||s.runs[0];
    if(b.dataset.action==="open-run"){
      view.run=Number(b.value);render();document.querySelector("#pf-event-detail").scrollIntoView({block:"start"});return;
    }else if(b.dataset.action==="import"){
      const parts=document.querySelector("#plan-line").value.trim().split(/[,，]/).map(v=>v.trim());
      const start=F.slots.indexOf(parts[1]), duration=Number(parts[2])/15, power=Number(parts[3]);
      if(parts.length!==4 || !parts[0] || start<0 || ![1,2].includes(duration) || start+duration>4 || !Number.isInteger(power) || power<1 || power>5000){
        APP.toast("请核对作业名称、15 分钟时段、时长和功率","warn");return;
      }
      const fields=document.querySelector("#config").elements;
      Object.entries({job:parts[0],start,duration,power,planned:1}).forEach(([name,v])=>fields.namedItem(name).value=v);
      APP.toast("计划已填入，请核对后保存","success");
    }else if(b.dataset.action==="fill"){
      const values=run.forecast.map((v,i)=>Math.round(v+F.executionEffect(run,i)));
      values.forEach((v,i)=>document.querySelector('[name="actual'+i+'"]').value=v+[10,-15,8,-6][i]);
    } else if(b.dataset.action==="test"){s.tested=true;save("同批样本回测完成");}
    else if(b.dataset.action==="publish" && s.tested && F.score("v2.4").mae<F.score("v2.3").mae && F.score("v2.4").missed<=F.score("v2.3").missed){s.version="v2.4";save("新版本将在下一次起报时使用");}
  });
  document.addEventListener("submit",e=>{
    const form=e.target;
    if(!["config","decision","receipt","review"].includes(form.id))return;
    e.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    const run=s.runs.find(x=>x.number===view.run)||s.runs[0];
    if(form.id==="config"){
      const c={...s.config};
      for(const [k,v] of Object.entries(data)) {
        if(!Object.hasOwn(c,k))continue;
        if(typeof c[k]==="number")c[k]=Number(v);
        else if(typeof c[k]==="boolean")c[k]=v==="1";
        else c[k]=v.trim();
      }
      if(!c.owner||!c.job||c.earliest>=c.end||c.start+c.duration>4){APP.toast("请检查责任人、作业名称和作业时间窗口","warn");return;}
      s.config=c;
      if(s.runs[0].status==="待确认"){s.runs[0].status="已替代";addLog(s.runs[0],"配置更新","系统","后续批次重新试算");}
      F.next(s);save("配置已保存，新批次已自动检查越限");return;
    }
    if(form.id==="decision" && run.status==="待确认"){
      run.status=e.submitter.value==="confirm"?"待执行":"已驳回";
      addLog(run,run.status==="待执行"?"确认建议":"驳回建议",data.operator,data.note);
    }else if(form.id==="receipt" && run.status==="待执行"){
      run.executed=data.result==="done";run.executionTime=data.time;run.status="待实测复核";
      addLog(run,run.executed?"已执行":"未执行",data.operator,data.time+" · "+data.note);
    }else if(form.id==="review" && !run.actual){
      run.actual=F.slots.slice(0,4).map((_,i)=>Number(data["actual"+i]));
      run.verdict=run.actual.every(v=>v<=run.config.limit)?"实测复核通过 · 全部时段在限值内":"实测仍有越限 · 请继续现场核查";
      addLog(run,"完成实测复核","值班员",run.verdict);run.status="已复核";
    }else return;
    save("处置记录已保存");
  });
  window.addEventListener("pageshow",e=>{if(e.persisted){s=F.read();render();}});
  window.addEventListener("storage",e=>{if(e.key==="nocc-peak-workbench-v1"){s=F.read();render();}});
  document.title=pages[page][1]+" · 负荷预测与建议";
  APP.state.level="network";
  localStorage.setItem("sm-level","network");
  APP.renderShell({active:pages[page][0],title:pages[page][1]});
  render();document.addEventListener("app:levelchange",()=>{if(APP.state.level==="line")location.href="line-energy.html";else render();});
})();
