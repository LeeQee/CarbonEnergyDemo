/* 页面：关联建模分析 · 节能策略执行（strategy.html）依据 pages/modeling-analysis.md §3（线路级） */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var state = { sel: "" };

  function lineStrategies() { return M.strategies.filter(function (s) { return s.line_id === APP.state.line; }); }

  function stBadge(s) {
    if (s === "已完成") return '<span class="badge badge-normal">' + icon("check-circle", 12) + "已完成</span>";
    if (s === "执行中") return '<span class="badge badge-normal">' + icon("activity", 12) + "执行中</span>";
    if (s === "待启动") return '<span class="badge badge-neutral">' + icon("clock", 12) + "待启动</span>";
    return '<span class="badge badge-warning">' + icon("alert-triangle", 12) + "已延期</span>";
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var list = lineStrategies().slice().sort(function (a, b) {
      var act = { "待启动": 0, "已延期": 1, "执行中": 2, "已完成": 3 };
      return (act[a.status] || 2) - (act[b.status] || 2);
    });
    if (!state.sel && list.length) state.sel = list[0].id;
    var done = list.filter(function (s) { return s.status === "已完成" || s.status === "执行中"; }).length;
    var rate = list.length ? (done / list.length * 100) : 0;
    var pending = list.filter(function (s) { return s.status === "待启动" || s.status === "已延期"; }).length;

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("target", "策略数", list.length + '<small>项</small>', "", LINE[APP.state.line].line_name, "") +
      kpiCard("activity", "执行率", rate.toFixed(0) + '<small>%</small>', "", "已完成 + 执行中", E.tip("策略执行率", "执行率=(已完成+执行中策略数)÷策略总数", "待启动/已延期置顶")) +
      kpiCard("check-circle", "已完成", list.filter(function (s) { return s.status === "已完成"; }).length + '<small>项</small>', "", "已见效", "") +
      kpiCard("alert-triangle", "待启动·已延期", pending + '<small>项</small>', "", "置顶展示原因", "") +
      "</div>";

    var rows = list.map(function (s) {
      var sel = s.id === state.sel ? " selected" : "";
      return '<tr data-id="' + esc(s.id) + '" class="' + sel + '">' +
        "<td>" + esc(s.name) + '<span class="sub-line">' + esc(s.category) + "</span></td>" +
        '<td class="num">' + E.kwh(s.target_kwh_year) + "</td>" +
        '<td style="min-width:130px"><div class="progress"><div class="bar' + (s.status === "已延期" ? " danger" : "") + '" style="width:' + s.progress + '%"></div></div></td>' +
        "<td>" + stBadge(s.status) + "</td>" +
        '<td class="muted">' + esc(s.reason || (s.status === "已完成" ? "已见效 " + E.kwh(s.effect_kwh) : "—")) + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">节能策略执行</h1>' +
      '<span class="level-badge line">' + icon("chart-line", 13) + "线路级 · " + esc(LINE[APP.state.line].line_name) + "</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("target", 14) + "策略清单</h3><span class=\"meta\">未执行置顶 · 点击看仿真</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>策略</th><th style="text-align:right">目标节能量 kWh</th><th style="width:150px">进度</th><th>状态</th><th>备注 / 原因</th></tr></thead><tbody>' + rows + "</tbody></table></div></div>" +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + "措施仿真</h3><span class='meta' id='sim-meta'></span></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-sim"></div></div></div>' +
      "</div>";

    var trs = content.querySelectorAll("tr[data-id]");
    trs.forEach(function (tr) { tr.addEventListener("click", function () { state.sel = tr.dataset.id; render(); }); });

    drawSim();
  }

  function drawSim() {
    var el = $("#cv-sim");
    if (!el) return;
    var s = M.strategies.filter(function (x) { return x.id === state.sel; })[0];
    if (!s) return;
    var meta = $("#sim-meta");
    if (meta) meta.textContent = s.name;
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return E.kwh(v) + " kWh"; } },
      grid: { left: 64, right: 16, top: 24, bottom: 26 },
      xAxis: { type: "category", data: ["目标节能量", "已实现效果"] },
      yAxis: { type: "value", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [{
        type: "bar", barMaxWidth: 48,
        data: [
          { value: s.target_kwh_year, itemStyle: { color: "#94A3B8" } },
          { value: s.effect_kwh, itemStyle: { color: "#059669" } },
        ],
        label: { show: true, position: "top", color: "#334155", fontFamily: "JetBrains Mono, monospace", formatter: function (p) { return E.kwh(p.value); } },
      }],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  if (APP.state.level !== "line") { APP.state.level = "line"; localStorage.setItem("sm-level", "line"); }
  APP.renderShell({ active: "strategy", title: "节能策略执行" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "network") location.href = "net-overview.html";
    else { EUI.disposeAll(); render(); }
  });
})();