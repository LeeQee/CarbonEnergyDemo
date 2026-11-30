/* 页面：关联建模分析 · 节能评估与成效（saving-effect.html）依据 pages/modeling-analysis.md §4 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var MONTHS = ["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var totalSaved = M.savingKpi.reduce(function (s, k) { return s + k.saving_yoy_kwh; }, 0);
    var netSaved = M.savingAttribution.reduce(function (s, a) { return s + a.net_saved; }, 0);
    var wRate = 0, w = 0;
    M.savingKpi.forEach(function (k) { var dk = M.lineEnergyProfile.filter(function (p) { return p.line_id === k.line_id; })[0].daily_kwh; wRate += k.saving_rate * dk; w += dk; });
    var avgRate = w ? wRate / w : 0;

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("trending-down", "累计节能量", E.kwh(totalSaved) + '<small>kWh</small>', "", "同比节能合计", "") +
      kpiCard("target", "节能率", avgRate.toFixed(1) + '<small>%</small>', "", "全网加权", E.tip("节能率", "节能率=节能量÷基线能耗", "目标：分线 5.1%–8.2%")) +
      kpiCard("git-branch", "净归因节能量", E.kwh(netSaved) + '<small>kWh</small>', "", "剥离客流/气温/行车组织", E.tip("归因节能量", "归因=总节能量−客流−气温−行车组织（外部因素）", "相对误差 ≤10%")) +
      kpiCard("check-circle", "目标达成", '100<small>%</small>', "", "全线达成年度目标", "") +
      "</div>";

    var projects = M.strategies.filter(function (s) { return s.status === "已完成"; }).map(function (s) {
      return '<tr><td>' + esc(s.name) + '<span class="sub-line">' + esc(s.category) + '</span></td><td>' + esc(LINE[s.line_id].line_name) + '</td><td class="num">' + E.kwh(s.target_kwh_year) + '</td><td class="num">' + E.kwh(s.effect_kwh) + '</td><td><span class="badge badge-normal">' + icon("badge-check", 12) + "已验证</span></td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">节能评估与成效</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 归因节能量核算</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-7 panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + "近 12 月 基线 vs 实际</h3><span class='meta'>全网合计</span></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-month"></div></div></div>' +
      '<div class="col-5 panel"><div class="panel-head"><h3>' + icon("git-branch", 14) + "归因分解</h3><span class='meta'>总节能量 − 外部因素 = 净归因</span></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-attr"></div></div></div>' +
      "</div>" +
      '<div class="panel"><div class="panel-head"><h3>' + icon("list-checks", 14) + "节能改造项目</h3><span class='meta'>已完成 · 已验证</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>项目</th><th>线路</th><th style="text-align:right">目标节能量 kWh</th><th style="text-align:right">实际效果 kWh</th><th>验证状态</th></tr></thead><tbody>' + projects + "</tbody></table></div></div>";

    drawMonth();
    drawAttr();
  }

  function drawMonth() {
    var el = $("#cv-month");
    if (!el) return;
    var base = MONTHS.map(function (m) { return M.savingMonthly.filter(function (r) { return r.month === m; }).reduce(function (s, r) { return s + r.baseline_kwh; }, 0); });
    var act = MONTHS.map(function (m) { return M.savingMonthly.filter(function (r) { return r.month === m; }).reduce(function (s, r) { return s + r.actual_kwh; }, 0); });
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return E.kwh(v) + " kWh"; } },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 62, right: 12, top: 34, bottom: 26 },
      xAxis: { type: "category", data: MONTHS.map(function (m) { return m.slice(2); }), axisLabel: { color: "#64748B", fontSize: 10 } },
      yAxis: { type: "value", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [
        { name: "基线", type: "bar", barWidth: 8, data: base, itemStyle: { color: "#94A3B8" } },
        { name: "实际", type: "bar", barWidth: 8, data: act, itemStyle: { color: "#059669" } },
      ],
    });
  }

  function drawAttr() {
    var el = $("#cv-attr");
    if (!el) return;
    var lines = M.savingAttribution.map(function (a) { return LINE[a.line_id].line_name; });
    var net = M.savingAttribution.map(function (a) { return a.net_saved; });
    var pas = M.savingAttribution.map(function (a) { return a.passenger_adj; });
    var wea = M.savingAttribution.map(function (a) { return a.weather_adj; });
    var ops = M.savingAttribution.map(function (a) { return a.ops_adj; });
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return E.kwh(v) + " kWh"; } },
      legend: { top: 0, type: "scroll", textStyle: { fontSize: 10 } },
      grid: { left: 66, right: 12, top: 34, bottom: 24 },
      xAxis: { type: "category", data: lines },
      yAxis: { type: "value", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [
        { name: "净归因节能量", type: "bar", stack: "t", data: net, itemStyle: { color: "#059669" } },
        { name: "客流剥离", type: "bar", stack: "t", data: pas, itemStyle: { color: "#94A3B8" } },
        { name: "气温剥离", type: "bar", stack: "t", data: wea, itemStyle: { color: "#CBD5E1" } },
        { name: "行车剥离", type: "bar", stack: "t", data: ops, itemStyle: { color: "#E2E8F0" } },
      ],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "saving-effect", title: "节能评估与成效" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();