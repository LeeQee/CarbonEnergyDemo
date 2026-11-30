/* 页面：能源报告 · 碳排放报告与台账（carbon-report.html）依据 pages/energy-report.md §3 */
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
    var cm = M.carbonMonthly.filter(function (r) { return r.month === "2026-11"; });
    var om = M.operMetrics.filter(function (r) { return r.month === "2026-11"; });
    var total = cm.reduce(function (s, r) { return s + r.tco2e; }, 0);
    var km = om.reduce(function (s, r) { return s + r.train_km_wan; }, 0);
    var reduce = M.carbonLedger.reduce(function (s, l) { return s + l.tco2e; }, 0);

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("leaf", "碳排放总量", total.toFixed(0) + '<small>tCO₂</small>', "", "2026-11 线网", E.tip("碳排放量", "碳排放量=电量×排放因子(0.5703)", "碳核算相对误差 ≤3%")) +
      kpiCard("activity", "碳强度(里程)", (total / km).toFixed(2) + '<small>tCO₂/万车公里</small>', "", "单位运营里程", "") +
      kpiCard("trending-down", "碳减排量", reduce.toFixed(0) + '<small>tCO₂</small>', "", "本月台账合计", "") +
      kpiCard("file-text", "台账笔数", M.carbonLedger.length + '<small>笔</small>', "", "原始数据+折算过程", "") +
      "</div>";

    var trs = M.carbonLedger.map(function (l) {
      var st = l.status === "已核验" ? '<span class="badge badge-normal">' + icon("check-circle", 12) + "已核验</span>" : '<span class="badge badge-warning">' + icon("clock", 12) + "待核验</span>";
      return '<tr><td>' + esc(l.source) + "</td><td>" + esc(LINE[l.line_id].line_name) + '</td><td class="num">' + E.kwh(l.energy_kwh) + '</td><td class="num">' + l.factor.toFixed(4) + '</td><td class="num">' + l.tco2e.toFixed(1) + "</td><td>" + st + '</td><td><button class="btn btn-ghost btn-sm" data-ledger="' + esc(l.ledger_id) + '">' + icon("eye", 12) + "查看</button></td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">碳排放报告与台账</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 碳排放报表</span>" +
      '<div class="actions"><button class="btn btn-secondary" id="btn-export">' + icon("download", 14) + "导出原始数据</button></div></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-6 panel"><div class="panel-head"><h3>' + icon("leaf", 14) + "线网·线路碳排放</h3><span class='meta'>近 12 月</span></div>" +
      '<div class="panel-body"><div class="chart-box h260" id="cv-carbon"></div></div></div>' +
      '<div class="col-6 panel"><div class="panel-head"><h3>' + icon("file-text", 14) + "碳减排台账</h3><span class='meta'>原始数据 + 折算过程</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>来源</th><th>线路</th><th style="text-align:right">电量 kWh</th><th style="text-align:right">因子</th><th style="text-align:right">减排量 tCO₂</th><th>状态</th><th>操作</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>" +
      "</div>";

    drawCarbon();
    $("#btn-export").addEventListener("click", function () { APP.toast("已导出原始数据与折算过程说明（演示）", "success"); });
    content.querySelectorAll("[data-ledger]").forEach(function (b) {
      b.addEventListener("click", function () { ledgerModal(b.dataset.ledger); });
    });
  }

  function drawCarbon() {
    var el = $("#cv-carbon");
    if (!el) return;
    var lineIds = M.lines.map(function (l) { return l.line_id; });
    var series = lineIds.map(function (id, i) {
      return { name: LINE[id].line_name, type: "line", stack: "total", smooth: true, symbol: "none", lineStyle: { width: 1 }, areaStyle: { opacity: 0.85 }, itemStyle: { color: E.SERIES[i] }, data: MONTHS.map(function (m) { var r = M.carbonMonthly.filter(function (x) { return x.line_id === id && x.month === m; })[0]; return r ? r.tco2e : 0; }) };
    });
    E.chart(el, {
      tooltip: { trigger: "axis", valueFormatter: function (v) { return v.toFixed(0) + " tCO₂"; } },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 50, right: 14, top: 34, bottom: 26 },
      xAxis: { type: "category", data: MONTHS.map(function (m) { return m.slice(2); }), axisLabel: { color: "#64748B", fontSize: 10 } },
      yAxis: { type: "value", name: "tCO₂", axisLabel: { color: "#64748B" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: series,
    });
  }

  function ledgerModal(id) {
    var l = M.carbonLedger.filter(function (x) { return x.ledger_id === id; })[0];
    if (!l) return;
    APP.modal({
      title: "台账明细 · " + l.source, icon: "file-text", iconKind: "lock",
      body:
        '<dl class="kv-list"><dt>线路</dt><dd>' + esc(LINE[l.line_id].line_name) + '</dd><dt>电量</dt><dd class="mono">' + E.fmt(l.energy_kwh) + " kWh</dd><dt>排放因子</dt><dd class='mono'>" + l.factor.toFixed(4) + '</dd><dt>减排量</dt><dd class="mono">' + l.tco2e.toFixed(1) + " tCO₂</dd></dl>" +
        '<div class="section-head" style="padding:12px 0 4px;border:none"><h3 style="font-size:12.5px">' + icon("database", 12) + "原始数据</h3></div>" +
        '<ul style="margin:0;padding-left:18px;font-size:12.5px">' + l.raw_data.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
        '<div class="section-head" style="padding:12px 0 4px;border:none"><h3 style="font-size:12.5px">' + icon("calculator", 12) + "折算过程</h3></div>" +
        '<div class="code-preview">' + l.calc_process.map(function (x) { return esc(x); }).join("<br>") + "</div>",
      actions: '<button class="btn btn-ghost" data-act="close">关闭</button><button class="btn btn-primary" data-act="export">' + icon("download", 13) + "导出</button>",
      onReady: function (api) {
        api.el.querySelector('[data-act="close"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="export"]').addEventListener("click", function () { api.close(); APP.toast("已导出台账原始数据与折算过程", "success"); });
      },
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "carbon-report", title: "碳排放报告与台账" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();