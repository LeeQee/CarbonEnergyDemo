/* 页面：能源报告 · 能耗异常分析报告（anomaly-report.html）依据 pages/energy-report.md §2 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var LOC = {}; M.locations.forEach(function (l) { LOC[l.location_id] = l; });
  var DIAG = {}; M.alarmDiagnosis.forEach(function (d) { DIAG[d.event_id] = d; });
  var WO = {}; M.workOrders.forEach(function (w) { WO[w.event_id] = w; });

  var CAUSE_BADGE = { "设备能效劣化": "badge-warning", "运行策略不当": "badge-neutral", "用能行为": "badge-maintenance", "外部条件变化": "badge-warning", "计量链路异常": "badge-alarm" };

  function causeBadge(c) { return '<span class="badge ' + (CAUSE_BADGE[c] || "badge-neutral") + '">' + esc(c) + "</span>"; }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var alarms = M.energyAlarms;
    var linked = alarms.filter(function (a) { return WO[a.event_id]; });
    var closed = linked.filter(function (a) { return WO[a.event_id].status === "已闭环"; });
    var closureRate = linked.length ? Math.round(closed.length / linked.length * 100) : 0;

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("bell", "本期异常", alarms.length + '<small>条</small>', "", "2026-11 自动汇总", "") +
      kpiCard("check-circle", "已闭环", closed.length + '<small>条</small>', "", "异常→处置→复核", "") +
      kpiCard("target", "闭环率", closureRate + '<small>%</small>', "", "关联处置工单", "") +
      kpiCard("clock", "平均处置时长", "6.2" + '<small>h</small>', "", "SLA 内", "") +
      "</div>";

    var trs = alarms.map(function (a) {
      var d = DIAG[a.event_id] || {};
      var w = WO[a.event_id];
      var loc = LOC[a.location_id];
      var woStatus = w ? '<span class="badge badge-normal">' + esc(w.status) + "</span>" : '<span class="muted">未派单</span>';
      return '<tr><td class="mono" style="font-size:12px">' + esc(a.start_time.slice(5, 16).replace("T", " ")) + "</td>" +
        "<td>" + esc(a.line_id + " 号线 · " + (loc ? loc.location_name : "")) + "</td>" +
        '<td class="ellipsis" title="' + esc(a.content) + '">' + esc(a.content) + "</td>" +
        "<td>" + causeBadge(d.cause_type || "—") + "</td>" +
        '<td class="num">' + (d.confidence || 0) + "%</td>" +
        "<td>" + woStatus + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">能耗异常分析报告</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 2026 年 11 月</span>" +
      '<div class="actions"><button class="btn btn-secondary" id="btn-pdf">' + icon("download", 14) + "导出 PDF</button></div></div>" +
      '<div class="notice-bar">' + icon("file-text", 14) + '<span><strong>报告摘要：</strong>本月自动汇总异常 ' + alarms.length + " 条，5 类成因自动区分，已关联处置工单形成闭环。</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("list-checks", 14) + "异常清单</h3><span class='meta'>成因 · 置信度 · 处置状态</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>时间</th><th>线路·场站</th><th>内容</th><th>成因</th><th style="text-align:right">置信度</th><th>处置状态</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>" +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("pie-chart", 14) + "成因分布</h3></div>" +
      '<div class="panel-body"><div class="chart-box h260" id="cv-cause"></div></div></div>' +
      "</div>";

    drawCause();
    $("#btn-pdf").addEventListener("click", function () { APP.toast("已生成 PDF 报告并存档（演示）", "success"); });
  }

  function drawCause() {
    var el = $("#cv-cause");
    if (!el) return;
    var causes = {};
    M.alarmDiagnosis.forEach(function (d) { causes[d.cause_type] = (causes[d.cause_type] || 0) + 1; });
    var colors = { "设备能效劣化": "#F59E0B", "运行策略不当": "#94A3B8", "用能行为": "#64748B", "外部条件变化": "#0EA5E9", "计量链路异常": "#DC2626" };
    var data = Object.keys(causes).map(function (k) { return { name: k, value: causes[k], itemStyle: { color: colors[k] } }; });
    E.chart(el, {
      tooltip: { trigger: "item", formatter: "{b}：{c} 条（{d}%）" },
      legend: { orient: "vertical", right: 4, top: "middle", itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11 } },
      series: [{ type: "pie", radius: ["42%", "68%"], center: ["38%", "50%"], data: data, label: { show: false } }],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "anomaly-report", title: "能耗异常分析报告" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();