/* 页面：关联建模分析 · 客流环控耦合分析（coupling.html）依据 pages/modeling-analysis.md §6（线路级） */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var ST = {}; M.stations.forEach(function (s) { ST[s.station_id] = s; });
  var state = { sel: "" };

  function lineRows() { return M.couplingAnalysis.filter(function (c) { return ST[c.station_id] && ST[c.station_id].line_id === APP.state.line; }); }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var rows = lineRows();
    if (!state.sel && rows.length) state.sel = rows[0].station_id;
    var heat = rows.reduce(function (s, r) { return s + r.passenger_heat_kw; }, 0);
    var fanHours = rows.reduce(function (s, r) { return s + r.fan_reduction_hours; }, 0);
    var abnormal = rows.filter(function (r) { return r.chiller_load_pct >= 85 || r.chiller_load_pct <= 60; }).length;
    var avgTemp = rows.length ? (rows.reduce(function (s, r) { return s + r.outdoor_temp; }, 0) / rows.length).toFixed(1) : "—";

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("flame", "客流热量贡献", E.kw(heat) + '<small>kW</small>', "", "全线车站合计", E.tip("客流热量贡献", "客流带入热量对空调负荷的贡献(kW)", "客流·行车·能耗时空对齐")) +
      kpiCard("thermometer", "外气均温", avgTemp + '<small>℃</small>', "", "影响冷源开机", "") +
      kpiCard("wind", "可减开风机时段", fanHours.toFixed(1) + '<small>h/日</small>', "", "活塞风效应利用", "") +
      kpiCard("alert-triangle", "过冷过热站点", abnormal + '<small>个</small>', "", "冷源负荷 >85% 或 ≤60%", "") +
      "</div>";

    var trs = rows.map(function (r) {
      var sel = r.station_id === state.sel ? " selected" : "";
      return '<tr data-id="' + esc(r.station_id) + '" class="' + sel + '">' +
        "<td>" + esc(ST[r.station_id].name) + "</td>" +
        '<td class="num">' + r.passenger_heat_kw + "</td>" +
        '<td class="num">' + r.outdoor_temp + "</td>" +
        '<td class="num">' + r.chiller_load_pct + "%</td>" +
        '<td class="num">' + r.piston_wind.toFixed(2) + "</td>" +
        '<td class="num">' + r.fan_reduction_hours + " h</td>" +
        '<td class="muted">' + esc(r.suggestion) + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">客流环控耦合分析</h1>' +
      '<span class="level-badge line">' + icon("chart-line", 13) + "线路级 · " + esc(LINE[APP.state.line].line_name) + "</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("users", 14) + "车站耦合分析</h3><span class='meta'>点击查看策略</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>车站</th><th style="text-align:right">客流热量 kW</th><th style="text-align:right">外气温 ℃</th><th style="text-align:right">冷源负荷</th><th style="text-align:right">活塞风</th><th style="text-align:right">可减开风机</th><th>建议</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>" +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("wind", 14) + "冷源与风机组合</h3><span class='meta' id='sim-meta'></span></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-coup"></div></div></div>' +
      "</div>";

    content.querySelectorAll("tr[data-id]").forEach(function (tr) {
      tr.addEventListener("click", function () { state.sel = tr.dataset.id; render(); });
    });
    drawCoup();
  }

  function drawCoup() {
    var el = $("#cv-coup");
    if (!el) return;
    var r = M.couplingAnalysis.filter(function (c) { return c.station_id === state.sel; })[0];
    if (!r) return;
    var meta = $("#sim-meta");
    if (meta) meta.textContent = ST[r.station_id].name;
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 50, right: 14, top: 20, bottom: 26 },
      xAxis: { type: "category", data: ["客流热量 kW", "冷源负荷 %", "活塞风系数×100"] },
      yAxis: { type: "value", axisLabel: { color: "#64748B" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [{
        type: "bar", barMaxWidth: 42,
        data: [
          { value: r.passenger_heat_kw, itemStyle: { color: "#F97316" } },
          { value: r.chiller_load_pct, itemStyle: { color: "#0EA5E9" } },
          { value: Math.round(r.piston_wind * 100), itemStyle: { color: "#059669" } },
        ],
        label: { show: true, position: "top", color: "#334155", fontFamily: "JetBrains Mono, monospace" },
      }],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  if (APP.state.level !== "line") { APP.state.level = "line"; localStorage.setItem("sm-level", "line"); }
  APP.renderShell({ active: "coupling", title: "客流环控耦合分析" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "network") location.href = "net-overview.html";
    else { EUI.disposeAll(); render(); }
  });
})();