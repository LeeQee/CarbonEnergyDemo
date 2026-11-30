/* 页面：关联建模分析 · 用能与运营指标耦合（ops-coupling.html）依据 pages/modeling-analysis.md §8 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var rows = M.opsCoupling;

  function avg(f) { return (rows.reduce(function (s, r) { return s + r[f]; }, 0) / rows.length).toFixed(2); }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("users", "单位客运量能耗", avg("unit_passenger_kwh") + '<small>kWh/万人次</small>', "", "全网均值", E.tip("单位客运量能耗", "单位客运量能耗=总能耗÷客运量", "归一化绩效指标")) +
      kpiCard("activity", "单位车公里能耗", avg("unit_km_kwh") + '<small>kWh/车公里</small>', "", "全网均值", E.tip("单位车公里能耗", "单位车公里能耗=总能耗÷车公里", "运营指标耦合")) +
      kpiCard("zap", "每乘次牵引电耗", avg("per_ride_traction_kwh") + '<small>kWh/乘次</small>', "", "牵引能耗÷乘次", "") +
      kpiCard("power", "每乘次动力电耗", avg("per_ride_power_kwh") + '<small>kWh/乘次</small>', "", "动力能耗÷乘次", "") +
      "</div>";

    var trs = rows.map(function (r) {
      var spike = r.spike_flag ? '<span class="badge badge-warning">' + icon("alert-triangle", 12) + esc(r.spike_cause) + "</span>" : '<span class="muted">—</span>';
      return '<tr><td>' + esc(LINE[r.line_id].line_name) + "</td><td>" + esc(r.period) + "</td>" +
        '<td class="num">' + r.unit_passenger_kwh.toFixed(2) + "</td>" +
        '<td class="num">' + r.unit_km_kwh.toFixed(1) + "</td>" +
        '<td class="num">' + r.per_ride_traction_kwh.toFixed(2) + "</td>" +
        '<td class="num">' + r.per_ride_power_kwh.toFixed(2) + "</td>" +
        "<td>" + spike + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">用能与运营指标耦合</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 跨线路跨时段对比</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-7 panel"><div class="panel-head"><h3>' + icon("list-checks", 14) + "线路 × 时段指标</h3><span class='meta'>高峰 / 平峰</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>线路</th><th>时段</th><th style="text-align:right">单位客运量 kWh/万人次</th><th style="text-align:right">单位车公里 kWh</th><th style="text-align:right">每乘次牵引 kWh</th><th style="text-align:right">每乘次动力 kWh</th><th>异常标记</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>" +
      '<div class="col-5 panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + "跨线路对比</h3><span class='meta'>单位客运量能耗</span></div>" +
      '<div class="panel-body"><div class="chart-box h260" id="cv-ops"></div></div></div>' +
      "</div>";

    drawOps();
  }

  function drawOps() {
    var el = $("#cv-ops");
    if (!el) return;
    var lineIds = M.lines.map(function (l) { return l.line_id; });
    var labels = lineIds.map(function (id) { return LINE[id].line_name; });
    function seriesFor(period) {
      return lineIds.map(function (id) {
        var r = rows.filter(function (x) { return x.line_id === id && x.period === period; })[0];
        return r ? r.unit_passenger_kwh : 0;
      });
    }
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return v + " kWh/万人次"; } },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 56, right: 16, top: 34, bottom: 26 },
      xAxis: { type: "category", data: labels },
      yAxis: { type: "value", name: "kWh/万人次", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [
        { name: "高峰", type: "bar", barMaxWidth: 26, data: seriesFor("高峰"), itemStyle: { color: "#F59E0B" } },
        { name: "平峰", type: "bar", barMaxWidth: 26, data: seriesFor("平峰"), itemStyle: { color: "#059669" } },
      ],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "ops-coupling", title: "用能与运营指标耦合" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();