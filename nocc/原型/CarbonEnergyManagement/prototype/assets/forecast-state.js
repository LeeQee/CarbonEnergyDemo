/* 17:00 起报的四个平均负荷窗口，数据均为原型样例。 */
window.PeakForecast = (() => {
  "use strict";
  const key = "nocc-peak-workbench-v1";
  const date = "2026-11-27";
  const point = "1号线 · 车辆段进线 P01";
  const background = [4550, 4790, 4950, 4700];
  const slots = ["17:00", "17:15", "17:30", "17:45", "18:00"];
  const defaults = {
    limit: 5000, allowed: true, owner: "车辆段值班长", earliest: 0, end: 4, delay: 2,
    planned: true, start: 2, duration: 1, power: 250, job: "洗车作业"
  };
  const versions = ["v2.3", "v2.4"];
  function project(start, c, version) {
    return background.map((base, i) => base + (version === "v2.4" ? [10,-15,8,-6][i] : 0) + (c.planned && i >= start && i < start + c.duration ? c.power : 0));
  }
  function createRun(number, config, version) {
    const c = {...config};
    const forecast = project(c.start, c, version);
    const excess = forecast.some(v => v > c.limit);
    let move = null, reason = "";
    if (excess && !c.planned) reason = "当日没有已排定的可调作业";
    else if (excess && !c.allowed) reason = "作业规则未获准启用";
    else if (excess) {
      for (let i = Math.max(c.start + 1, c.earliest); i + c.duration <= c.end && i <= c.start + c.delay; i++) {
        const after = project(i, c, version);
        if (after.every(v => v <= c.limit)) { move = {start:i, after}; break; }
      }
      if (!move) reason = "允许延期及预测覆盖范围内没有所有时段均达标的方案";
    }
    return {number, config:c, version, forecast, move, reason, status:!excess ? "未越限" : move ? "待确认" : "仅预警", log:excess ? [[date+" 17:00（模拟）","产生越限预警",c.owner,"通知对象已登记（原型模拟）"]] : [], actual:null};
  }
  function executionEffect(run, index) {
    if (!run.executed || !run.move) return 0;
    const [hour,minute]=(run.executionTime || slots[run.move.start]).split(":").map(Number);
    const start=(hour-17)*60+minute, end=start+run.config.duration*15;
    const overlap=Math.max(0,Math.min((index+1)*15,end)-Math.max(index*15,start));
    const scheduled=index>=run.config.start && index<run.config.start+run.config.duration;
    return run.config.power*(overlap/15-Number(scheduled));
  }
  function initial() {
    return {config:{...defaults}, runs:[createRun(1,defaults,versions[0])], version:versions[0], tested:false};
  }
  function read() {
    const json = localStorage.getItem(key);
    return json ? JSON.parse(json) : initial();
  }
  function write(s) { localStorage.setItem(key,JSON.stringify(s)); }
  function next(s) { s.runs.unshift(createRun(s.runs[0].number+1,s.config,s.version)); }
  function interval(start, duration=1) { return slots[start] + "–" + slots[start+duration]; }

  // 两个版本在同一批独立日期、同一计量点和提前量上的示例预测。
  const samples = [
    ["11-16",4910,4650,4850],["11-17",5100,4930,5040],["11-18",4840,4690,4780],
    ["11-19",5200,5080,5150],["11-20",4980,4750,4910],["11-21",5120,4960,5070]
  ];
  function score(version) {
    const column = version === versions[0] ? 2 : 3;
    const errors = samples.map(r => Math.abs(r[column]-r[1]));
    return {
      mae:Math.round(errors.reduce((a,b) => a+b,0)/samples.length),
      accuracy:100-100*errors.reduce((sum,e,i) => sum+e/samples[i][1],0)/samples.length,
      missed:samples.filter(r=>r[1]>5000 && r[column]<=5000).length,
      peaks:samples.filter(r=>r[1]>5000).length
    };
  }
  return {read,write,next,initial,executionEffect,defaults,date,point,slots,interval,samples,score,versions};
})();
