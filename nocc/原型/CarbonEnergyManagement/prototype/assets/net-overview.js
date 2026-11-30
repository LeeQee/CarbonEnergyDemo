/* 页面：能源监控 · 线网能耗总览（net-overview.html）
   依据 pages/network-overview.md + pages/energy-monitoring.md §A；图表用 ECharts */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var TODAY = "2026-11-27";
  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var PROFILE = {}; M.lineEnergyProfile.forEach(function (p) { PROFILE[p.line_id] = p; });
  var SAVING = {}; M.savingKpi.forEach(function (s) { SAVING[s.line_id] = s; });
  var lineIds = M.lines.map(function (l) { return l.line_id; });

  function todayRows() { return M.energyDaily.filter(function (r) { return r.date === TODAY; }); }
  function netLoad() {
    var byTime = {};
    M.loadCurve.forEach(function (p) { byTime[p.time] = (byTime[p.time] || 0) + p.load_kw; });
    var times = [];
    M.loadCurve.forEach(function (p) { if (p.line_id === lineIds[0] && times.indexOf(p.time) < 0) times.push(p.time); });
    return times.map(function (t) { return { time: t, v: byTime[t] }; });
  }
  function netPeakKw() { return M.lineEnergyProfile.reduce(function (s, p) { return s + p.peak_kw; }, 0); }
  function levelPriority(level) { return level === "紧急" ? 3 : level === "重要" ? 2 : 1; }

  function render() {
    var content = $("#page-content");
    if (!content) return;

    var rows = todayRows();
    var netKwh = rows.reduce(function (s, r) { return s + r.total_kwh; }, 0);
    var netTco2 = +(netKwh * 0.5703 / 1000).toFixed(1);
    var cm = M.carbonMonthly.filter(function (r) { return r.month === "2026-11"; });
    var om = M.operMetrics.filter(function (r) { return r.month === "2026-11"; });
    var netTco2m = cm.reduce(function (s, r) { return s + r.tco2e; }, 0);
    var kmWan = om.reduce(function (s, r) { return s + r.train_km_wan; }, 0);
    var ridWan = om.reduce(function (s, r) { return s + r.ridership_wan; }, 0);
    var intKm = +(netTco2m / kmWan).toFixed(2);
    var intRid = +(netTco2m / ridWan).toFixed(2);
    var saveRate = rows.reduce(function (s, r) { return s + SAVING[r.line_id].saving_rate * r.total_kwh; }, 0) / netKwh;

    var nl = netLoad();
    var peakKw = netPeakKw();

    var kpi =
      '<div class="kpi-grid k4">' +
      kpiCard("activity", "全网实时负荷", E.kw(nl[nl.length - 1].v) + '<small>kW</small>', E.spark(nl.slice(-24).map(function (p) { return p.v; }), "#059669"), "当前值 · 实时刷新 ≤5s", "") +
      kpiCard("zap", "今日能耗", E.kwh(netKwh) + '<small>kWh</small>', "", "线网进线电量 · 等效碳排放 " + netTco2 + " tCO₂ · " + TODAY, "") +
      kpiCard("leaf", "碳排放强度", intKm + '<small>tCO₂/万车公里</small>', "", "客流口径 " + intRid + " tCO₂/万人次", E.tip("碳排放强度", "强度(里程)=碳排放量÷运营里程；强度(客流)=碳排放量÷客运量", "排放因子 0.5703 tCO₂/MWh（可参数化）")) +
      kpiCard("trending-down", "节能率", saveRate.toFixed(1) + '<small>%</small>', "", "目标：分线 5.1%–8.2%（按今日能耗加权）", "") +
      "</div>";

    var offlineMeters = M.meters.filter(function (m) { return m.online_status === "离线"; }).length;
    var alarmRows = M.energyAlarms.filter(function (a) { return a.status === "活动中"; })
      .sort(function (a, b) { return levelPriority(b.level) - levelPriority(a.level); }).slice(0, 5);

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">线网能耗总览</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 全线路</span>" +
      '<div class="actions"><button class="btn btn-secondary" id="btn-export">' + icon("download", 14) + "导出明细表</button></div></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("activity", 14) + '全网实时负荷曲线</h3><span class="meta">单位：kW · ' + TODAY + " · 支持缩放/复位</span></div>" +
      '<div class="panel-body"><div class="chart-box" id="cv-curve"></div></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + '线路对标</h3><span class="meta">单位客运量能耗 kWh/万人次</span></div>' +
      '<div class="panel-body"><div class="chart-box" id="bench"></div></div></div>' +
      "</div>" +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("git-branch", 14) + '能耗构成 · 分域结构分解</h3><span class="meta">总进线 → 线路 → 7 分域（含供电系统损耗）</span>' +
      '<button class="btn btn-ghost btn-sm" id="btn-export-sankey">' + icon("download", 13) + "导出明细表</button></div>" +
      '<div class="panel-body"><div class="chart-box h360" id="sankey"></div></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("bell", 14) + '告警速览 Top5</h3>' +
      '<span class="meta" style="margin-left:auto">感知盲区：离线设备 <strong class="mono" style="color:#64748B">' + offlineMeters + '</strong> 台</span></div>' +
      '<div class="panel-body" id="alarm-list">' +
      alarmRows.map(alarmRow).join("") +
      '<button class="btn btn-ghost btn-sm" style="width:100%;margin-top:6px" id="btn-all-alarm">' + icon("arrow-right", 13) + "查看全部（预警中心）</button>" +
      "</div></div>" +
      "</div>";

    drawCurve(nl, peakKw);
    drawBench();
    drawSankey();
    bind();
  }

  function drawCurve(nl, peakKw) {
    var el = $("#cv-curve");
    if (!el) return;
    var labels = nl.map(function (p) { return p.time; });
    var data = nl.map(function (p) { return p.v; });
    var alerts = [];
    nl.forEach(function (p, i) { if (p.v > peakKw) alerts.push(i); });
    E.chart(el, {
      tooltip: { trigger: "axis", valueFormatter: function (v) { return E.kw(v) + " kW"; } },
      grid: { left: 70, right: 20, top: 30, bottom: 60 },
      toolbox: { right: 6, top: 0, feature: { restore: { title: "复位" } } },
      xAxis: { type: "category", data: labels, boundaryGap: false, axisLabel: { color: "#64748B", hideOverlap: true } },
      yAxis: { type: "value", name: "kW", nameTextStyle: { color: "#94A3B8" }, axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      dataZoom: [{ type: "inside" }, { type: "slider", height: 18, bottom: 8 }],
      series: [{
        name: "全网负荷", type: "line", data: data, smooth: true, symbol: "none",
        lineStyle: { color: "#059669", width: 2 },
        areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "rgba(5,150,105,0.22)" }, { offset: 1, color: "rgba(5,150,105,0.02)" }] } },
        markLine: { silent: true, symbol: "none", lineStyle: { color: "#F59E0B", type: "dashed" }, label: { formatter: "越限阈值", position: "insideEndTop", color: "#B45309" }, data: [{ yAxis: peakKw }] },
        markPoint: { symbol: "circle", symbolSize: 7, itemStyle: { color: "#DC2626" }, label: { show: false }, data: alerts.map(function (i) { return { coord: [labels[i], nl[i].v] }; }) },
      }],
    });
  }

  function drawBench() {
    var el = $("#bench");
    if (!el) return;
    var ridByLine = {};
    M.stations.forEach(function (s) { ridByLine[s.line_id] = (ridByLine[s.line_id] || 0) + s.ridership_day; });
    var rows = lineIds.map(function (id, i) {
      var wan = ridByLine[id] / 10000;
      return { name: LINE[id].line_name, value: +(PROFILE[id].daily_kwh / wan).toFixed(0) };
    });
    var mean = rows.reduce(function (s, b) { return s + b.value; }, 0) / rows.length;
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return E.fmt(v, 0) + " kWh/万人次"; } },
      grid: { left: 74, right: 44, top: 28, bottom: 28 },
      xAxis: { type: "value", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      yAxis: { type: "category", data: rows.map(function (r) { return r.name; }), axisLabel: { color: "#334155" } },
      series: [{
        type: "bar", barWidth: 18, data: rows.map(function (r, i) { return { value: r.value, itemStyle: { color: E.SERIES[i], borderRadius: [0, 4, 4, 0] } }; }),
        label: { show: true, position: "right", color: "#334155", fontFamily: "JetBrains Mono, monospace" },
        markLine: { silent: true, symbol: "none", lineStyle: { color: "#94A3B8", type: "dashed" }, label: { formatter: "线网均值 " + E.fmt(mean, 0), position: "end", color: "#475569", fontSize: 11 }, data: [{ xAxis: mean }] },
      }],
    });
  }

  function drawSankey() {
    var el = $("#sankey");
    if (!el) return;
    var rows = todayRows();
    var netKwh = rows.reduce(function (s, r) { return s + r.total_kwh; }, 0);
    var dt = M.domainDaily.filter(function (r) { return r.date === TODAY; });
    var nodes = [{ name: "总进线", itemStyle: { color: "#064E3B" } }];
    var links = [];
    lineIds.forEach(function (id, i) {
      var v = rows.filter(function (r) { return r.line_id === id; })[0].total_kwh;
      nodes.push({ name: LINE[id].line_name, itemStyle: { color: E.SERIES[i] } });
      links.push({ source: "总进线", target: LINE[id].line_name, value: v });
    });
    M.energyDomains.forEach(function (d) {
      var v = 0; dt.forEach(function (r) { if (r.domain_code === d.code) v += r.kwh; });
      nodes.push({ name: d.name, itemStyle: { color: d.color, opacity: d.kind === "loss" ? 0.85 : 1 } });
      lineIds.forEach(function (id) {
        var lv = 0; dt.forEach(function (r) { if (r.line_id === id && r.domain_code === d.code) lv = r.kwh; });
        if (lv) links.push({ source: LINE[id].line_name, target: d.name, value: lv });
      });
    });
    E.chart(el, {
      tooltip: { trigger: "item", triggerOn: "mousemove", formatter: function (p) { return p.dataType === "edge" ? p.data.source + " → " + p.data.target + "：" + E.kwh(p.data.value) + " kWh" : p.name + "：" + E.kwh(p.value) + " kWh"; } },
      series: [{
        type: "sankey", data: nodes, links: links,
        left: 8, right: 120, top: 10, bottom: 10,
        nodeWidth: 14, nodeGap: 12,
        nodeAlign: "justify",
        lineStyle: { color: "gradient", opacity: 0.25, curveness: 0.5 },
        label: { color: "#334155", fontSize: 11, formatter: function (p) { return p.name; } },
        emphasis: { focus: "adjacency" },
      }],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  function alarmRow(a) {
    var cls = a.level === "紧急" ? "badge-alarm" : a.level === "重要" ? "badge-warning" : "badge-neutral";
    var ic = a.level === "紧急" ? "octagon-alert" : a.level === "重要" ? "alert-triangle" : "info";
    return '<div style="display:flex;gap:8px;align-items:center;padding:7px 8px;border-radius:6px;border-left:2px solid #DC2626;background:rgba(220,38,38,0.04);font-size:12px;margin-bottom:6px">' +
      '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(a.level) + "</span>" +
      '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(a.content) + '">' + esc(a.content) + "</span>" +
      '<span class="muted">' + esc(a.source) + " · " + esc(a.start_time.slice(11, 16)) + "</span></div>";
  }

  function bind() {
    $("#btn-export").addEventListener("click", function () { APP.toast("已导出线网能耗总览数据（演示）", "success"); });
    $("#btn-export-sankey").addEventListener("click", function () { APP.toast("已导出分域结构分解明细表（演示）", "success"); });
    $("#btn-all-alarm").addEventListener("click", function () { location.href = "alarm-center.html"; });
  }

  APP.renderShell({ active: "net-overview", title: "线网能耗总览" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();
