/* xxx地铁能源管理平台 · 能量域共享模拟数据（并行批次只读，禁止修改）
   口径：与 data/mock.js 表计域同源；今日 = 2026-11-27；3 线（01/03/11）
   时间格式统一 "YYYY-MM-DDThh:mm:ss+08:00"；数值列页面渲染时右对齐 + tabular-nums */
(function () {
  "use strict";
  var M = window.MOCK || (window.MOCK = {});

  function mulberry32(seedStr) {
    var h = 2166136261;
    for (var i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return function () {
      h |= 0; h = (h + 0x6D2B79F5) | 0;
      var t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  var TODAY = "2026-11-27";

  /* ---------- 能量侧 6 系统分类（与表计侧 7 系统口径不同：给排水/电扶梯拆分、新增商业） ---------- */
  M.energySystems = [
    { code: "TR", name: "牵引供电", color: "#064E3B" },
    { code: "HV", name: "环控通风", color: "#0EA5E9" },
    { code: "PL", name: "动力照明", color: "#F59E0B" },
    { code: "WS", name: "给排水", color: "#14B8A6" },
    { code: "ES", name: "电扶梯", color: "#8B5CF6" },
    { code: "CM", name: "商业", color: "#F97316" },
  ];

  var LINES = [
    { line_id: "01", daily_kwh: 238000, peak_kw: 52400, capacity_kw: 58500, shares: [0.57, 0.20, 0.10, 0.06, 0.04, 0.03], saving_rate: 8.2, saving_yoy_kwh: 3240000 },
    { line_id: "03", daily_kwh: 208000, peak_kw: 47800, capacity_kw: 53000, shares: [0.55, 0.21, 0.11, 0.05, 0.05, 0.03], saving_rate: 6.5, saving_yoy_kwh: 2410000 },
    { line_id: "11", daily_kwh: 176000, peak_kw: 43200, capacity_kw: 48000, shares: [0.54, 0.22, 0.11, 0.05, 0.05, 0.03], saving_rate: 5.1, saving_yoy_kwh: 1680000 },
  ];

  M.lineEnergyProfile = LINES.map(function (L) {
    return {
      line_id: L.line_id,
      daily_kwh: L.daily_kwh,
      peak_kw: L.peak_kw,
      capacity_kw: L.capacity_kw,
      peak_share: 0.32, flat_share: 0.42, valley_share: 0.26,
      sys_shares: M.energySystems.map(function (s, i) { return { code: s.code, share: L.shares[i] }; }),
    };
  });

  /* ---------- 近 30 天线路日能耗（含峰平谷、峰值负荷；环比可算） ---------- */
  var dates = [];
  var day0 = new Date("2026-11-27T00:00:00+08:00");
  for (var k = 29; k >= 0; k--) {
    var dd = new Date(day0.getTime() - k * 86400000);
    dates.push(dd.getFullYear() + "-" + pad(dd.getMonth() + 1) + "-" + pad(dd.getDate()));
  }
  var rnd1 = mulberry32("energyDaily");
  M.energyDaily = [];
  dates.forEach(function (dt) {
    var dow = new Date(dt + "T00:00:00+08:00").getDay();
    var wf = (dow === 0 || dow === 6) ? 0.82 : 1;
    LINES.forEach(function (L) {
      var total = Math.round(L.daily_kwh * wf * (0.97 + rnd1() * 0.06));
      var peak = Math.round(L.peak_kw * wf * (0.97 + rnd1() * 0.06));
      var pk = Math.round(total * (0.31 + rnd1() * 0.02));
      var fl = Math.round(total * (0.41 + rnd1() * 0.02));
      M.energyDaily.push({ date: dt, line_id: L.line_id, total_kwh: total, peak_kw: peak, peak_kwh: pk, flat_kwh: fl, valley_kwh: total - pk - fl });
    });
  });

  /* ---------- 近 30 天线路 × 6 系统分项能耗（合计=当日总能耗，牵引吸收舍入余量） ---------- */
  var rnd2 = mulberry32("sysEnergyDaily");
  M.sysEnergyDaily = [];
  M.energyDaily.forEach(function (row) {
    var L = null;
    for (var i = 0; i < LINES.length; i++) if (LINES[i].line_id === row.line_id) L = LINES[i];
    var vals = [], sum = 0;
    L.shares.forEach(function (s) {
      var v = Math.round(row.total_kwh * s * (0.95 + rnd2() * 0.1));
      vals.push(v); sum += v;
    });
    vals[0] += row.total_kwh - sum;
    M.energySystems.forEach(function (sys, i) {
      M.sysEnergyDaily.push({ date: row.date, line_id: row.line_id, system_code: sys.code, kwh: vals[i] });
    });
  });

  /* ---------- 今日 15 分钟负荷曲线（96 点/线；双峰形状 + 偶发越限点） ---------- */
  var rnd3 = mulberry32("loadCurve");
  M.loadCurve = [];
  LINES.forEach(function (L) {
    for (var p = 0; p < 96; p++) {
      var h = p / 4;
      var shape;
      if (h < 5.5) shape = 0.16;
      else if (h < 7) shape = 0.30 + (h - 5.5) / 1.5 * 0.15;
      else if (h < 9.5) shape = 0.80 + Math.sin((h - 7) / 2.5 * Math.PI) * 0.20;
      else if (h < 12) shape = 0.55;
      else if (h < 14) shape = 0.48;
      else if (h < 17) shape = 0.58;
      else if (h < 20) shape = 0.85 + Math.sin((h - 17) / 3 * Math.PI) * 0.15;
      else if (h < 23) shape = 0.45;
      else shape = 0.18;
      var kw = Math.round(L.peak_kw * shape * (0.97 + rnd3() * 0.06));
      if (rnd3() < 0.03) kw = Math.round(L.capacity_kw * (0.93 + rnd3() * 0.10)); // 偶发越限（供预警带/告警点演示）
      var trac = Math.round(kw * (0.58 + 0.04 * Math.sin(h * 1.3)));
      var hh = pad(Math.floor(h));
      var mm = (p % 4) === 0 ? "00" : String((p % 4) * 15);
      M.loadCurve.push({ line_id: L.line_id, date: TODAY, time: hh + ":" + mm, load_kw: kw, traction_kw: trac });
    }
  });

  /* ---------- 近 12 个月节能成效（基线 vs 实际；节能率逐步爬坡至目标） ---------- */
  var MONTHS = ["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
  var rnd4 = mulberry32("savingMonthly");
  M.savingMonthly = [];
  LINES.forEach(function (L) {
    MONTHS.forEach(function (m, idx) {
      var daysInMonth = m === "2026-02" ? 28 : ([4, 6, 9, 11].indexOf(parseInt(m.slice(5), 10)) !== -1 ? 30 : 31);
      var base = Math.round(L.daily_kwh * daysInMonth * (0.98 + rnd4() * 0.05));
      var rate = Math.min(L.saving_rate * (0.55 + idx * 0.04), L.saving_rate + 0.6);
      var saved = Math.round(base * rate / 100);
      M.savingMonthly.push({ month: m, line_id: L.line_id, baseline_kwh: base, actual_kwh: base - saved, saved_kwh: saved, saving_rate: +rate.toFixed(2) });
    });
  });
  M.savingKpi = LINES.map(function (L) {
    return { line_id: L.line_id, saving_yoy_kwh: L.saving_yoy_kwh, saving_rate: L.saving_rate, target_rate: L.saving_rate, baseline_year_kwh: Math.round(L.daily_kwh * 365) };
  });

  /* ---------- 节能策略清单（未执行/已延期置顶展示，附延期原因） ---------- */
  M.strategies = [
    { id: "ST-01", line_id: "01", name: "再生制动能量回馈利用", category: "牵引节能", target_kwh_year: 1800000, progress: 86, status: "执行中", start_date: "2026-03-01", reason: "", effect_kwh: 1548000 },
    { id: "ST-02", line_id: "01", name: "车站环控系统变频改造", category: "环控节能", target_kwh_year: 900000, progress: 100, status: "已完成", start_date: "2025-09-01", reason: "", effect_kwh: 912000 },
    { id: "ST-03", line_id: "01", name: "照明 LED 改造与智能调光", category: "照明节能", target_kwh_year: 420000, progress: 100, status: "已完成", start_date: "2025-06-01", reason: "", effect_kwh: 438000 },
    { id: "ST-04", line_id: "03", name: "牵引节能运行图优化", category: "牵引节能", target_kwh_year: 1500000, progress: 62, status: "执行中", start_date: "2026-04-15", reason: "", effect_kwh: 930000 },
    { id: "ST-05", line_id: "03", name: "电扶梯变频与自动待机", category: "扶梯节能", target_kwh_year: 260000, progress: 0, status: "待启动", start_date: "", reason: "待设备停运窗口", effect_kwh: 0 },
    { id: "ST-06", line_id: "03", name: "冷水机组群控优化", category: "环控节能", target_kwh_year: 380000, progress: 100, status: "已完成", start_date: "2025-11-01", reason: "", effect_kwh: 401000 },
    { id: "ST-07", line_id: "11", name: "通风系统按需运行策略", category: "环控节能", target_kwh_year: 520000, progress: 45, status: "执行中", start_date: "2026-05-20", reason: "", effect_kwh: 234000 },
    { id: "ST-08", line_id: "11", name: "商业租户能耗定额管理", category: "管理节能", target_kwh_year: 300000, progress: 0, status: "已延期", start_date: "", reason: "租户合同续签中", effect_kwh: 0 },
    { id: "ST-09", line_id: "11", name: "牵引变压器经济运行", category: "牵引节能", target_kwh_year: 680000, progress: 78, status: "执行中", start_date: "2026-02-10", reason: "", effect_kwh: 530400 },
  ];

  /* ---------- 能源告警（预警中心聚合源之一；含真实表计 ID 供下钻深链接） ---------- */
  M.energyAlarms = [
    { event_id: "E-A-00001", level: "紧急", source: "牵引供电", line_id: "01", location_id: "01QA", meter_id: "01DJY-TR-001", content: "牵引整流机组过载，持续 15 分钟", start_time: "2026-11-27T07:42:00+08:00", status: "活动中", suggestion: "检查列车运行图密度与整流机组温升" },
    { event_id: "E-A-00002", level: "重要", source: "环控通风", line_id: "01", location_id: "01DJY", meter_id: "01DJY-HV-001", content: "冷水机组功率异常升高 23%", start_time: "2026-11-27T06:10:00+08:00", status: "活动中", suggestion: "检查冷冻水供回水温差与群控策略" },
    { event_id: "E-A-00003", level: "一般", source: "动力照明", line_id: "01", location_id: "01LJ", meter_id: null, content: "车站公共区照明夜间未降档", start_time: "2026-11-26T23:55:00+08:00", status: "已处理", suggestion: "" },
    { event_id: "E-A-00004", level: "重要", source: "牵引供电", line_id: "03", location_id: "03QA", meter_id: "03BJ-TR-001", content: "牵引变压器油温超 75℃", start_time: "2026-11-27T08:05:00+08:00", status: "活动中", suggestion: "安排红外测温并检查冷却风机" },
    { event_id: "E-A-00005", level: "紧急", source: "环控通风", line_id: "03", location_id: "03TB", meter_id: null, content: "车站隧道风机功率因数低于 0.85", start_time: "2026-11-26T19:30:00+08:00", status: "活动中", suggestion: "检查电容补偿柜投切状态" },
    { event_id: "E-A-00006", level: "一般", source: "商业", line_id: "03", location_id: "03SB", meter_id: null, content: "商业租户日用电量环比超 30%", start_time: "2026-11-26T22:00:00+08:00", status: "已忽略", suggestion: "" },
    { event_id: "E-A-00007", level: "重要", source: "牵引供电", line_id: "11", location_id: "11QA", meter_id: "11CGM-TR-001", content: "再生制动回馈量较昨日下降 41%", start_time: "2026-11-27T07:55:00+08:00", status: "活动中", suggestion: "检查回馈装置运行状态与行车对次" },
    { event_id: "E-A-00008", level: "一般", source: "动力照明", line_id: "11", location_id: "11NS", meter_id: null, content: "商业区装饰照明非营业时段运行", start_time: "2026-11-26T23:10:00+08:00", status: "已处理", suggestion: "" },
    { event_id: "E-A-00009", level: "重要", source: "供电质量", line_id: "01", location_id: "01MS", meter_id: null, content: "主变电所母线谐波畸变率 4.8% 接近限值", start_time: "2026-11-27T09:20:00+08:00", status: "活动中", suggestion: "核查整流机组 12 脉波运行状态" },
    { event_id: "E-A-00010", level: "一般", source: "给排水", line_id: "03", location_id: "03CZ", meter_id: null, content: "车站给水泵夜间用电异常升高", start_time: "2026-11-26T03:40:00+08:00", status: "已处理", suggestion: "" },
    { event_id: "E-A-00011", level: "紧急", source: "牵引供电", line_id: "11", location_id: "11QB", meter_id: null, content: "接触网馈线电流越限 108%", start_time: "2026-11-27T08:32:00+08:00", status: "活动中", suggestion: "立即核查列车负载与保护定值" },
    { event_id: "E-A-00012", level: "一般", source: "电扶梯", line_id: "01", location_id: "01GM", meter_id: null, content: "电扶梯夜间待机策略未生效", start_time: "2026-11-26T01:15:00+08:00", status: "已忽略", suggestion: "" },
    { event_id: "E-A-00013", level: "重要", source: "环控通风", line_id: "11", location_id: "11FT", meter_id: null, content: "环控系统夜间运行功率高于策略值 18%", start_time: "2026-11-27T05:50:00+08:00", status: "活动中", suggestion: "核查按需运行策略下发状态" },
    { event_id: "E-A-00014", level: "一般", source: "供电质量", line_id: "11", location_id: "11MS", meter_id: null, content: "主变功率因数低于 0.90 持续 30 分钟", start_time: "2026-11-26T14:25:00+08:00", status: "已处理", suggestion: "" },
    { event_id: "E-A-00015", level: "重要", source: "商业", line_id: "01", location_id: "01LH", meter_id: null, content: "商业租户月度定额使用率已达 96%", start_time: "2026-11-27T10:05:00+08:00", status: "活动中", suggestion: "预警租户并复核计量倍率" },
    { event_id: "E-A-00016", level: "一般", source: "给排水", line_id: "11", location_id: "11QHW", meter_id: null, content: "区间排水泵启动频次较均值高 2 倍", start_time: "2026-11-26T06:40:00+08:00", status: "已忽略", suggestion: "" },
  ];

  /* ---------- 碳排放核算（电网因子 0.5703 tCO2e/MWh，与节能月数据同源） ---------- */
  M.carbonMonthly = [];
  LINES.forEach(function (L) {
    MONTHS.forEach(function (m) {
      var row = null;
      for (var i = 0; i < M.savingMonthly.length; i++) {
        if (M.savingMonthly[i].line_id === L.line_id && M.savingMonthly[i].month === m) row = M.savingMonthly[i];
      }
      var factor = 0.5703;
      M.carbonMonthly.push({ month: m, line_id: L.line_id, energy_kwh: row.actual_kwh, factor: factor, tco2e: +(row.actual_kwh * factor / 1000).toFixed(1) });
    });
  });

  /* ---------- 负荷预测（明日 24h 预测值 + 昨日同时段实际值，供双线对比） ---------- */
  var rnd5 = mulberry32("forecast");
  M.forecast = [];
  LINES.forEach(function (L) {
    var points = [];
    for (var h = 0; h < 24; h++) {
      var shape;
      if (h < 5.5) shape = 0.16;
      else if (h < 7) shape = 0.30 + (h - 5.5) / 1.5 * 0.15;
      else if (h < 9.5) shape = 0.80 + Math.sin((h - 7) / 2.5 * Math.PI) * 0.20;
      else if (h < 12) shape = 0.55;
      else if (h < 14) shape = 0.48;
      else if (h < 17) shape = 0.58;
      else if (h < 20) shape = 0.85 + Math.sin((h - 17) / 3 * Math.PI) * 0.15;
      else shape = 0.45;
      var pred = Math.round(L.peak_kw * shape * (0.97 + rnd5() * 0.06));
      var actual = Math.round(L.peak_kw * shape * (0.94 + rnd5() * 0.12));
      points.push({ hour: pad(h) + ":00", pred_kw: pred, actual_kw: actual });
    }
    var mape = +(points.reduce(function (s, p) { return s + Math.abs(p.pred_kw - p.actual_kw) / p.actual_kw; }, 0) / 24 * 100).toFixed(1);
    M.forecast.push({ line_id: L.line_id, date: "2026-11-28", mape: mape, points: points });
  });

  /* ---------- 大数据应用：节能优化建议 ---------- */
  M.advices = [
    { id: "AD-01", title: "3 号线工作日平峰期列车对数优化", category: "负荷预测", line_id: "03", desc: "基于未来 7 日客流预测，平峰期（10:00-16:00）减少 2 对列车上线，预计降低牵引能耗。", estimated_kwh_month: 86000, confidence: 0.92, priority: "高" },
    { id: "AD-02", title: "1 号线冷水机组夜间预冷策略", category: "节能优化", line_id: "01", desc: "利用夜间谷电提前预冷车站，降低白天峰值电价时段制冷负荷。", estimated_kwh_month: 54000, confidence: 0.88, priority: "高" },
    { id: "AD-03", title: "11 号线商业区照明分区控制", category: "节能优化", line_id: "11", desc: "商业区非营业时段关闭装饰照明，保留基础照明。", estimated_kwh_month: 31000, confidence: 0.95, priority: "中" },
    { id: "AD-04", title: "全线网碳排放强度对标优化", category: "碳排放", line_id: "", desc: "线网单位车公里碳排放高于行业均值 6.3%，建议加大再生制动利用与绿电采购比例。", estimated_kwh_month: 0, confidence: 0.81, priority: "高" },
    { id: "AD-05", title: "3 号线电扶梯客流感应启停推广", category: "节能优化", line_id: "03", desc: "客流低峰时段电扶梯自动减速运行，已在 1 个站试点，建议全线推广。", estimated_kwh_month: 42000, confidence: 0.9, priority: "中" },
    { id: "AD-06", title: "11 号线周末负荷预测偏差校准", category: "负荷预测", line_id: "11", desc: "周末预测平均误差 7.8%，建议引入节假日因子修正模型。", estimated_kwh_month: 0, confidence: 0.85, priority: "低" },
  ];

  /* ==================== 模块 2 · 能源监控增量（只增不改） ==================== */

  /* 7 分域结构分解（标书口径；商业并入动力照明；损耗为派生域，非计量域） */
  M.energyDomains = [
    { code: "TR",   name: "牵引供电",       color: "#064E3B", kind: "meter", tip: "牵引供电系统计量电量（含再生制动回馈抵扣）" },
    { code: "AC",   name: "车站通风空调",   color: "#0EA5E9", kind: "meter", tip: "环控通风分域拆分 · 车站大系统（空调/冷水机组）" },
    { code: "TV",   name: "隧道通风",       color: "#14B8A6", kind: "meter", tip: "环控通风分域拆分 · 区间隧道通风与活塞风" },
    { code: "PL",   name: "动力照明",       color: "#F59E0B", kind: "meter", tip: "动力照明 + 商业用电（并入口径）" },
    { code: "WE",   name: "给排水与电扶梯", color: "#8B5CF6", kind: "meter", tip: "给排水 + 电扶梯（合并口径）" },
    { code: "DEP",  name: "车辆段及辅助设施", color: "#F97316", kind: "meter", tip: "车辆段检修与辅助设施用电（自动力照明拆出约 8%）" },
    { code: "LOSS", name: "供电系统损耗",   color: "#94A3B8", kind: "loss", tip: "总进线电量 − 分系统计量电量合计（线损，非计量域）" },
  ];

  /* 线路损耗率（线损率 / 牵引网损耗率，%） */
  M.lineLoss = [
    { line_id: "01", loss_rate: 2.9, traction_loss_rate: 1.6 },
    { line_id: "03", loss_rate: 3.4, traction_loss_rate: 1.9 },
    { line_id: "11", loss_rate: 3.1, traction_loss_rate: 1.7 },
  ];

  /* 分域日能耗：30d × 3 线 × 7 分域；计量域合计=总进线×(1−线损率)，损耗域=线损，合计=总进线 */
  var rndD = mulberry32("domainDaily");
  M.domainDaily = [];
  M.energyDaily.forEach(function (row) {
    var L = null, loss = null;
    for (var i = 0; i < LINES.length; i++) if (LINES[i].line_id === row.line_id) L = LINES[i];
    for (var j = 0; j < M.lineLoss.length; j++) if (M.lineLoss[j].line_id === row.line_id) loss = M.lineLoss[j];
    var lossKwh = Math.round(row.total_kwh * loss.loss_rate / 100);
    var metered = row.total_kwh - lossKwh;
    var s = L.shares; // [TR, HV, PL, WS, ES, CM]
    var raw = {
      TR:  metered * s[0],
      AC:  metered * s[1] * 0.73,
      TV:  metered * s[1] * 0.27,
      PL:  metered * (s[2] + s[5]) * 0.92,
      WE:  metered * (s[3] + s[4]),
      DEP: metered * (s[2] + s[5]) * 0.08,
    };
    var noisy = {}, nsum = 0, k;
    for (k in raw) { noisy[k] = raw[k] * (0.96 + rndD() * 0.08); nsum += noisy[k]; }
    var scale = metered / nsum, rounded = {}, rsum = 0;
    for (k in raw) { rounded[k] = Math.round(noisy[k] * scale); rsum += rounded[k]; }
    rounded.TR += metered - rsum; // 牵引吸收舍入余量
    var codes = ["TR", "AC", "TV", "PL", "WE", "DEP", "LOSS"];
    codes.forEach(function (c) {
      var v = (c === "LOSS") ? lossKwh : rounded[c];
      M.domainDaily.push({ date: row.date, line_id: row.line_id, domain_code: c, kwh: v });
    });
  });

  /* 牵引变电所（按线分区；损耗可视化下钻第三级） */
  M.tractionSubstations = [
    { ts_id: "TS-01-01", line_id: "01", name: "国贸牵引变电所", location_id: "01GM" },
    { ts_id: "TS-01-02", line_id: "01", name: "老街牵引变电所", location_id: "01LJ" },
    { ts_id: "TS-01-03", line_id: "01", name: "罗湖牵引变电所", location_id: "01LH" },
    { ts_id: "TS-03-01", line_id: "03", name: "田贝牵引变电所", location_id: "03TB" },
    { ts_id: "TS-03-02", line_id: "03", name: "翠竹牵引变电所", location_id: "03CZ" },
    { ts_id: "TS-03-03", line_id: "03", name: "布吉牵引变电所", location_id: "03BJ" },
    { ts_id: "TS-11-01", line_id: "11", name: "车公庙牵引变电所", location_id: "11CGM" },
    { ts_id: "TS-11-02", line_id: "11", name: "南山牵引变电所", location_id: "11NS" },
    { ts_id: "TS-11-03", line_id: "11", name: "福田牵引变电所", location_id: "11FT" },
    { ts_id: "TS-11-04", line_id: "11", name: "前海湾牵引变电所", location_id: "11QHW" },
  ];
  /* 牵变所 2026-11 牵引损耗（牵引网损耗率分区；按线摊分牵引电量） */
  var rndT = mulberry32("tractionLoss");
  M.tractionLoss = [];
  M.tractionSubstations.forEach(function (ts) {
    var L = null, loss = null;
    for (var i = 0; i < LINES.length; i++) if (LINES[i].line_id === ts.line_id) L = LINES[i];
    for (var j = 0; j < M.lineLoss.length; j++) if (M.lineLoss[j].line_id === ts.line_id) loss = M.lineLoss[j];
    var count = M.tractionSubstations.filter(function (x) { return x.line_id === ts.line_id; }).length;
    var monthTractionKwh = L.daily_kwh * 30 * L.shares[0];
    var base = Math.round(monthTractionKwh / count * (0.92 + rndT() * 0.16));
    var rate = +(loss.traction_loss_rate * (0.9 + rndT() * 0.2)).toFixed(2);
    M.tractionLoss.push({ ts_id: ts.ts_id, line_id: ts.line_id, month: "2026-11", traction_kwh: base, loss_kwh: Math.round(base * rate / 100), loss_rate: rate });
  });

  /* 车站档案（12 站；线网/线路/车站三层碳与六级穿透下钻用） */
  var STATIONS = [
    { station_id: "01DJY", line_id: "01", name: "大剧院站", area_m2: 32000, weight: 0.30, ridership_day: 128000, depth: 18, platform: "岛式", has_psd: true },
    { station_id: "01GM",  line_id: "01", name: "国贸站",   area_m2: 26000, weight: 0.24, ridership_day: 102000, depth: 16, platform: "岛式", has_psd: true },
    { station_id: "01LH",  line_id: "01", name: "罗湖站",   area_m2: 38000, weight: 0.27, ridership_day: 165000, depth: 15, platform: "侧式", has_psd: true },
    { station_id: "01LJ",  line_id: "01", name: "老街站",   area_m2: 24000, weight: 0.19, ridership_day: 88000,  depth: 14, platform: "双岛式", has_psd: false },
    { station_id: "03BJ",  line_id: "03", name: "布吉站",   area_m2: 34000, weight: 0.28, ridership_day: 156000, depth: 12, platform: "岛式", has_psd: true },
    { station_id: "03CZ",  line_id: "03", name: "翠竹站",   area_m2: 21000, weight: 0.22, ridership_day: 72000,  depth: 11, platform: "岛式", has_psd: true },
    { station_id: "03SB",  line_id: "03", name: "晒布站",   area_m2: 23000, weight: 0.24, ridership_day: 98000,  depth: 13, platform: "岛式", has_psd: true },
    { station_id: "03TB",  line_id: "03", name: "田贝站",   area_m2: 20000, weight: 0.26, ridership_day: 64000,  depth: 12, platform: "侧式", has_psd: true },
    { station_id: "11CGM", line_id: "11", name: "车公庙站", area_m2: 41000, weight: 0.30, ridership_day: 142000, depth: 21, platform: "岛式", has_psd: true },
    { station_id: "11FT",  line_id: "11", name: "福田站",   area_m2: 45000, weight: 0.28, ridership_day: 175000, depth: 20, platform: "双岛式", has_psd: true },
    { station_id: "11NS",  line_id: "11", name: "南山站",   area_m2: 26000, weight: 0.22, ridership_day: 88000,  depth: 16, platform: "岛式", has_psd: true },
    { station_id: "11QHW", line_id: "11", name: "前海湾站", area_m2: 29000, weight: 0.20, ridership_day: 96000,  depth: 17, platform: "岛式", has_psd: true },
  ];
  M.stations = STATIONS;

  /* 车站日能耗：30d × 12 站（= 线路日总进线 × 站权重，含噪声） */
  var rndS = mulberry32("stationEnergyDaily");
  M.stationEnergyDaily = [];
  M.energyDaily.forEach(function (row) {
    STATIONS.forEach(function (st) {
      if (st.line_id !== row.line_id) return;
      var v = Math.round(row.total_kwh * st.weight * (0.97 + rndS() * 0.06));
      M.stationEnergyDaily.push({ date: row.date, station_id: st.station_id, line_id: st.line_id, total_kwh: v });
    });
  });

  /* 运营指标（碳强度双口径分母：运营里程 万车公里 / 客运量 万人次，按月） */
  var OPER_BASE = { "01": { km: 36, rid: 1180 }, "03": { km: 31, rid: 960 }, "11": { km: 27, rid: 880 } };
  var rndO = mulberry32("operMetrics");
  M.operMetrics = [];
  LINES.forEach(function (L) {
    MONTHS.forEach(function (m) {
      var b = OPER_BASE[L.line_id];
      M.operMetrics.push({
        month: m, line_id: L.line_id,
        train_km_wan: +(b.km * (0.96 + rndO() * 0.08)).toFixed(1),
        ridership_wan: Math.round(b.rid * (0.94 + rndO() * 0.12)),
      });
    });
  });

  /* 车站环控实时参数（驾驶舱三维场景悬浮标签用） */
  M.stationRealtime = [
    { station_id: "01DJY", temp_c: 25.4, rh: 58, co2_ppm: 720, cop: 4.8, chiller_load_pct: 72, status: "运行中" },
    { station_id: "01GM",  temp_c: 24.9, rh: 55, co2_ppm: 660, cop: 4.6, chiller_load_pct: 65, status: "运行中" },
    { station_id: "01LH",  temp_c: 26.2, rh: 62, co2_ppm: 890, cop: 4.5, chiller_load_pct: 84, status: "运行中" },
    { station_id: "01LJ",  temp_c: 26.8, rh: 66, co2_ppm: 950, cop: 4.2, chiller_load_pct: 88, status: "预警" },
    { station_id: "03BJ",  temp_c: 25.1, rh: 57, co2_ppm: 810, cop: 5.0, chiller_load_pct: 76, status: "运行中" },
    { station_id: "03CZ",  temp_c: 24.6, rh: 54, co2_ppm: 620, cop: 5.2, chiller_load_pct: 58, status: "运行中" },
    { station_id: "03SB",  temp_c: 25.7, rh: 60, co2_ppm: 780, cop: 4.7, chiller_load_pct: 70, status: "运行中" },
    { station_id: "03TB",  temp_c: 26.5, rh: 63, co2_ppm: 920, cop: 4.3, chiller_load_pct: 86, status: "预警" },
    { station_id: "11CGM", temp_c: 25.0, rh: 56, co2_ppm: 750, cop: 5.4, chiller_load_pct: 74, status: "运行中" },
    { station_id: "11FT",  temp_c: 25.8, rh: 61, co2_ppm: 860, cop: 5.1, chiller_load_pct: 80, status: "运行中" },
    { station_id: "11NS",  temp_c: 24.7, rh: 53, co2_ppm: 640, cop: 5.6, chiller_load_pct: 62, status: "运行中" },
    { station_id: "11QHW", temp_c: 25.3, rh: 59, co2_ppm: 700, cop: 5.3, chiller_load_pct: 68, status: "运行中" },
  ];

  /* ==================== 模块 6 · 故障管理增量（只增不改） ==================== */

  /* 异常诊断（按 event_id 挂接 energyAlarms；成因 5 类，含计量链路异常） */
  M.alarmDiagnosis = [
    { event_id: "E-A-00001", cause_type: "外部条件变化", confidence: 78, factors: { pax: 0.15, air: 0.05, ops: 0.45, dev: 0.25, pwr: 0.10 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "基准峰值", value: "215 kW" }, { label: "昨日同期", value: "228 kW" }, { label: "偏差", value: "+8%" }], fault_match: "F-04" },
    { event_id: "E-A-00002", cause_type: "设备能效劣化", confidence: 85, factors: { pax: 0.10, air: 0.15, ops: 0.05, dev: 0.55, pwr: 0.15 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "月均值", value: "142 kW" }, { label: "当前", value: "175 kW" }, { label: "偏差", value: "+23%" }], fault_match: "F-01" },
    { event_id: "E-A-00003", cause_type: "运行策略不当", confidence: 90, factors: { pax: 0.05, air: 0.00, ops: 0.80, dev: 0.10, pwr: 0.05 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "策略应为", value: "22:30 降至 30%" }, { label: "实际", value: "68%" }, { label: "结论", value: "策略未执行" }], fault_match: "F-02" },
    { event_id: "E-A-00004", cause_type: "设备能效劣化", confidence: 82, factors: { pax: 0.05, air: 0.25, ops: 0.10, dev: 0.50, pwr: 0.10 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "油温限值", value: "75℃" }, { label: "当前", value: "78℃" }, { label: "冷却风机", value: "1 台停运" }], fault_match: "F-06" },
    { event_id: "E-A-00005", cause_type: "计量链路异常", confidence: 76, factors: { pax: 0.00, air: 0.05, ops: 0.05, dev: 0.15, pwr: 0.75 }, is_metric_link: true, metric_evidence: "CT 极性疑似接反，功率因数读数异常（0.78 vs 同回路 0.92）", related_meter_id: "03TB-HV-001", trace: [{ label: "功率因数", value: "0.78" }, { label: "同回路", value: "0.92" }, { label: "接线", value: "不一致" }], fault_match: "F-07" },
    { event_id: "E-A-00006", cause_type: "用能行为", confidence: 88, factors: { pax: 0.60, air: 0.00, ops: 0.15, dev: 0.05, pwr: 0.20 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "租户月均", value: "3200 kWh" }, { label: "当前", value: "4180 kWh" }, { label: "偏差", value: "+31%" }], fault_match: "F-03" },
    { event_id: "E-A-00007", cause_type: "计量链路异常", confidence: 71, factors: { pax: 0.00, air: 0.05, ops: 0.10, dev: 0.20, pwr: 0.65 }, is_metric_link: true, metric_evidence: "回馈表计量值突降、疑似接线松动，信号抖动", related_meter_id: "11CGM-TR-001", trace: [{ label: "昨日回馈", value: "1240 kWh" }, { label: "今日", value: "732 kWh" }, { label: "偏差", value: "-41%" }], fault_match: "F-10" },
    { event_id: "E-A-00008", cause_type: "运行策略不当", confidence: 89, factors: { pax: 0.05, air: 0.00, ops: 0.85, dev: 0.05, pwr: 0.05 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "非营业时段", value: "应关闭" }, { label: "当前", value: "12 kW" }, { label: "结论", value: "策略未生效" }], fault_match: "F-02" },
    { event_id: "E-A-00009", cause_type: "外部条件变化", confidence: 74, factors: { pax: 0.05, air: 0.05, ops: 0.05, dev: 0.15, pwr: 0.70 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "谐波限值", value: "5%" }, { label: "当前", value: "4.8%" }, { label: "来源", value: "整流机组 12 脉波" }], fault_match: "F-09" },
    { event_id: "E-A-00010", cause_type: "设备能效劣化", confidence: 70, factors: { pax: 0.05, air: 0.05, ops: 0.10, dev: 0.70, pwr: 0.10 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "夜间基载", value: "8 kW" }, { label: "当前", value: "13 kW" }, { label: "结论", value: "泵组效率下降" }], fault_match: "F-11" },
    { event_id: "E-A-00011", cause_type: "外部条件变化", confidence: 80, factors: { pax: 0.20, air: 0.00, ops: 0.55, dev: 0.15, pwr: 0.10 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "馈线定值", value: "1200 A" }, { label: "当前", value: "1296 A" }, { label: "结论", value: "行车密度偏高" }], fault_match: "F-04" },
    { event_id: "E-A-00012", cause_type: "运行策略不当", confidence: 92, factors: { pax: 0.05, air: 0.00, ops: 0.88, dev: 0.05, pwr: 0.02 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "待机策略", value: "应降速运行" }, { label: "当前", value: "全速" }, { label: "结论", value: "策略未下发" }], fault_match: "F-02" },
    { event_id: "E-A-00013", cause_type: "运行策略不当", confidence: 84, factors: { pax: 0.05, air: 0.10, ops: 0.75, dev: 0.05, pwr: 0.05 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "策略值", value: "90 kW" }, { label: "当前", value: "106 kW" }, { label: "偏差", value: "+18%" }], fault_match: "F-08" },
    { event_id: "E-A-00014", cause_type: "外部条件变化", confidence: 72, factors: { pax: 0.05, air: 0.05, ops: 0.05, dev: 0.10, pwr: 0.75 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "功率因数限值", value: "0.90" }, { label: "当前", value: "0.88" }, { label: "结论", value: "无功补偿不足" }], fault_match: "F-09" },
    { event_id: "E-A-00015", cause_type: "用能行为", confidence: 86, factors: { pax: 0.60, air: 0.02, ops: 0.08, dev: 0.05, pwr: 0.25 }, is_metric_link: false, metric_evidence: "", related_meter_id: "", trace: [{ label: "月定额", value: "5000 kWh" }, { label: "已用", value: "4800 kWh" }, { label: "使用率", value: "96%" }], fault_match: "F-03" },
    { event_id: "E-A-00016", cause_type: "计量链路异常", confidence: 68, factors: { pax: 0.00, air: 0.10, ops: 0.05, dev: 0.15, pwr: 0.70 }, is_metric_link: true, metric_evidence: "脉冲重复计数、累计器疑似故障，启动次数统计翻倍", related_meter_id: "11QHW-WE-001", trace: [{ label: "启动次数均值", value: "6 次/日" }, { label: "当前", value: "13 次/日" }, { label: "结论", value: "计量翻倍" }], fault_match: "F-05" },
  ];

  /* 故障库（基于故障库快速定位） */
  M.faultLibrary = [
    { fault_id: "F-01", name: "冷水机组效率下降", symptoms: "同工况功率上升、温差缩小", cause_type: "设备能效劣化", disposal: "清洗冷凝器、核查冷媒量与群控策略", knowledge_ref: "KB-02" },
    { fault_id: "F-02", name: "照明/设备未按策略降档", symptoms: "非营业/夜间时段用电偏高", cause_type: "运行策略不当", disposal: "核查时控与 BA 策略下发状态", knowledge_ref: "KB-01" },
    { fault_id: "F-03", name: "商业租户超定额", symptoms: "租户日/月用电环比突增", cause_type: "用能行为", disposal: "预警租户、复核计量倍率", knowledge_ref: "KB-05" },
    { fault_id: "F-04", name: "行车密度升高致过载", symptoms: "牵引/馈线电流越限、再生回馈下降", cause_type: "外部条件变化", disposal: "核对运行图、评估削峰与回馈利用", knowledge_ref: "KB-03" },
    { fault_id: "F-05", name: "表计脉冲异常", symptoms: "读数翻倍/启动次数异常", cause_type: "计量链路异常", disposal: "检查脉冲接线与累计器、必要时换表", knowledge_ref: "KB-04" },
    { fault_id: "F-06", name: "牵引变压器温升偏高", symptoms: "油温超限、冷却风机停运", cause_type: "设备能效劣化", disposal: "红外测温、恢复冷却风机", knowledge_ref: "KB-06" },
    { fault_id: "F-07", name: "CT 极性/接线异常", symptoms: "功率因数读数异常、相序错误", cause_type: "计量链路异常", disposal: "核查 CT 极性、重新校验接线", knowledge_ref: "KB-04" },
    { fault_id: "F-08", name: "环控夜间功率偏高", symptoms: "夜间功率高于策略值", cause_type: "运行策略不当", disposal: "核验按需运行策略下发", knowledge_ref: "KB-01" },
    { fault_id: "F-09", name: "谐波/功率因数越限", symptoms: "母线和畸变率接近限值", cause_type: "外部条件变化", disposal: "核查整流机组脉波、投运无功补偿", knowledge_ref: "KB-07" },
    { fault_id: "F-10", name: "再生回馈突降", symptoms: "回馈量较昨日大幅下降", cause_type: "计量链路异常", disposal: "检查回馈装置与计量接线", knowledge_ref: "KB-04" },
    { fault_id: "F-11", name: "给排水泵效率下降", symptoms: "夜间基载升高、启停频繁", cause_type: "设备能效劣化", disposal: "检修泵组、核查控制逻辑", knowledge_ref: "KB-08" },
    { fault_id: "F-12", name: "电梯待机策略未生效", symptoms: "低峰时段全速运行", cause_type: "运行策略不当", disposal: "下发变频待机策略、验证生效", knowledge_ref: "KB-01" },
  ];

  /* 知识库（历史案例，工单闭环后归档） */
  M.knowledgeBase = [
    { case_id: "KB-01", title: "公共区照明夜间未降档", cause_type: "运行策略不当", disposal: "重置时控并复核 BA 下发", result: "次日恢复，节电约 12%", date: "2026-10-18" },
    { case_id: "KB-02", title: "冷水机组功率异常升高", cause_type: "设备能效劣化", disposal: "清洗冷凝器 + 补冷媒", result: "功率回落 18%", date: "2026-09-27" },
    { case_id: "KB-03", title: "早高峰牵引过载", cause_type: "外部条件变化", disposal: "优化运行图密度", result: "越限点消失", date: "2026-09-12" },
    { case_id: "KB-04", title: "表计接线松动致读数异常", cause_type: "计量链路异常", disposal: "紧固接线并校验", result: "数据恢复正常", date: "2026-10-05" },
    { case_id: "KB-05", title: "商业租户超定额用电", cause_type: "用能行为", disposal: "合同沟通 + 复核倍率", result: "回落到定额内", date: "2026-10-22" },
    { case_id: "KB-06", title: "牵引变压器油温超限", cause_type: "设备能效劣化", disposal: "恢复冷却风机 + 红外测温", result: "油温降至 68℃", date: "2026-08-30" },
    { case_id: "KB-07", title: "母线谐波畸变率偏高", cause_type: "外部条件变化", disposal: "核查整流脉波 + 补偿投运", result: "畸变率降至 3.1%", date: "2026-09-15" },
    { case_id: "KB-08", title: "给水泵夜间基载升高", cause_type: "设备能效劣化", disposal: "检修泵组密封与控制", result: "基载回落 5 kW", date: "2026-10-11" },
  ];

  /* 处置工单（闭环流转：待派单 / 处置中 / 待复核 / 已闭环 / 已升级） */
  M.workOrders = [
    { wo_id: "WO-2026-001", event_id: "E-A-00001", title: "牵引整流机组过载", level: "紧急", line_id: "01", responsibility: "线网", assignee: "牵引专业·李工", status: "处置中", sla_hours: 4, created_at: "2026-11-27T07:42:00+08:00", disposed_at: "", disposal_note: "已核查运行图密度，评估削峰方案", verify_result: "", upgrade_count: 0, timeline: [{ t: "07:42", label: "异常发现", state: "done" }, { t: "07:50", label: "判定：外部条件变化(78%)", state: "done" }, { t: "08:05", label: "派单：线网牵引专业", state: "done" }, { t: "08:30", label: "处置中", state: "active" }] },
    { wo_id: "WO-2026-002", event_id: "E-A-00002", title: "冷水机组功率异常升高", level: "重要", line_id: "01", responsibility: "车站", assignee: "大剧院站·张工", status: "待复核", sla_hours: 8, created_at: "2026-11-27T06:10:00+08:00", disposed_at: "2026-11-27T10:20:00+08:00", disposal_note: "清洗冷凝器、补充冷媒", verify_result: "", upgrade_count: 0, timeline: [{ t: "06:10", label: "异常发现", state: "done" }, { t: "06:20", label: "判定：设备能效劣化(85%)", state: "done" }, { t: "06:35", label: "派单：大剧院站", state: "done" }, { t: "10:20", label: "处置完成，待复核", state: "active" }] },
    { wo_id: "WO-2026-003", event_id: "E-A-00003", title: "公共区照明夜间未降档", level: "一般", line_id: "01", responsibility: "线路", assignee: "1号线机电·王工", status: "已闭环", sla_hours: 24, created_at: "2026-11-26T23:55:00+08:00", disposed_at: "2026-11-27T09:00:00+08:00", disposal_note: "重置时控、复核 BA 下发", verify_result: "消除", upgrade_count: 0, timeline: [{ t: "23:55", label: "异常发现", state: "done" }, { t: "00:10", label: "判定：运行策略不当(90%)", state: "done" }, { t: "00:30", label: "派单：1号线机电", state: "done" }, { t: "09:00", label: "复核消除，闭环", state: "done" }] },
    { wo_id: "WO-2026-004", event_id: "E-A-00004", title: "牵引变压器油温超 75℃", level: "重要", line_id: "03", responsibility: "设备", assignee: "布吉牵变所·赵工", status: "处置中", sla_hours: 6, created_at: "2026-11-27T08:05:00+08:00", disposed_at: "", disposal_note: "恢复冷却风机、安排红外测温", verify_result: "", upgrade_count: 0, timeline: [{ t: "08:05", label: "异常发现", state: "done" }, { t: "08:15", label: "判定：设备能效劣化(82%)", state: "done" }, { t: "08:40", label: "派单：布吉牵变所", state: "done" }, { t: "09:10", label: "处置中", state: "active" }] },
    { wo_id: "WO-2026-005", event_id: "E-A-00005", title: "隧道风机功率因数异常", level: "紧急", line_id: "03", responsibility: "设备", assignee: "待派单", status: "待派单", sla_hours: 4, created_at: "2026-11-26T19:30:00+08:00", disposed_at: "", disposal_note: "", verify_result: "", upgrade_count: 0, timeline: [{ t: "19:30", label: "异常发现", state: "done" }, { t: "19:45", label: "判定：计量链路异常(76%)", state: "done" }, { t: "—", label: "待派单", state: "active" }] },
    { wo_id: "WO-2026-006", event_id: "E-A-00006", title: "商业租户日用电环比超 30%", level: "一般", line_id: "03", responsibility: "车站", assignee: "晒布站·陈工", status: "已闭环", sla_hours: 24, created_at: "2026-11-26T22:00:00+08:00", disposed_at: "2026-11-27T08:30:00+08:00", disposal_note: "合同沟通、复核计量倍率", verify_result: "消除", upgrade_count: 0, timeline: [{ t: "22:00", label: "异常发现", state: "done" }, { t: "22:15", label: "判定：用能行为(88%)", state: "done" }, { t: "22:30", label: "派单：晒布站", state: "done" }, { t: "08:30", label: "复核消除，闭环", state: "done" }] },
    { wo_id: "WO-2026-007", event_id: "E-A-00007", title: "再生制动回馈量下降 41%", level: "重要", line_id: "11", responsibility: "设备", assignee: "车公庙牵变所·孙工", status: "已升级", sla_hours: 6, created_at: "2026-11-27T07:55:00+08:00", disposed_at: "2026-11-27T11:30:00+08:00", disposal_note: "已检查回馈装置，疑似计量接线问题未根本解决", verify_result: "未消除", upgrade_count: 1, timeline: [{ t: "07:55", label: "异常发现", state: "done" }, { t: "08:05", label: "判定：计量链路异常(71%)", state: "done" }, { t: "08:30", label: "派单：车公庙牵变所", state: "done" }, { t: "11:30", label: "复核未消除，升级", state: "alarm" }] },
    { wo_id: "WO-2026-008", event_id: "E-A-00008", title: "商业区装饰照明非营业时段运行", level: "一般", line_id: "11", responsibility: "线路", assignee: "11号线机电·周工", status: "已闭环", sla_hours: 24, created_at: "2026-11-26T23:10:00+08:00", disposed_at: "2026-11-27T09:20:00+08:00", disposal_note: "调整分区控制策略", verify_result: "消除", upgrade_count: 0, timeline: [{ t: "23:10", label: "异常发现", state: "done" }, { t: "23:25", label: "判定：运行策略不当(89%)", state: "done" }, { t: "23:40", label: "派单：11号线机电", state: "done" }, { t: "09:20", label: "复核消除，闭环", state: "done" }] },
    { wo_id: "WO-2026-009", event_id: "E-A-00009", title: "母线谐波畸变率接近限值", level: "重要", line_id: "01", responsibility: "线网", assignee: "供电质量·吴工", status: "待复核", sla_hours: 8, created_at: "2026-11-27T09:20:00+08:00", disposed_at: "2026-11-27T13:00:00+08:00", disposal_note: "核查整流机组脉波、投运无功补偿", verify_result: "", upgrade_count: 0, timeline: [{ t: "09:20", label: "异常发现", state: "done" }, { t: "09:35", label: "判定：外部条件变化(74%)", state: "done" }, { t: "10:00", label: "派单：线网供电质量", state: "done" }, { t: "13:00", label: "处置完成，待复核", state: "active" }] },
    { wo_id: "WO-2026-010", event_id: "E-A-00010", title: "给水泵夜间用电异常升高", level: "一般", line_id: "03", responsibility: "设备", assignee: "翠竹站·郑工", status: "处置中", sla_hours: 24, created_at: "2026-11-26T03:40:00+08:00", disposed_at: "", disposal_note: "检修泵组密封与控制逻辑", verify_result: "", upgrade_count: 0, timeline: [{ t: "03:40", label: "异常发现", state: "done" }, { t: "04:00", label: "判定：设备能效劣化(70%)", state: "done" }, { t: "04:20", label: "派单：翠竹站", state: "done" }, { t: "08:00", label: "处置中", state: "active" }] },
    { wo_id: "WO-2026-011", event_id: "E-A-00011", title: "接触网馈线电流越限 108%", level: "紧急", line_id: "11", responsibility: "线网", assignee: "待派单", status: "待派单", sla_hours: 2, created_at: "2026-11-27T08:32:00+08:00", disposed_at: "", disposal_note: "", verify_result: "", upgrade_count: 0, timeline: [{ t: "08:32", label: "异常发现", state: "done" }, { t: "08:40", label: "判定：外部条件变化(80%)", state: "done" }, { t: "—", label: "待派单", state: "active" }] },
    { wo_id: "WO-2026-012", event_id: "E-A-00013", title: "环控夜间运行功率高于策略值", level: "重要", line_id: "11", responsibility: "线路", assignee: "11号线环控·冯工", status: "已闭环", sla_hours: 8, created_at: "2026-11-27T05:50:00+08:00", disposed_at: "2026-11-27T10:10:00+08:00", disposal_note: "重新下发按需运行策略", verify_result: "消除", upgrade_count: 0, timeline: [{ t: "05:50", label: "异常发现", state: "done" }, { t: "06:00", label: "判定：运行策略不当(84%)", state: "done" }, { t: "06:15", label: "派单：11号线环控", state: "done" }, { t: "10:10", label: "复核消除，闭环", state: "done" }] },
  ];

  /* 计量链路异常（关联真实表计；证据取自 qualityEvents 口径） */
  M.meterLinkCases = [
    { case_id: "ML-01", meter_id: "03TB-HV-001", line_id: "03", location_id: "03TB", issue_type: "接线", symptom: "CT 极性接反", evidence: "功率因数 0.78 vs 同回路 0.92", status: "待处理" },
    { case_id: "ML-02", meter_id: "11CGM-TR-001", line_id: "11", location_id: "11CGM", issue_type: "接线", symptom: "回馈表信号抖动", evidence: "回馈量较昨日 -41%，采样跳变", status: "升级处理中" },
    { case_id: "ML-03", meter_id: "11QHW-WE-001", line_id: "11", location_id: "11QHW", issue_type: "设备故障", symptom: "脉冲重复计数", evidence: "启动次数统计翻倍", status: "待处理" },
    { case_id: "ML-04", meter_id: "01DJY-HV-003", line_id: "01", location_id: "01DJY", issue_type: "施工", symptom: "读数周期缺失", evidence: "近 2 日存在空值", status: "已闭环" },
    { case_id: "ML-05", meter_id: "03BJ-PL-001", line_id: "03", location_id: "03BJ", issue_type: "设备故障", symptom: "满码异常", evidence: "读数触顶 999999.9", status: "已闭环" },
    { case_id: "ML-06", meter_id: "01GM-TR-002", line_id: "01", location_id: "01GM", issue_type: "接线", symptom: "负值读数", evidence: "出现负功率读数", status: "待处理" },
  ];

  /* ==================== 模块 7 · 配置管理增量（只增不改） ==================== */

  /* 智能运维配置项（6 类：终端/通信/采集/计算/告警/权限） */
  M.opsConfig = [
    { id: "OC-T01", category: "终端", name: "终端接入协议白名单", value: "MODBUS / BACnet / OPC UA / IEC 61850", unit: "", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-T02", category: "终端", name: "终端在线心跳间隔", value: "30", unit: "s", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-T03", category: "终端", name: "离线判定阈值", value: "5", unit: "min", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-C01", category: "通信", name: "数据上报周期（常规/重要）", value: "5s / 1s（重要计量）", unit: "", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-C02", category: "通信", name: "断点续传", value: "开启", unit: "", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-C03", category: "通信", name: "通信加密方式", value: "TLS 1.2", unit: "", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-A01", category: "采集", name: "常规采集周期", value: "5", unit: "s", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-A02", category: "采集", name: "重要计量采集周期", value: "1", unit: "s", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-A03", category: "采集", name: "冻结周期", value: "15", unit: "min", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-A04", category: "采集", name: "批量召测并发路数", value: "20", unit: "路", status: "草稿", effective_at: "", operator: "李工" },
    { id: "OC-M01", category: "计算", name: "负荷预测模型版本", value: "v2.3", unit: "", status: "生效", effective_at: "2026-10-01", operator: "李工" },
    { id: "OC-M02", category: "计算", name: "异常诊断模型版本", value: "v1.8", unit: "", status: "生效", effective_at: "2026-10-15", operator: "李工" },
    { id: "OC-M03", category: "计算", name: "环控分域拆分比例", value: "车站 73% / 隧道 27%", unit: "", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-M04", category: "计算", name: "线损核算口径", value: "总进线 − 计量合计", unit: "", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-W01", category: "告警", name: "越限告警阈值", value: "容量 95%", unit: "", status: "生效", effective_at: "2026-11-15", operator: "李工" },
    { id: "OC-W02", category: "告警", name: "误报抑制窗口", value: "10", unit: "min", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-W03", category: "告警", name: "超时升级", value: "SLA 超时自动升级", unit: "", status: "生效", effective_at: "2026-01-01", operator: "王工" },
    { id: "OC-P01", category: "权限", name: "配置变更审批", value: "双人复核", unit: "", status: "生效", effective_at: "2026-01-01", operator: "运维管理员" },
    { id: "OC-P02", category: "权限", name: "数据导出脱敏", value: "开启", unit: "", status: "生效", effective_at: "2026-01-01", operator: "运维管理员" },
    { id: "OC-P03", category: "权限", name: "操作审计保留", value: "180", unit: "天", status: "待审", effective_at: "", operator: "运维管理员" },
  ];

  /* 指标与参数版本化（现行 / 历史） */
  M.metricVersions = [
    { metric_code: "MV-01", metric_name: "单位客运量能耗", version: "v2", formula: "总能耗 ÷ 客运量(万人次)", effective_from: "2026-01-01", status: "现行", change_note: "客运量含换乘折算" },
    { metric_code: "MV-01", metric_name: "单位客运量能耗", version: "v1", formula: "总能耗 ÷ 进站量", effective_from: "2025-01-01", status: "历史", change_note: "旧口径：按进站量" },
    { metric_code: "MV-02", metric_name: "单位运营里程能耗", version: "v1", formula: "总能耗 ÷ 运营里程(万车公里)", effective_from: "2025-01-01", status: "现行", change_note: "" },
    { metric_code: "MV-03", metric_name: "单位建筑面积能耗", version: "v1", formula: "总能耗 ÷ 建筑面积", effective_from: "2025-01-01", status: "现行", change_note: "" },
    { metric_code: "MV-04", metric_name: "冷源系统能效比 COP", version: "v1", formula: "制冷量 ÷ 输入功率", effective_from: "2025-01-01", status: "现行", change_note: "" },
    { metric_code: "MV-05", metric_name: "线损率", version: "v2", formula: "(总进线 − 计量合计) ÷ 总进线", effective_from: "2026-01-01", status: "现行", change_note: "口径统一到线网" },
    { metric_code: "MV-05", metric_name: "线损率", version: "v1", formula: "(进线 − 出线) ÷ 进线", effective_from: "2025-01-01", status: "历史", change_note: "旧口径" },
    { metric_code: "MV-06", metric_name: "牵引网损耗率", version: "v1", formula: "牵引网损耗电量 ÷ 牵引输入电量", effective_from: "2026-01-01", status: "现行", change_note: "" },
    { metric_code: "MV-07", metric_name: "综合部分负荷性能 IPLV", version: "v1", formula: "多负荷率加权 COP", effective_from: "2025-01-01", status: "现行", change_note: "" },
    { metric_code: "MV-08", metric_name: "碳强度(里程)", version: "v1", formula: "碳排放量 ÷ 运营里程", effective_from: "2026-01-01", status: "现行", change_note: "" },
    { metric_code: "MV-09", metric_name: "碳强度(客流)", version: "v1", formula: "碳排放量 ÷ 客运量", effective_from: "2026-01-01", status: "现行", change_note: "" },
  ];

  /* 碳排放因子参数化（版本） */
  M.carbonFactors = [
    { version: "CV-1", factor: 0.5810, region: "南方区域电网", effective_from: "2025-01-01", status: "历史", note: "2025 电网平均因子" },
    { version: "CV-2", factor: 0.5703, region: "南方区域电网", effective_from: "2026-01-01", status: "现行", note: "2026 更新，与碳核算同源" },
    { version: "CV-3", factor: 0.5602, region: "南方区域电网", effective_from: "2026-07-01", status: "待发布", note: "绿电比例提升，待发布" },
  ];

  /* 基准模型版本（条件适配） */
  M.baselineVersions = [
    { version: "BV-1", scope: "全线路 / 车站 / 系统", conditions: "2025 行车组织 · 原屏蔽门 · 埋深基准", effective_from: "2025-01-01", status: "历史", note: "2025 基准" },
    { version: "BV-2", scope: "全线路 / 车站 / 系统", conditions: "2026 行车组织 · 车站埋深/屏蔽门现状", effective_from: "2026-01-01", status: "现行", note: "2026 基准" },
    { version: "BV-3", scope: "1号线", conditions: "行车密度 +8% · 老街站屏蔽门改造", effective_from: "2026-12-01", status: "待生效", note: "运行条件显著变化，重算" },
  ];

  /* 变更审计（可追溯 / 可恢复） */
  M.configAudit = [
    { time: "2026-11-20 09:12", operator: "王工", target: "碳排放因子 CV-2", action: "启用", before: "0.5810", after: "0.5703" },
    { time: "2026-11-18 14:30", operator: "王工", target: "线损率口径", action: "升级 v1→v2", before: "进线−出线", after: "总进线−计量合计" },
    { time: "2026-11-15 10:05", operator: "李工", target: "越限告警阈值", action: "修改", before: "容量 90%", after: "容量 95%" },
    { time: "2026-10-20 16:40", operator: "李工", target: "异常诊断模型版本", action: "升级", before: "v1.7", after: "v1.8" },
    { time: "2026-10-01 08:50", operator: "李工", target: "负荷预测模型版本", action: "升级", before: "v2.2", after: "v2.3" },
    { time: "2026-09-28 11:20", operator: "运维管理员", target: "操作审计保留", action: "提交待审", before: "90 天", after: "180 天" },
    { time: "2026-09-10 15:00", operator: "王工", target: "基准模型 BV-2", action: "启用", before: "BV-1", after: "BV-2" },
    { time: "2026-08-22 13:35", operator: "李工", target: "环控分域拆分比例", action: "修改", before: "车站 75%/隧道 25%", after: "车站 73%/隧道 27%" },
    { time: "2026-08-05 09:40", operator: "王工", target: "批量召测并发路数", action: "新建草稿", before: "—", after: "20 路" },
    { time: "2026-07-30 17:10", operator: "运维管理员", target: "数据导出脱敏", action: "启用", before: "关闭", after: "开启" },
  ];

  /* ==================== 模块 8 · 接口管理增量（只增不改） ==================== */

  /* 接口（状态分布：正常 9 / 告警 2 / 异常 1） */
  M.interfaces = [
    { id: "IF-01", name: "表计直采-MODBUS", protocol: "MODBUS", route: "/modbus/collect", service: "meter-gateway", qps: 320, tps: 280, avg_rt: 42, timeout_rate: 0.2, error_rate: 0.1, status: "正常" },
    { id: "IF-02", name: "表计直采-OPC UA", protocol: "OPC UA", route: "/opcua/subscribe", service: "meter-gateway", qps: 140, tps: 120, avg_rt: 38, timeout_rate: 0.1, error_rate: 0.05, status: "正常" },
    { id: "IF-03", name: "表计直采-IEC 61850", protocol: "IEC 61850", route: "/iec61850/stream", service: "power-gateway", qps: 90, tps: 85, avg_rt: 26, timeout_rate: 0.05, error_rate: 0.02, status: "正常" },
    { id: "IF-04", name: "表计直采-BACnet", protocol: "BACnet", route: "/bacnet/poll", service: "hvac-gateway", qps: 180, tps: 160, avg_rt: 55, timeout_rate: 0.3, error_rate: 0.15, status: "正常" },
    { id: "IF-05", name: "NOCC数据湖-实时", protocol: "Kafka", route: "/datalake/realtime", service: "nocc-adapter", qps: 520, tps: 500, avg_rt: 65, timeout_rate: 0.4, error_rate: 0.2, status: "告警" },
    { id: "IF-06", name: "NOCC数据湖-批量", protocol: "HTTPS", route: "/datalake/batch", service: "nocc-adapter", qps: 8, tps: 8, avg_rt: 1200, timeout_rate: 1.5, error_rate: 0.8, status: "告警" },
    { id: "IF-07", name: "综合监控系统集成", protocol: "TCP/标准协议", route: "/iso/integration", service: "iso-adapter", qps: 260, tps: 240, avg_rt: 48, timeout_rate: 0.2, error_rate: 0.1, status: "正常" },
    { id: "IF-08", name: "电能质量监测", protocol: "MODBUS", route: "/pq/monitor", service: "power-gateway", qps: 60, tps: 58, avg_rt: 35, timeout_rate: 0.1, error_rate: 0.05, status: "正常" },
    { id: "IF-09", name: "客流与运营指标", protocol: "REST", route: "/ops/ridership", service: "ops-adapter", qps: 120, tps: 110, avg_rt: 40, timeout_rate: 0.2, error_rate: 0.1, status: "正常" },
    { id: "IF-10", name: "碳排放对外报送", protocol: "REST", route: "/carbon/report", service: "carbon-adapter", qps: 15, tps: 15, avg_rt: 220, timeout_rate: 0.5, error_rate: 0.4, status: "正常" },
    { id: "IF-11", name: "主题库发布", protocol: "Kafka", route: "/topic/publish", service: "topic-bus", qps: 75, tps: 70, avg_rt: 30, timeout_rate: 0.1, error_rate: 0.05, status: "正常" },
    { id: "IF-12", name: "移动端查询", protocol: "HTTPS", route: "/mobile/query", service: "api-gateway", qps: 210, tps: 200, avg_rt: 58, timeout_rate: 2.1, error_rate: 1.8, status: "异常" },
  ];

  /* 网关微服务路由规则 */
  M.routeRules = [
    { id: "RR-01", service: "meter-gateway", path: "/modbus/collect", target: "meter-gw-01:8080", weight: 100, timeout_ms: 3000, retry: 2, status: "正常" },
    { id: "RR-02", service: "meter-gateway", path: "/opcua/subscribe", target: "meter-gw-02:8080", weight: 100, timeout_ms: 3000, retry: 2, status: "正常" },
    { id: "RR-03", service: "hvac-gateway", path: "/bacnet/poll", target: "hvac-gw-01:8080", weight: 80, timeout_ms: 5000, retry: 1, status: "正常" },
    { id: "RR-04", service: "nocc-adapter", path: "/datalake/*", target: "nocc-gw-01:9000", weight: 60, timeout_ms: 10000, retry: 3, status: "告警" },
    { id: "RR-05", service: "api-gateway", path: "/mobile/*", target: "api-pool:8443", weight: 100, timeout_ms: 5000, retry: 2, status: "告警" },
    { id: "RR-06", service: "carbon-adapter", path: "/carbon/*", target: "carbon-gw-01:8080", weight: 50, timeout_ms: 8000, retry: 2, status: "正常" },
  ];

  /* 主题库子域（≥5，标书原名） */
  M.topicDomains = [
    { id: "TD-01", name: "车站环控与隧道通风", topic_count: 8, fields: ["车站/系统/设备", "温度/湿度/CO₂", "冷源 COP", "风机运行状态", "隧道风速"], update_freq: "5s", status: "已发布", subscribers: 4 },
    { id: "TD-02", name: "供电损耗与电能质量", topic_count: 6, fields: ["主变/牵变/分区", "有功/无功", "功率因数", "谐波 THD", "线损率"], update_freq: "1min", status: "已发布", subscribers: 3 },
    { id: "TD-03", name: "车辆段用能", topic_count: 4, fields: ["车辆段/设施", "检修用电", "照明/空调", "洗车/辅助"], update_freq: "15min", status: "发布中", subscribers: 2 },
    { id: "TD-04", name: "客流与运营指标", topic_count: 5, fields: ["线路/车站", "客运量", "运营里程", "车公里", "行车间隔"], update_freq: "5min", status: "已发布", subscribers: 5 },
    { id: "TD-05", name: "碳排放", topic_count: 4, fields: ["层级", "电量", "排放因子", "排放量", "碳强度"], update_freq: "1h", status: "未发布", subscribers: 0 },
  ];

  /* ==================== 模块 4 · 关联建模分析增量（只增不改） ==================== */

  /* 负荷预测：短期 24h(15min) 四级建模 */
  (function () {
    var rndF = mulberry32("forecast24h");
    var LEVELS = [
      { level: "线网", scope: "全线网", base: 143400 },
      { level: "线路", scope: "1号线", base: 52400 },
      { level: "车站", scope: "大剧院站", base: 15700 },
      { level: "系统", scope: "1号线牵引系统", base: 29000 },
    ];
    M.forecast24h = LEVELS.map(function (lv) {
      var points = [];
      for (var p = 0; p < 96; p++) {
        var h = p / 4;
        var shape = (h < 7 || h > 20) ? 0.55 : (h < 9.5 ? 0.95 : (h < 17 ? 0.62 : 1.05));
        var pred = Math.round(lv.base * shape * (0.95 + rndF() * 0.1));
        var actual = Math.round(lv.base * shape * (0.92 + rndF() * 0.16));
        points.push({ t: pad(Math.floor(h)) + ":" + ((p % 4) * 15 === 0 ? "00" : (p % 4) * 15), pred_kw: pred, actual_kw: actual });
      }
      var mape = +(points.reduce(function (s, x) { return s + Math.abs(x.pred_kw - x.actual_kw) / x.actual_kw; }, 0) / 96 * 100).toFixed(1);
      return { level: lv.level, scope: lv.scope, mape: mape, points: points };
    });
  })();

  /* 负荷预测：中期 7 天 */
  M.forecastMedium = LINES.map(function (L) {
    var rnd = mulberry32("fm-" + L.line_id);
    return { line_id: L.line_id, points: (function () {
      var pts = [];
      for (var d = 0; d < 7; d++) {
        pts.push({ day: "D+" + d, pred_kwh: Math.round(L.daily_kwh * (0.95 + rnd() * 0.1)), actual_kwh: Math.round(L.daily_kwh * (0.93 + rnd() * 0.14)) });
      }
      return pts;
    })() };
  });

  /* 负荷预测：长期 12 月 */
  M.forecastLong = LINES.map(function (L) {
    var rnd = mulberry32("fl-" + L.line_id);
    return { line_id: L.line_id, points: MONTHS.map(function (m) {
      return { month: m, pred_kwh: Math.round(L.daily_kwh * 30 * (0.96 + rnd() * 0.08)), actual_kwh: Math.round(L.daily_kwh * 30 * (0.94 + rnd() * 0.12)) };
    }) };
  });

  /* 负荷预测：典型场景 */
  (function () {
    var SCEN = [["常态", "工作日典型"], ["节假日大客流", "大客流 +18%"], ["极端气象", "高温/暴雨"], ["检修停运", "牵引检修·区间停运"]];
    M.forecastScenario = SCEN.map(function (s, i) {
      var rnd = mulberry32("fs-" + i);
      var factor = i === 1 ? 1.18 : i === 2 ? 1.12 : i === 3 ? 0.82 : 1;
      var pts = [];
      for (var h = 0; h < 24; h++) {
        var shape = (h < 7 || h > 20) ? 0.55 : (h < 9.5 ? 0.95 : (h < 17 ? 0.62 : 1.05));
        pts.push({ h: pad(h) + ":00", pred_kw: Math.round(143400 * shape * factor * (0.95 + rnd() * 0.1)) });
      }
      return { scenario: s[0], desc: s[1], points: pts };
    });
  })();

  /* 模型漂移监测：12 周 mape */
  (function () {
    var rnd = mulberry32("drift");
    M.forecastDrift = [];
    for (var w = 0; w < 12; w++) {
      M.forecastDrift.push({ week: "W" + (w + 1), mape: +(6.6 + w * 0.16 + (rnd() - 0.5) * 0.5).toFixed(2), threshold: 8 });
    }
  })();

  /* 用能异常诊断案例（基准/横向/纵向 三对比 + 5 类成因） */
  M.diagnosisCases = [
    { case_id: "DC-01", scope: "大剧院站 · 冷水机组", metric: "功率 kW", baseline: 142, horizontal: 175, vertical: 23, cause_type: "设备能效劣化", confidence: 85, suggestion: "清洗冷凝器、补充冷媒" },
    { case_id: "DC-02", scope: "3号线 · 牵引系统", metric: "越限次数", baseline: 0, horizontal: 2, vertical: 2, cause_type: "外部条件变化", confidence: 80, suggestion: "核对运行图密度、评估削峰" },
    { case_id: "DC-03", scope: "老街站 · 公共照明", metric: "夜间功率 kW", baseline: 8, horizontal: 12, vertical: 50, cause_type: "运行策略不当", confidence: 90, suggestion: "重置时控、复核 BA 下发" },
    { case_id: "DC-04", scope: "车公庙站 · 商业租户", metric: "月电量 kWh", baseline: 3200, horizontal: 4180, vertical: 31, cause_type: "用能行为", confidence: 88, suggestion: "预警租户、复核计量倍率" },
    { case_id: "DC-05", scope: "11号线 · 给水泵", metric: "夜间基载 kW", baseline: 8, horizontal: 13, vertical: 63, cause_type: "设备能效劣化", confidence: 70, suggestion: "检修泵组密封与控制逻辑" },
    { case_id: "DC-06", scope: "田贝站 · 隧道风机", metric: "功率因数", baseline: 0.92, horizontal: 0.78, vertical: -15, cause_type: "计量链路异常", confidence: 76, suggestion: "核查 CT 极性、校验接线" },
    { case_id: "DC-07", scope: "1号线 · 主变母线", metric: "谐波 THD %", baseline: 3.1, horizontal: 4.8, vertical: 55, cause_type: "外部条件变化", confidence: 74, suggestion: "核查整流脉波、投运无功补偿" },
    { case_id: "DC-08", scope: "南山站 · 电扶梯", metric: "低峰功率 kW", baseline: 6, horizontal: 11, vertical: 83, cause_type: "运行策略不当", confidence: 92, suggestion: "下发变频待机策略并验证" },
  ];

  /* 节能归因分解（剥离 客流/气温/行车组织） */
  M.savingAttribution = [
    { line_id: "01", total_saved: 3240000, passenger_adj: 260000, weather_adj: 180000, ops_adj: 120000, net_saved: 2680000 },
    { line_id: "03", total_saved: 2410000, passenger_adj: 210000, weather_adj: 150000, ops_adj: 90000, net_saved: 1960000 },
    { line_id: "11", total_saved: 1680000, passenger_adj: 140000, weather_adj: 110000, ops_adj: 60000, net_saved: 1370000 },
  ];

  /* 设备健康（4 类 × 3 线 = 12 台） */
  M.devices = [
    { device_id: "DV-0101", name: "大剧院站 1#整流变压器", type: "变压器", line_id: "01", location: "大剧院站", commissioned: "2014-06", health_score: 82, remaining_life_months: 46, risk: "正常", status: "运行中" },
    { device_id: "DV-0102", name: "大剧院站 1#冷水机组变频器", type: "变频器", line_id: "01", location: "大剧院站", commissioned: "2016-03", health_score: 68, remaining_life_months: 22, risk: "关注", status: "运行中" },
    { device_id: "DV-0103", name: "大剧院站 1#马达保护器", type: "马保", line_id: "01", location: "大剧院站", commissioned: "2017-09", health_score: 91, remaining_life_months: 74, risk: "正常", status: "运行中" },
    { device_id: "DV-0104", name: "大剧院站 1#软启动器", type: "软启", line_id: "01", location: "大剧院站", commissioned: "2018-05", health_score: 55, remaining_life_months: 12, risk: "预警", status: "预警" },
    { device_id: "DV-0301", name: "布吉站 1#整流变压器", type: "变压器", line_id: "03", location: "布吉站", commissioned: "2013-12", health_score: 75, remaining_life_months: 34, risk: "关注", status: "运行中" },
    { device_id: "DV-0302", name: "布吉站 2#冷水机组变频器", type: "变频器", line_id: "03", location: "布吉站", commissioned: "2016-08", health_score: 84, remaining_life_months: 51, risk: "正常", status: "运行中" },
    { device_id: "DV-0303", name: "翠竹站 1#马达保护器", type: "马保", line_id: "03", location: "翠竹站", commissioned: "2017-02", health_score: 88, remaining_life_months: 66, risk: "正常", status: "运行中" },
    { device_id: "DV-0304", name: "田贝站 1#软启动器", type: "软启", line_id: "03", location: "田贝站", commissioned: "2018-11", health_score: 71, remaining_life_months: 28, risk: "关注", status: "运行中" },
    { device_id: "DV-1101", name: "车公庙站 1#整流变压器", type: "变压器", line_id: "11", location: "车公庙站", commissioned: "2016-06", health_score: 90, remaining_life_months: 71, risk: "正常", status: "运行中" },
    { device_id: "DV-1102", name: "福田站 1#冷水机组变频器", type: "变频器", line_id: "11", location: "福田站", commissioned: "2016-11", health_score: 62, remaining_life_months: 18, risk: "预警", status: "预警" },
    { device_id: "DV-1103", name: "南山站 1#马达保护器", type: "马保", line_id: "11", location: "南山站", commissioned: "2017-07", health_score: 93, remaining_life_months: 80, risk: "正常", status: "运行中" },
    { device_id: "DV-1104", name: "前海湾站 1#软启动器", type: "软启", line_id: "11", location: "前海湾站", commissioned: "2019-01", health_score: 79, remaining_life_months: 39, risk: "正常", status: "运行中" },
  ];

  /* 设备健康趋势（4 台代表设备 × 12 月） */
  (function () {
    var reps = ["DV-0104", "DV-0102", "DV-1102", "DV-0304"];
    var base = { "DV-0104": 78, "DV-0102": 80, "DV-1102": 82, "DV-0304": 84 };
    M.deviceHealthTrend = reps.map(function (id) {
      var rnd = mulberry32("dh-" + id);
      var pts = [];
      for (var i = 0; i < 12; i++) {
        pts.push({ month: MONTHS[i], score: Math.max(40, Math.round(base[id] - i * (id === "DV-0104" ? 2.0 : id === "DV-1102" ? 1.7 : 0.8) + (rnd() - 0.5) * 3)) });
      }
      return { device_id: id, points: pts };
    });
  })();

  /* 客流环控耦合（12 站） */
  M.couplingAnalysis = [
    { station_id: "01DJY", passenger_heat_kw: 210, outdoor_temp: 30.2, chiller_load_pct: 72, piston_wind: 0.34, fan_reduction_hours: 3.5, suggestion: "平峰可减开 1 台隧道风机" },
    { station_id: "01GM", passenger_heat_kw: 168, outdoor_temp: 30.0, chiller_load_pct: 65, piston_wind: 0.31, fan_reduction_hours: 2.8, suggestion: "优化冷源群控" },
    { station_id: "01LH", passenger_heat_kw: 262, outdoor_temp: 30.5, chiller_load_pct: 84, piston_wind: 0.28, fan_reduction_hours: 2.2, suggestion: "大客流站，维持全开" },
    { station_id: "01LJ", passenger_heat_kw: 150, outdoor_temp: 30.1, chiller_load_pct: 88, piston_wind: 0.22, fan_reduction_hours: 1.5, suggestion: "无屏蔽门，检查出入口漏风" },
    { station_id: "03BJ", passenger_heat_kw: 238, outdoor_temp: 30.4, chiller_load_pct: 76, piston_wind: 0.30, fan_reduction_hours: 3.0, suggestion: "平峰减开 1 台组合空调箱" },
    { station_id: "03CZ", passenger_heat_kw: 118, outdoor_temp: 29.8, chiller_load_pct: 58, piston_wind: 0.36, fan_reduction_hours: 4.2, suggestion: "可减开 2 台风机" },
    { station_id: "03SB", passenger_heat_kw: 156, outdoor_temp: 30.1, chiller_load_pct: 70, piston_wind: 0.33, fan_reduction_hours: 3.3, suggestion: "按需通风策略" },
    { station_id: "03TB", passenger_heat_kw: 102, outdoor_temp: 29.7, chiller_load_pct: 86, piston_wind: 0.27, fan_reduction_hours: 1.8, suggestion: "检查冷源与风机匹配" },
    { station_id: "11CGM", passenger_heat_kw: 224, outdoor_temp: 30.6, chiller_load_pct: 74, piston_wind: 0.32, fan_reduction_hours: 3.1, suggestion: "埋深大，注意温差" },
    { station_id: "11FT", passenger_heat_kw: 276, outdoor_temp: 30.7, chiller_load_pct: 80, piston_wind: 0.29, fan_reduction_hours: 2.5, suggestion: "换乘站，维持策略" },
    { station_id: "11NS", passenger_heat_kw: 140, outdoor_temp: 29.9, chiller_load_pct: 62, piston_wind: 0.37, fan_reduction_hours: 4.0, suggestion: "可减开 2 台风机" },
    { station_id: "11QHW", passenger_heat_kw: 152, outdoor_temp: 30.0, chiller_load_pct: 68, piston_wind: 0.35, fan_reduction_hours: 3.6, suggestion: "按需通风策略" },
  ];

  /* 供电损耗与电能质量关联（分区） */
  M.powerQuality = [
    { zone_id: "PQ-01", zone: "罗湖主变电所", type: "主变", line_id: "01", loss_rate: 1.2, power_factor: 0.93, thd: 3.1, compensation: "正常", weakness: "" },
    { zone_id: "PQ-02", zone: "国贸牵引变电所", type: "牵变", line_id: "01", loss_rate: 1.5, power_factor: 0.91, thd: 3.8, compensation: "正常", weakness: "" },
    { zone_id: "PQ-03", zone: "老街牵引变电所", type: "牵变", line_id: "01", loss_rate: 1.7, power_factor: 0.89, thd: 4.2, compensation: "投运异常", weakness: "无功补偿投切异常" },
    { zone_id: "PQ-04", zone: "1号线中压环网", type: "中压环网", line_id: "01", loss_rate: 0.9, power_factor: 0.90, thd: 3.5, compensation: "正常", weakness: "" },
    { zone_id: "PQ-05", zone: "布吉主变电所", type: "主变", line_id: "03", loss_rate: 1.4, power_factor: 0.90, thd: 4.8, compensation: "正常", weakness: "谐波接近限值" },
    { zone_id: "PQ-06", zone: "田贝牵引变电所", type: "牵变", line_id: "03", loss_rate: 1.8, power_factor: 0.88, thd: 4.5, compensation: "投运异常", weakness: "谐波治理薄弱" },
    { zone_id: "PQ-07", zone: "3号线中压环网", type: "中压环网", line_id: "03", loss_rate: 1.0, power_factor: 0.89, thd: 4.0, compensation: "正常", weakness: "" },
    { zone_id: "PQ-08", zone: "福田主变电所", type: "主变", line_id: "11", loss_rate: 1.3, power_factor: 0.92, thd: 2.9, compensation: "正常", weakness: "" },
    { zone_id: "PQ-09", zone: "车公庙牵引变电所", type: "牵变", line_id: "11", loss_rate: 1.6, power_factor: 0.90, thd: 3.6, compensation: "正常", weakness: "" },
    { zone_id: "PQ-10", zone: "11号线中压环网", type: "中压环网", line_id: "11", loss_rate: 0.8, power_factor: 0.91, thd: 3.2, compensation: "正常", weakness: "" },
  ];

  /* 用能与运营指标耦合（3 线 × 高峰/平峰） */
  M.opsCoupling = [
    { line_id: "01", period: "高峰", unit_passenger_kwh: 4.52, unit_km_kwh: 6.8, per_ride_traction_kwh: 1.82, per_ride_power_kwh: 1.05, spike_flag: false, spike_cause: "" },
    { line_id: "01", period: "平峰", unit_passenger_kwh: 5.31, unit_km_kwh: 7.4, per_ride_traction_kwh: 2.05, per_ride_power_kwh: 1.18, spike_flag: false, spike_cause: "" },
    { line_id: "03", period: "高峰", unit_passenger_kwh: 4.98, unit_km_kwh: 7.1, per_ride_traction_kwh: 1.95, per_ride_power_kwh: 1.12, spike_flag: true, spike_cause: "客流激增" },
    { line_id: "03", period: "平峰", unit_passenger_kwh: 5.72, unit_km_kwh: 7.8, per_ride_traction_kwh: 2.16, per_ride_power_kwh: 1.24, spike_flag: false, spike_cause: "" },
    { line_id: "11", period: "高峰", unit_passenger_kwh: 5.15, unit_km_kwh: 7.6, per_ride_traction_kwh: 2.02, per_ride_power_kwh: 1.19, spike_flag: false, spike_cause: "" },
    { line_id: "11", period: "平峰", unit_passenger_kwh: 5.88, unit_km_kwh: 8.1, per_ride_traction_kwh: 2.22, per_ride_power_kwh: 1.28, spike_flag: true, spike_cause: "设备故障" },
  ];

  /* ==================== 模块 3 · 能源报告增量（只增不改） ==================== */

  /* 报告清单（分层分专业 + 审核状态流转） */
  M.reports = [
    { report_id: "R-001", title: "线网用能评估报告", category: "线网用能评估", period: "月", level: "线网", period_label: "2026-11", status: "已确认", generated_at: "2026-11-26 08:00", generator: "自动", size_kb: 2450 },
    { report_id: "R-002", title: "线路用能评估报告 · 1号线", category: "线路用能评估", period: "月", level: "线路", period_label: "2026-11", status: "已确认", generated_at: "2026-11-26 08:00", generator: "自动", size_kb: 1830 },
    { report_id: "R-003", title: "线路用能评估报告 · 3号线", category: "线路用能评估", period: "月", level: "线路", period_label: "2026-11", status: "已审核", generated_at: "2026-11-26 08:00", generator: "自动", size_kb: 1760 },
    { report_id: "R-004", title: "线路用能评估报告 · 11号线", category: "线路用能评估", period: "月", level: "线路", period_label: "2026-11", status: "已审核", generated_at: "2026-11-26 08:00", generator: "自动", size_kb: 1690 },
    { report_id: "R-005", title: "车站用能异常分析报告 · 大剧院站", category: "车站异常分析", period: "周", level: "车站", period_label: "2026-W47", status: "已确认", generated_at: "2026-11-25 08:00", generator: "自动", size_kb: 950 },
    { report_id: "R-006", title: "车站用能异常分析报告 · 布吉站", category: "车站异常分析", period: "周", level: "车站", period_label: "2026-W47", status: "校验中", generated_at: "2026-11-25 08:00", generator: "自动", size_kb: 880 },
    { report_id: "R-007", title: "冷源系统专项能效评估报告", category: "专项能效评估", period: "季", level: "专项", period_label: "2026-Q3", status: "已确认", generated_at: "2026-10-05 09:00", generator: "自动", size_kb: 1420 },
    { report_id: "R-008", title: "牵引系统专项能效评估报告", category: "专项能效评估", period: "季", level: "专项", period_label: "2026-Q3", status: "已审核", generated_at: "2026-10-05 09:00", generator: "自动", size_kb: 1380 },
    { report_id: "R-009", title: "碳排放报告 · 线网", category: "碳排放", period: "月", level: "线网", period_label: "2026-11", status: "已确认", generated_at: "2026-11-26 08:00", generator: "自动", size_kb: 1160 },
    { report_id: "R-010", title: "碳排放报告 · 1号线", category: "碳排放", period: "月", level: "线路", period_label: "2026-11", status: "已审核", generated_at: "2026-11-26 08:00", generator: "自动", size_kb: 980 },
    { report_id: "R-011", title: "碳减排台账", category: "碳排放", period: "月", level: "线网", period_label: "2026-11", status: "已确认", generated_at: "2026-11-26 08:00", generator: "自动", size_kb: 720 },
    { report_id: "R-012", title: "节能效果验证报告 · 环控变频改造", category: "节能验证", period: "年", level: "专项", period_label: "2026", status: "已确认", generated_at: "2026-10-22 10:00", generator: "人工", size_kb: 890 },
    { report_id: "R-013", title: "节能效果验证报告 · 照明LED改造", category: "节能验证", period: "年", level: "专项", period_label: "2026", status: "已确认", generated_at: "2026-09-18 10:00", generator: "人工", size_kb: 760 },
    { report_id: "R-014", title: "线网用能评估报告", category: "线网用能评估", period: "季", level: "线网", period_label: "2026-Q4", status: "草稿", generated_at: "2026-11-27 09:00", generator: "自动", size_kb: 0 },
    { report_id: "R-015", title: "线网用能评估报告", category: "线网用能评估", period: "月", level: "线网", period_label: "2026-10", status: "已归档", generated_at: "2026-10-31 08:00", generator: "自动", size_kb: 2350 },
  ];

  /* 报告模板（格式统一 · 术语标准 · 符合国家规范） */
  M.reportTemplates = [
    { template_id: "TP-01", name: "线网用能评估报告模板", category: "线网用能评估", fields: ["总能耗", "分域构成", "同比/环比", "线路对标"], standard: "GB/T 能源统计规范", status: "启用" },
    { template_id: "TP-02", name: "线路用能评估报告模板", category: "线路用能评估", fields: ["线路能耗", "峰平谷", "分系统", "策略执行"], standard: "GB/T 能源统计规范", status: "启用" },
    { template_id: "TP-03", name: "车站用能异常分析报告模板", category: "车站异常分析", fields: ["异常清单", "成因分析", "处置闭环"], standard: "企业异常管理规范", status: "启用" },
    { template_id: "TP-04", name: "专项能效评估报告模板", category: "专项能效评估", fields: ["能效指标", "COP/IPLV", "对标", "建议"], standard: "GB/T 50050", status: "启用" },
    { template_id: "TP-05", name: "碳排放报告模板", category: "碳排放", fields: ["排放量", "碳强度", "减排台账", "折算过程"], standard: "碳排放核算指南", status: "启用" },
    { template_id: "TP-06", name: "节能效果验证报告模板", category: "节能验证", fields: ["基线", "实际", "归因节能量", "验证结论"], standard: "节能测量与验证规范", status: "启用" },
  ];

  /* 碳减排台账（原始数据 + 折算过程） */
  M.carbonLedger = [
    { ledger_id: "CL-01", line_id: "01", period: "2026-11", source: "再生制动回馈", energy_kwh: 152000, factor: 0.5703, tco2e: 86.7, raw_data: ["回馈电量 152,000 kWh", "再生装置运行率 96%"], calc_process: ["减排量 = 回馈电量 × 排放因子", "= 152000 × 0.5703 ÷ 1000"], status: "已核验" },
    { ledger_id: "CL-02", line_id: "01", period: "2026-11", source: "环控变频改造", energy_kwh: 86000, factor: 0.5703, tco2e: 49.1, raw_data: ["改造前后电表差值 86,000 kWh", "运行工况一致"], calc_process: ["减排量 = 节电量 × 排放因子"], status: "已核验" },
    { ledger_id: "CL-03", line_id: "01", period: "2026-11", source: "照明 LED 改造", energy_kwh: 42000, factor: 0.5703, tco2e: 24.0, raw_data: ["LED 改造节电量 42,000 kWh"], calc_process: ["减排量 = 节电量 × 排放因子"], status: "已核验" },
    { ledger_id: "CL-04", line_id: "03", period: "2026-11", source: "牵引节能运行图优化", energy_kwh: 145000, factor: 0.5703, tco2e: 82.7, raw_data: ["牵引节电量 145,000 kWh"], calc_process: ["减排量 = 节电量 × 排放因子"], status: "已核验" },
    { ledger_id: "CL-05", line_id: "03", period: "2026-11", source: "冷水机组群控优化", energy_kwh: 38000, factor: 0.5703, tco2e: 21.7, raw_data: ["冷源节电量 38,000 kWh"], calc_process: ["减排量 = 节电量 × 排放因子"], status: "已核验" },
    { ledger_id: "CL-06", line_id: "11", period: "2026-11", source: "通风按需运行策略", energy_kwh: 52000, factor: 0.5703, tco2e: 29.7, raw_data: ["风机节电量 52,000 kWh"], calc_process: ["减排量 = 节电量 × 排放因子"], status: "待核验" },
    { ledger_id: "CL-07", line_id: "11", period: "2026-11", source: "绿电采购", energy_kwh: 300000, factor: 0.5703, tco2e: 171.1, raw_data: ["绿电采购量 300,000 kWh", "绿证编号 GD-2026-118"], calc_process: ["减排量 = 绿电电量 × 排放因子"], status: "已核验" },
    { ledger_id: "CL-08", line_id: "11", period: "2026-11", source: "牵引变压器经济运行", energy_kwh: 68000, factor: 0.5703, tco2e: 38.8, raw_data: ["牵引变压器节电量 68,000 kWh"], calc_process: ["减排量 = 节电量 × 排放因子"], status: "待核验" },
  ];

  /* 节能效果验证报告（验收/结算/碳减排量认定依据） */
  M.savingVerify = [
    { verify_id: "SV-01", project: "车站环控系统变频改造", line_id: "01", baseline_kwh: 5200000, actual_kwh: 4288000, saved_kwh: 912000, attributed_kwh: 880000, verify_result: "通过", verify_date: "2026-10-20", basis: "结算" },
    { verify_id: "SV-02", project: "照明 LED 改造与智能调光", line_id: "01", baseline_kwh: 2100000, actual_kwh: 1662000, saved_kwh: 438000, attributed_kwh: 425000, verify_result: "通过", verify_date: "2026-09-15", basis: "验收" },
    { verify_id: "SV-03", project: "再生制动能量回馈利用", line_id: "01", baseline_kwh: 8900000, actual_kwh: 7352000, saved_kwh: 1548000, attributed_kwh: 1490000, verify_result: "通过", verify_date: "2026-11-10", basis: "碳减排量认定" },
    { verify_id: "SV-04", project: "牵引节能运行图优化", line_id: "03", baseline_kwh: 7600000, actual_kwh: 6670000, saved_kwh: 930000, attributed_kwh: 898000, verify_result: "通过", verify_date: "2026-10-28", basis: "结算" },
    { verify_id: "SV-05", project: "冷水机组群控优化", line_id: "03", baseline_kwh: 2400000, actual_kwh: 1999000, saved_kwh: 401000, attributed_kwh: 388000, verify_result: "通过", verify_date: "2026-08-30", basis: "验收" },
    { verify_id: "SV-06", project: "通风系统按需运行策略", line_id: "11", baseline_kwh: 3100000, actual_kwh: 2866000, saved_kwh: 234000, attributed_kwh: 226000, verify_result: "通过", verify_date: "2026-11-05", basis: "碳减排量认定" },
  ];

  /* ==================== 模块 5 · 性能管理增量（只增不改） ==================== */

  /* 基准维度（≥8 项，权重） */
  M.baselineDimensions = [
    { id: "BD-01", dimension: "车站类型（地下/高架）", weight: 0.15, tip: "车站为地下站或高架站，能耗基准不同" },
    { id: "BD-02", dimension: "车站埋深", weight: 0.12, tip: "埋深影响环控与提升能耗" },
    { id: "BD-03", dimension: "车站规模与出入口数量", weight: 0.13, tip: "规模与出入口影响冷负荷" },
    { id: "BD-04", dimension: "屏蔽门形式", weight: 0.12, tip: "全高/半高屏蔽门影响区间空调负荷" },
    { id: "BD-05", dimension: "客流强度", weight: 0.18, tip: "客流强度影响牵引与环控能耗" },
    { id: "BD-06", dimension: "气候分区", weight: 0.10, tip: "气候分区影响冷源负荷" },
    { id: "BD-07", dimension: "站间距与坡道条件", weight: 0.12, tip: "站间距与坡道影响牵引能耗" },
    { id: "BD-08", dimension: "车辆段与综合基地配置", weight: 0.08, tip: "车辆段与基地配置影响辅助能耗" },
  ];

  /* 定额执行（3 线路 + 12 车站；偏差超限区分 管理/设备/外部条件 原因） */
  M.baselineQuota = [
    { id: "BQ-L01", level: "线路", scope: "1号线", line_id: "01", baseline_kwh: 86800000, quota_kwh: 89000000, actual_kwh: 87200000, deviation_pct: -2.0, status: "正常", reason: "" },
    { id: "BQ-L03", level: "线路", scope: "3号线", line_id: "03", baseline_kwh: 75900000, quota_kwh: 78000000, actual_kwh: 79600000, deviation_pct: 2.1, status: "超限", reason: "管理原因" },
    { id: "BQ-L11", level: "线路", scope: "11号线", line_id: "11", baseline_kwh: 64200000, quota_kwh: 65500000, actual_kwh: 65100000, deviation_pct: -0.6, status: "正常", reason: "" },
    { id: "BQ-S01", level: "车站", scope: "大剧院站", line_id: "01", baseline_kwh: 6900000, quota_kwh: 7100000, actual_kwh: 7050000, deviation_pct: -0.7, status: "正常", reason: "" },
    { id: "BQ-S02", level: "车站", scope: "国贸站", line_id: "01", baseline_kwh: 5600000, quota_kwh: 5800000, actual_kwh: 5750000, deviation_pct: -0.9, status: "正常", reason: "" },
    { id: "BQ-S03", level: "车站", scope: "罗湖站", line_id: "01", baseline_kwh: 8700000, quota_kwh: 8900000, actual_kwh: 8950000, deviation_pct: 0.6, status: "正常", reason: "" },
    { id: "BQ-S04", level: "车站", scope: "老街站", line_id: "01", baseline_kwh: 5500000, quota_kwh: 5700000, actual_kwh: 5850000, deviation_pct: 2.6, status: "超限", reason: "设备原因" },
    { id: "BQ-S05", level: "车站", scope: "布吉站", line_id: "03", baseline_kwh: 7800000, quota_kwh: 8000000, actual_kwh: 7950000, deviation_pct: -0.6, status: "正常", reason: "" },
    { id: "BQ-S06", level: "车站", scope: "翠竹站", line_id: "03", baseline_kwh: 5200000, quota_kwh: 5400000, actual_kwh: 5350000, deviation_pct: -0.9, status: "正常", reason: "" },
    { id: "BQ-S07", level: "车站", scope: "晒布站", line_id: "03", baseline_kwh: 5500000, quota_kwh: 5700000, actual_kwh: 5650000, deviation_pct: -0.9, status: "正常", reason: "" },
    { id: "BQ-S08", level: "车站", scope: "田贝站", line_id: "03", baseline_kwh: 4800000, quota_kwh: 5000000, actual_kwh: 5200000, deviation_pct: 4.0, status: "超限", reason: "管理原因" },
    { id: "BQ-S09", level: "车站", scope: "车公庙站", line_id: "11", baseline_kwh: 9500000, quota_kwh: 9800000, actual_kwh: 9750000, deviation_pct: -0.5, status: "正常", reason: "" },
    { id: "BQ-S10", level: "车站", scope: "福田站", line_id: "11", baseline_kwh: 10500000, quota_kwh: 10800000, actual_kwh: 10750000, deviation_pct: -0.5, status: "正常", reason: "" },
    { id: "BQ-S11", level: "车站", scope: "南山站", line_id: "11", baseline_kwh: 6000000, quota_kwh: 6200000, actual_kwh: 6150000, deviation_pct: -0.8, status: "正常", reason: "" },
    { id: "BQ-S12", level: "车站", scope: "前海湾站", line_id: "11", baseline_kwh: 6800000, quota_kwh: 7000000, actual_kwh: 7250000, deviation_pct: 3.6, status: "超限", reason: "外部条件原因" },
  ];

  /* 跨线路对标（9 项指标） */
  M.benchmark = [
    { line_id: "01", unit_passenger_kwh: 4.52, unit_km_kwh: 6.8, unit_area_kwh: 22.5, cop: 4.6, iplv: 5.1, transport_coeff: 0.32, cooling_approach: 3.8, loss_rate: 2.9, traction_loss_rate: 1.6 },
    { line_id: "03", unit_passenger_kwh: 4.98, unit_km_kwh: 7.1, unit_area_kwh: 24.8, cop: 4.3, iplv: 4.8, transport_coeff: 0.35, cooling_approach: 4.5, loss_rate: 3.4, traction_loss_rate: 1.9 },
    { line_id: "11", unit_passenger_kwh: 5.15, unit_km_kwh: 7.6, unit_area_kwh: 26.2, cop: 5.2, iplv: 5.7, transport_coeff: 0.28, cooling_approach: 3.2, loss_rate: 3.1, traction_loss_rate: 1.7 },
  ];

  /* 车站级对标（12 站） */
  M.benchmarkStation = [
    { station_id: "01DJY", unit_area_kwh: 21.8, unit_passenger_kwh: 4.38, cop: 4.8 },
    { station_id: "01GM", unit_area_kwh: 22.1, unit_passenger_kwh: 4.55, cop: 4.6 },
    { station_id: "01LH", unit_area_kwh: 23.5, unit_passenger_kwh: 4.32, cop: 4.5 },
    { station_id: "01LJ", unit_area_kwh: 24.3, unit_passenger_kwh: 5.05, cop: 4.2 },
    { station_id: "03BJ", unit_area_kwh: 22.9, unit_passenger_kwh: 4.71, cop: 5.0 },
    { station_id: "03CZ", unit_area_kwh: 24.8, unit_passenger_kwh: 5.02, cop: 5.2 },
    { station_id: "03SB", unit_area_kwh: 24.6, unit_passenger_kwh: 4.92, cop: 4.7 },
    { station_id: "03TB", unit_area_kwh: 25.9, unit_passenger_kwh: 5.28, cop: 4.3 },
    { station_id: "11CGM", unit_area_kwh: 23.7, unit_passenger_kwh: 4.88, cop: 5.4 },
    { station_id: "11FT", unit_area_kwh: 23.9, unit_passenger_kwh: 4.79, cop: 5.1 },
    { station_id: "11NS", unit_area_kwh: 23.6, unit_passenger_kwh: 4.98, cop: 5.6 },
    { station_id: "11QHW", unit_area_kwh: 24.9, unit_passenger_kwh: 5.12, cop: 5.3 },
  ];

  /* 系统级对标（6 系统，能效达标率） */
  M.benchmarkSystem = [
    { system_code: "TR", rate: 96, indicator: "整流效率 96.5%" },
    { system_code: "HV", rate: 88, indicator: "冷源 COP 4.6" },
    { system_code: "PL", rate: 92, indicator: "照明功率密度 8 W/m²" },
    { system_code: "WS", rate: 90, indicator: "输配系数 0.30" },
    { system_code: "ES", rate: 89, indicator: "扶梯待机率 85%" },
    { system_code: "CM", rate: 85, indicator: "商业定额达成率 92%" },
  ];
})();
