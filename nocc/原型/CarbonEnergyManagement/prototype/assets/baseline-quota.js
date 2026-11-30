/* 页面：性能管理 · 能耗基准与定额（baseline-quota.html）依据 pages/performance-management.md §1 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var dims = M.baselineDimensions;
  var quotas = M.baselineQuota;

  function reasonBadge(r) {
    if (!r) return '<span class="muted">—</span>';
    var ic = r === "管理原因" ? "users" : r === "设备原因" ? "wrench" : "thermometer";
    return '<span class="badge badge-neutral">' + icon(ic, 12) + esc(r) + "</span>";
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var normal = quotas.filter(function (q) { return q.status === "正常"; }).length;
    var over = quotas.filter(function (q) { return q.status === "超限"; }).length;
    var avgDev = (quotas.reduce(function (s, q) { return s + q.deviation_pct; }, 0) / quotas.length).toFixed(1);

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("calculator", "定额覆盖", quotas.length + '<small>项</small>', "", "3 线路 + 12 车站", "") +
      kpiCard("check-circle", "正常", normal + '<small>项</small>', "", "偏差在限内", "") +
      kpiCard("octagon-alert", "超限", over + '<small>项</small>', "", "区分 3 类原因", E.tip("定额偏差", "偏差=(实际能耗−定额)÷定额", "超限自动预警并区分原因")) +
      kpiCard("gauge", "平均偏差", (avgDev > 0 ? "+" : "") + avgDev + '<small>%</small>', "", "全部项均值", "") +
      "</div>";

    var dimCards = '<div class="grid" style="margin-top:0">' + dims.map(function (d) {
      return '<div class="col-3"><div class="panel" style="padding:10px 12px"><div style="font-size:13px;font-weight:600;display:flex;align-items:center;gap:6px">' + esc(d.dimension) + E.tip(d.dimension, "基准维度", d.tip) + '</div>' +
        '<div class="progress" style="margin-top:6px"><div class="bar" style="width:' + (d.weight * 100) + '%"></div></div>' +
        '<span class="muted" style="font-size:11px">权重 ' + (d.weight * 100).toFixed(0) + "%</span></div></div>";
    }).join("") + "</div>";

    var flow = '<div class="chips" style="padding:4px 0">' +
      ['设定', '审批', '下达', '执行跟踪'].map(function (s, i) {
        return '<span class="chip on" style="cursor:default">' + (i + 1) + ". " + s + "</span>" + (i < 3 ? '<span style="color:#94A3B8">→</span>' : "");
      }).join("") + "</div>";

    var trs = quotas.map(function (q) {
      var st = q.status === "正常" ? '<span class="badge badge-normal">' + icon("check-circle", 12) + "正常</span>" : '<span class="badge badge-alarm">' + icon("octagon-alert", 12) + "超限</span>";
      var devColor = Math.abs(q.deviation_pct) > 2 ? "#DC2626" : "#059669";
      return '<tr><td>' + (q.level === "线路" ? '<span class="badge badge-neutral">线路</span>' : '<span class="badge badge-neutral">车站</span>') + " " + esc(q.scope) + '<span class="sub-line">' + esc(LINE[q.line_id].line_name) + "</span></td>" +
        '<td class="num">' + E.kwh(q.baseline_kwh) + '</td><td class="num">' + E.kwh(q.quota_kwh) + '</td><td class="num">' + E.kwh(q.actual_kwh) + '</td>' +
        '<td class="num" style="color:' + devColor + ';font-weight:600">' + (q.deviation_pct > 0 ? "+" : "") + q.deviation_pct.toFixed(1) + "%</td>" +
        "<td>" + st + "</td><td>" + reasonBadge(q.reason) + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">能耗基准与定额</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 定额设定与执行跟踪</span></div>" +
      kpi +
      '<div class="panel"><div class="panel-head"><h3>' + icon("layers", 14) + "基准维度</h3><span class='meta'>≥8 项 · 权重可调</span></div><div class='panel-body'>" + dimCards + "</div></div>" +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("list-checks", 14) + "定额执行表</h3><span class='meta'>基准 / 定额 / 实际 / 偏差 / 原因</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>对象</th><th style="text-align:right">基准 kWh</th><th style="text-align:right">定额 kWh</th><th style="text-align:right">实际 kWh</th><th style="text-align:right">偏差</th><th>状态</th><th>超限原因</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>" +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("git-branch", 14) + "定额流转</h3></div>" +
      '<div class="panel-body">' + flow + '<div class="muted" style="font-size:12px;margin-top:6px">定额设定 → 审批 → 下达 → 执行跟踪；偏差超限自动预警并区分管理/设备/外部条件原因。</div>' +
      '<div class="chart-box h220" id="cv-dev" style="margin-top:10px"></div></div></div>' +
      "</div>";

    drawDev();
  }

  function drawDev() {
    var el = $("#cv-dev");
    if (!el) return;
    var labels = quotas.map(function (q) { return q.scope; });
    var data = quotas.map(function (q) { return { value: q.deviation_pct, itemStyle: { color: Math.abs(q.deviation_pct) > 2 ? "#DC2626" : "#059669" } }; });
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return (v > 0 ? "+" : "") + v + "%"; } },
      grid: { left: 52, right: 14, top: 20, bottom: 46 },
      xAxis: { type: "category", data: labels, axisLabel: { color: "#64748B", fontSize: 9, interval: 0, rotate: 30 } },
      yAxis: { type: "value", name: "%", axisLabel: { color: "#64748B" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [{ type: "bar", barMaxWidth: 16, data: data }],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "baseline-quota", title: "能耗基准与定额" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();