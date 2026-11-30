/* 页面：关联建模分析 · 设备健康预测（device-health.html）依据 pages/modeling-analysis.md §5 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var devices = M.devices;
  var state = { sel: devices[0].device_id };
  var MONTHS = ["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

  function riskBadge(r) {
    var cls = r === "正常" ? "badge-normal" : r === "关注" ? "badge-warning" : "badge-alarm";
    var ic = r === "正常" ? "check-circle" : r === "关注" ? "alert-triangle" : "octagon-alert";
    return '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(r) + "</span>";
  }

  function trendFor(d) {
    var t = M.deviceHealthTrend.filter(function (x) { return x.device_id === d.device_id; })[0];
    if (t) return t.points.map(function (p) { return p.score; });
    var seed = 7;
    for (var i = 0; i < d.device_id.length; i++) seed = (seed * 31 + d.device_id.charCodeAt(i)) >>> 0;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var arr = [];
    for (var k = 0; k < 12; k++) arr.push(Math.max(40, Math.round(d.health_score + (rnd() - 0.5) * 8 - k * 0.5)));
    return arr;
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var warn = devices.filter(function (d) { return d.risk !== "正常"; }).length;
    var avg = Math.round(devices.reduce(function (s, d) { return s + d.health_score; }, 0) / devices.length);

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("server", "设备总数", devices.length + '<small>台</small>', "", "4 类 × 3 线", "") +
      kpiCard("octagon-alert", "预警·关注", warn + '<small>台</small>', "", "需安排检修", "") +
      kpiCard("heart-pulse", "平均健康度", avg + '<small>分</small>', "", "跨线路样本集", E.tip("健康度", "健康度=多指标融合的 0–100 评分", "跨线路同类设备样本训练")) +
      kpiCard("layers", "跨线路样本", "3", "", "中心训练 · 向线路发布", "") +
      "</div>";

    var rows = devices.map(function (d) {
      var sel = d.device_id === state.sel ? " selected" : "";
      var barColor = d.health_score >= 80 ? "#059669" : d.health_score >= 60 ? "#F59E0B" : "#DC2626";
      return '<tr data-id="' + esc(d.device_id) + '" class="' + sel + '">' +
        '<td class="mono">' + esc(d.device_id) + "</td><td>" + esc(d.name) + "</td>" +
        "<td>" + esc(d.type) + "</td><td>" + esc(LINE[d.line_id].line_name) + " · " + esc(d.location) + "</td>" +
        '<td style="min-width:110px"><div class="progress"><div class="bar" style="width:' + d.health_score + "%;background:" + barColor + '"></div></div><span class="mono" style="font-size:11px">' + d.health_score + "</span></td>" +
        '<td class="num">' + d.remaining_life_months + " 月</td><td>" + riskBadge(d.risk) + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">设备健康预测</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 寿命预测与故障预警</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("server", 14) + "设备列表</h3><span class='meta'>变压器 / 变频器 / 马保 / 软启</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>编号</th><th>设备</th><th>类型</th><th>线路·场站</th><th>健康度</th><th style="text-align:right">剩余寿命</th><th>风险</th></tr></thead><tbody>' + rows + "</tbody></table></div></div>" +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("heart-pulse", 14) + "健康度趋势</h3><span class='meta' id='detail-meta'></span></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-health"></div>' +
      '<div class="notice-bar" style="margin-top:8px" id="advice"></div></div></div>' +
      "</div>";

    content.querySelectorAll("tr[data-id]").forEach(function (tr) {
      tr.addEventListener("click", function () { state.sel = tr.dataset.id; render(); });
    });
    drawTrend();
  }

  function drawTrend() {
    var d = devices.filter(function (x) { return x.device_id === state.sel; })[0] || devices[0];
    var meta = $("#detail-meta");
    if (meta) meta.textContent = d.name;
    var el = $("#cv-health");
    if (el) {
      var scores = trendFor(d);
      E.chart(el, {
        tooltip: { trigger: "axis", valueFormatter: function (v) { return v + " 分"; } },
        grid: { left: 42, right: 12, top: 16, bottom: 26 },
        xAxis: { type: "category", data: MONTHS.map(function (m) { return m.slice(2); }), axisLabel: { color: "#64748B", fontSize: 10 } },
        yAxis: { type: "value", min: 0, max: 100, axisLabel: { color: "#64748B" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
        series: [{
          name: "健康度", type: "line", data: scores, smooth: true, symbol: "circle", symbolSize: 4,
          lineStyle: { color: d.risk === "正常" ? "#059669" : "#F59E0B", width: 2 },
          itemStyle: { color: d.risk === "正常" ? "#059669" : "#F59E0B" },
          areaStyle: { opacity: 0.12 },
          markLine: { silent: true, symbol: "none", lineStyle: { color: "#DC2626", type: "dashed" }, label: { formatter: "预警线 60", color: "#DC2626" }, data: [{ yAxis: 60 }] },
        }],
      });
    }
    var adv = $("#advice");
    if (adv) {
      var tip = d.risk === "预警" ? "健康度低于预警线，建议 30 天内安排检修，剩余寿命约 " + d.remaining_life_months + " 个月。"
        : d.risk === "关注" ? "健康度下降趋势，建议纳入检修计划，剩余寿命约 " + d.remaining_life_months + " 个月。"
        : "运行正常，剩余寿命约 " + d.remaining_life_months + " 个月。";
      adv.innerHTML = icon(d.risk === "正常" ? "check-circle" : "alert-triangle", 14) + "<span>" + esc(tip) + "</span>";
    }
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "device-health", title: "设备健康预测" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();