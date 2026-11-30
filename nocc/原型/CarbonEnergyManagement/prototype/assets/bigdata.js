/* 页面：关联建模分析 · 负荷预测与建议（bigdata.html）依据 pages/modeling-analysis.md §1 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var state = { period: "short", level: "线网", line: "01", scenario: "常态" };
  var LEVELS = ["线网", "线路", "车站", "系统"];
  var SCEN = ["常态", "节假日大客流", "极端气象", "检修停运"];

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var drift = M.forecastDrift[M.forecastDrift.length - 1];
    var driftState = drift.mape >= drift.threshold ? "漂移告警" : "正常";

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("target", "预测准确率", "92" + '<small>%</small>', "", "平均 · 目标 ≥92%", E.tip("负荷预测准确率", "准确率=1−平均绝对百分比误差(mape)", "分级分系统 ≥88%")) +
      kpiCard("activity", "分级分系统", "88" + '<small>%</small>', "", "线路/车站/系统级", "") +
      kpiCard("git-branch", "模型版本", "v2.3", "", "自动训练 · 中心发布", "") +
      kpiCard("alert-triangle", "漂移监测", "", "", driftState + " · mape " + drift.mape + "%", E.tip("模型漂移监测", "漂移=预测误差持续升高，触发重训练", "阈值 8%")) +
      "</div>";

    var periodSwitch = '<div class="chips">' +
      ['short', 'medium', 'long'].map(function (p) {
        return '<button class="chip' + (state.period === p ? " on" : "") + '" data-period="' + p + '">' + { short: "短期 24h", medium: "中期 7 天", long: "长期 12 月" }[p] + "</button>";
      }).join("") + "</div>";

    var levelSwitch = state.period === "short"
      ? '<div class="chips">' + LEVELS.map(function (l) { return '<button class="chip' + (state.level === l ? " on" : "") + '" data-level="' + l + '">' + l + "</button>"; }).join("") + "</div>" : "";

    var scenarioSwitch = state.period === "short"
      ? '<div class="chips">' + SCEN.map(function (s) { return '<button class="chip' + (state.scenario === s ? " on" : "") + '" data-scenario="' + s + '">' + s + "</button>"; }).join("") + "</div>" : "";

    var lineSwitch = state.period !== "short"
      ? '<select class="select" id="c-line">' + M.lines.map(function (l) { return '<option value="' + l.line_id + '"' + (state.line === l.line_id ? " selected" : "") + ">" + esc(l.line_name) + "</option>"; }).join("") + "</select>" : "";

    var advices = M.advices.map(function (a) {
      return '<tr><td>' + esc(a.title) + '</td><td><span class="badge badge-neutral">' + esc(a.category) + '</span></td><td class="muted">' + esc(a.desc) + '</td><td class="num">' + (a.estimated_kwh_month ? E.kwh(a.estimated_kwh_month) + " kWh" : "—") + '</td><td class="num">' + Math.round(a.confidence * 100) + "%</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">负荷预测与建议</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 四级建模</span></div>" +
      kpi +
      '<div class="card"><div class="filter-bar" style="gap:16px">' + periodSwitch + levelSwitch + scenarioSwitch + lineSwitch + "</div></div>" +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("activity", 14) + '预测 vs 实际</h3><span class="meta" id="chart-meta"></span></div>' +
      '<div class="panel-body"><div class="chart-box" id="cv-main"></div></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("history", 14) + '模型漂移监测</h3><span class="meta">近 12 周 mape</span></div>' +
      '<div class="panel-body"><div class="chart-box h200" id="cv-drift"></div></div></div>' +
      "</div>" +
      '<div class="panel"><div class="panel-head"><h3>' + icon("sparkles", 14) + '节能优化建议</h3><span class="meta">AI 建议</span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>建议</th><th>类别</th><th>说明</th><th style="text-align:right">预计节能量</th><th style="text-align:right">置信度</th></tr></thead><tbody>' + advices + "</tbody></table></div></div>";

    drawMain();
    drawDrift();
    bind();
  }

  function drawMain() {
    var el = $("#cv-main");
    if (!el) return;
    var meta = $("#chart-meta");
    var labels, series;
    if (state.period === "short") {
      if (state.scenario !== "常态") {
        var sc = M.forecastScenario.filter(function (s) { return s.scenario === state.scenario; })[0];
        labels = sc.points.map(function (p) { return p.h; });
        series = [{ name: "预测负荷(kW)", type: "line", data: sc.points.map(function (p) { return p.pred_kw; }), smooth: true, symbol: "none", lineStyle: { color: "#0EA5E9", width: 2 }, areaStyle: { opacity: 0.15 } }];
        if (meta) meta.textContent = "场景 · " + sc.scenario + "（" + sc.desc + "）";
      } else {
        var f = M.forecast24h.filter(function (x) { return x.level === state.level; })[0];
        labels = f.points.map(function (p) { return p.t; });
        series = [
          { name: "预测(kW)", type: "line", data: f.points.map(function (p) { return p.pred_kw; }), smooth: true, symbol: "none", lineStyle: { color: "#0EA5E9", width: 2 } },
          { name: "实际(kW)", type: "line", data: f.points.map(function (p) { return p.actual_kw; }), smooth: true, symbol: "none", lineStyle: { color: "#059669", width: 2 } },
        ];
        if (meta) meta.textContent = f.level + " · " + f.scope + " · mape " + f.mape + "%";
      }
    } else if (state.period === "medium") {
      var fm = M.forecastMedium.filter(function (x) { return x.line_id === state.line; })[0];
      labels = fm.points.map(function (p) { return p.day; });
      series = [
        { name: "预测(kWh)", type: "line", data: fm.points.map(function (p) { return p.pred_kwh; }), smooth: true, symbol: "circle", symbolSize: 4, lineStyle: { color: "#0EA5E9" } },
        { name: "实际(kWh)", type: "line", data: fm.points.map(function (p) { return p.actual_kwh; }), smooth: true, symbol: "circle", symbolSize: 4, lineStyle: { color: "#059669" } },
      ];
      if (meta) meta.textContent = LINE[state.line].line_name + " · 未来 7 天日能耗";
    } else {
      var fl = M.forecastLong.filter(function (x) { return x.line_id === state.line; })[0];
      labels = fl.points.map(function (p) { return p.month.slice(2); });
      series = [
        { name: "预测(kWh)", type: "line", data: fl.points.map(function (p) { return p.pred_kwh; }), smooth: true, symbol: "circle", symbolSize: 4, lineStyle: { color: "#0EA5E9" } },
        { name: "实际(kWh)", type: "line", data: fl.points.map(function (p) { return p.actual_kwh; }), smooth: true, symbol: "circle", symbolSize: 4, lineStyle: { color: "#059669" } },
      ];
      if (meta) meta.textContent = LINE[state.line].line_name + " · 未来 12 月月能耗";
    }
    E.chart(el, {
      tooltip: { trigger: "axis", valueFormatter: function (v) { return E.fmt(v); } },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 60, right: 16, top: 34, bottom: 30 },
      xAxis: { type: "category", data: labels, boundaryGap: false, axisLabel: { color: "#64748B", hideOverlap: true } },
      yAxis: { type: "value", name: state.period === "short" ? "kW" : "kWh", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: series,
    });
  }

  function drawDrift() {
    var el = $("#cv-drift");
    if (!el) return;
    E.chart(el, {
      tooltip: { trigger: "axis", valueFormatter: function (v) { return v + "%"; } },
      grid: { left: 40, right: 12, top: 16, bottom: 24 },
      xAxis: { type: "category", data: M.forecastDrift.map(function (d) { return d.week; }), axisLabel: { color: "#64748B", fontSize: 10 } },
      yAxis: { type: "value", name: "%", axisLabel: { color: "#64748B" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [{
        name: "mape", type: "line", data: M.forecastDrift.map(function (d) { return d.mape; }), smooth: true, symbol: "circle", symbolSize: 4,
        lineStyle: { color: "#F59E0B", width: 2 }, itemStyle: { color: "#F59E0B" },
        markLine: { silent: true, symbol: "none", lineStyle: { color: "#DC2626", type: "dashed" }, label: { formatter: "阈值 8%", color: "#DC2626" }, data: [{ yAxis: 8 }] },
      }],
    });
  }

  function bind() {
    document.querySelectorAll("[data-period]").forEach(function (b) { b.addEventListener("click", function () { state.period = b.dataset.period; EUI.disposeAll(); render(); }); });
    document.querySelectorAll("[data-level]").forEach(function (b) { b.addEventListener("click", function () { state.level = b.dataset.level; EUI.disposeAll(); render(); }); });
    document.querySelectorAll("[data-scenario]").forEach(function (b) { b.addEventListener("click", function () { state.scenario = b.dataset.scenario; EUI.disposeAll(); render(); }); });
    var ls = $("#c-line"); if (ls) ls.addEventListener("change", function () { state.line = ls.value; EUI.disposeAll(); render(); });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "bigdata", title: "负荷预测与建议" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();