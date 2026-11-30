/* 页面：能源监控 · 分系统能耗（sys-energy.html）
   依据 pages/energy-monitoring.md §3；图表用 ECharts */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var TODAY = "2026-11-27";
  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var DOMS = M.energyDomains;
  var DOM_ORDER = DOMS.map(function (d) { return d.code; });
  var state = { metric: "energy" };

  function curLine() { return APP.state.line; }
  function lineDomainDaily() { return M.domainDaily.filter(function (r) { return r.line_id === curLine(); }); }
  function byDate() {
    var map = {};
    lineDomainDaily().forEach(function (r) {
      if (!map[r.date]) map[r.date] = {};
      map[r.date][r.domain_code] = r.kwh;
    });
    return Object.keys(map).sort().map(function (d) { return { date: d, v: map[d] }; });
  }
  function todayDomains() { return lineDomainDaily().filter(function (r) { return r.date === TODAY; }); }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var id = curLine();
    var lineLabel = LINE[id].line_name;

    var td = todayDomains();
    var total = td.reduce(function (s, r) { return s + r.kwh; }, 0);
    var yd = M.domainDaily.filter(function (r) { return r.line_id === id && r.date !== TODAY; });
    var dates = byDate();
    var yestDate = dates.length > 1 ? dates[dates.length - 2].date : dates[0].date;
    var ytotal = M.domainDaily.filter(function (r) { return r.line_id === id && r.date === yestDate; }).reduce(function (s, r) { return s + r.kwh; }, 0);
    var mom = ytotal ? (total - ytotal) / ytotal * 100 : 0;
    var maxD = td.slice().sort(function (a, b) { return b.kwh - a.kwh; })[0];
    var maxPct = total ? (maxD.kwh / total * 100) : 0;
    var lineArea = M.stations.filter(function (s) { return s.line_id === id; }).reduce(function (s, x) { return s + x.area_m2; }, 0);
    var areaIntensity = lineArea ? (total / lineArea).toFixed(2) : 0;

    var kpi =
      '<div class="kpi-grid k4">' +
      kpiCard("zap", "今日分域能耗", E.kwh(total) + '<small>kWh</small>', "", "进线电量（含损耗域）· " + TODAY, "") +
      kpiCard("pie-chart", "最大分域及占比", E.kwh(maxD.kwh) + '<small>kWh</small>', "", esc(E.domainName(maxD.domain_code)) + " · " + maxPct.toFixed(1) + "%", E.tip("分域占比", "占比=分域能耗÷线路总能耗", "7 分域口径，含供电系统损耗")) +
      kpiCard("trending-up", "环比", (mom > 0 ? "+" : "") + mom.toFixed(1) + '<small>%</small>', "", "较昨日（" + yestDate.slice(5) + "）", "") +
      kpiCard("building-2", "单位建筑面积能耗", areaIntensity + '<small>kWh/m²</small>', "", "线路 4 站建筑面积合计", E.tip("单位建筑面积能耗", "单位面积能耗=线路总能耗÷车站建筑面积合计", "面积取自车站档案")) +
      "</div>";

    var rankRows = DOM_ORDER.map(function (c) {
      var v = 0; td.forEach(function (r) { if (r.domain_code === c) v = r.kwh; });
      return { name: E.domainName(c), value: v, color: E.domainColor(c) };
    });

    var detailRows = DOM_ORDER.map(function (c) {
      var todayV = 0, yv = 0;
      td.forEach(function (r) { if (r.domain_code === c) todayV = r.kwh; });
      yd.forEach(function (r) { if (r.domain_code === c && r.date === yestDate) yv = r.kwh; });
      var m = yv ? (todayV - yv) / yv * 100 : 0;
      var pct = total ? (todayV / total * 100).toFixed(1) : "0";
      var st = c === "LOSS" ? '<span class="badge badge-neutral">' + icon("git-branch", 12) + "损耗</span>" : Math.abs(m) > 15 ? '<span class="badge badge-warning">' + icon("alert-triangle", 12) + "环比 " + (m > 0 ? "+" : "") + m.toFixed(0) + "%</span>" : '<span class="badge badge-normal">' + icon("check-circle", 12) + "正常</span>";
      return '<tr><td><span class="sw" style="display:inline-block;width:9px;height:9px;border-radius:2px;background:' + esc(E.domainColor(c)) + '"></span> ' + esc(E.domainName(c)) + '</td><td class="num">' + E.kwh(todayV) + '</td><td class="num">' + pct + "%</td><td>" + st + "</td></tr>";
    });

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">分系统能耗</h1>' +
      '<span class="level-badge line">' + icon("pie-chart", 13) + "线路级 · " + esc(lineLabel) + "</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("activity", 14) + '分域能耗趋势</h3><span class="meta">近 30 天 · 堆叠面积</span></div>' +
      '<div class="panel-body"><div class="chart-box" id="cv-trend"></div></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + '分域能耗排行</h3><span class="meta">' + TODAY + "</span></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-rank"></div></div></div>' +
      "</div>" +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("building-2", 14) + '车站维度分域对比</h3>' +
      '<div class="chips" style="margin-left:auto">' +
      '<button class="chip' + (state.metric === "energy" ? " on" : "") + '" data-metric="energy">能耗 kWh</button>' +
      '<button class="chip' + (state.metric === "area" ? " on" : "") + '" data-metric="area">单位面积 ' + E.tip("单位建筑面积能耗", "单位面积能耗=分域能耗÷车站建筑面积", "面积取自车站档案") + "</button></div></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-compare"></div></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("list-checks", 14) + '分域明细</h3><span class="meta">环比 · 状态</span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>分域</th><th style="text-align:right">能耗</th><th style="text-align:right">占比</th><th>状态</th></tr></thead><tbody>' + detailRows.join("") + "</tbody></table></div></div>" +
      "</div>";

    drawTrend(dates);
    drawRank(rankRows);
    drawCompare();

    document.querySelectorAll(".chip[data-metric]").forEach(function (c) {
      c.addEventListener("click", function () { state.metric = c.dataset.metric; EUI.disposeAll(); render(); });
    });
  }

  function drawTrend(dates) {
    var el = $("#cv-trend");
    if (!el || !dates.length) return;
    var labels = dates.map(function (d) { return d.date.slice(5); });
    var series = DOMS.map(function (d) {
      return { name: d.name, type: "line", stack: "total", smooth: true, symbol: "none", lineStyle: { width: 1 }, areaStyle: { opacity: 0.85 }, itemStyle: { color: d.color }, data: dates.map(function (x) { return x.v[d.code] || 0; }) };
    });
    E.chart(el, {
      tooltip: { trigger: "axis", valueFormatter: function (v) { return E.kwh(v) + " kWh"; } },
      legend: { top: 0, type: "scroll", textStyle: { fontSize: 11 } },
      grid: { left: 60, right: 16, top: 36, bottom: 26 },
      xAxis: { type: "category", data: labels, axisLabel: { color: "#64748B", hideOverlap: true } },
      yAxis: { type: "value", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: series,
    });
  }

  function drawRank(rows) {
    var el = $("#cv-rank");
    if (!el) return;
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return E.kwh(v) + " kWh"; } },
      grid: { left: 96, right: 40, top: 10, bottom: 26 },
      xAxis: { type: "value", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      yAxis: { type: "category", data: rows.map(function (r) { return r.name; }), axisLabel: { color: "#334155", fontSize: 11 } },
      series: [{ type: "bar", barWidth: 14, data: rows.map(function (r) { return { value: r.value, itemStyle: { color: r.color, borderRadius: [0, 3, 3, 0] } }; }), label: { show: true, position: "right", color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: function (p) { return E.kwh(p.value); } } }],
    });
  }

  function drawCompare() {
    var el = $("#cv-compare");
    if (!el) return;
    var id = curLine();
    var td = todayDomains();
    var stTotal = td.reduce(function (s, r) { return s + r.kwh; }, 0) || 1;
    var sts = M.stations.filter(function (s) { return s.line_id === id; });
    var stToday = M.stationEnergyDaily.filter(function (r) { return r.line_id === id && r.date === TODAY; });
    var labels = sts.map(function (s) { return s.name; });
    var series = DOMS.map(function (d) {
      return { name: d.name, type: "bar", barMaxWidth: 14, itemStyle: { color: d.color }, data: sts.map(function (s) {
        var stT = 0; stToday.forEach(function (r) { if (r.station_id === s.station_id) stT = r.total_kwh; });
        var lv = 0; td.forEach(function (r) { if (r.domain_code === d.code) lv = r.kwh; });
        var base = stT * (lv / stTotal);
        return state.metric === "area" ? +(base / s.area_m2 * 1000).toFixed(1) : Math.round(base);
      }) };
    });
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return state.metric === "area" ? v + " kWh/千m²" : E.kwh(v) + " kWh"; } },
      legend: { top: 0, type: "scroll", textStyle: { fontSize: 11 } },
      grid: { left: 54, right: 12, top: 36, bottom: 30 },
      xAxis: { type: "category", data: labels, axisLabel: { color: "#334155" } },
      yAxis: { type: "value", name: state.metric === "area" ? "kWh/千m²" : "kWh", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: series,
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  if (APP.state.level !== "line") { APP.state.level = "line"; localStorage.setItem("sm-level", "line"); }
  APP.renderShell({ active: "sys-energy", title: "分系统能耗" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "network") location.href = "net-overview.html";
    else { EUI.disposeAll(); render(); }
  });
})();
