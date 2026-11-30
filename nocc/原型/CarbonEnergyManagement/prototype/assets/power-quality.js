/* 页面：关联建模分析 · 供电损耗与电能质量关联（power-quality.html）依据 pages/modeling-analysis.md §7 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var rows = M.powerQuality;

  function compBadge(c, w) {
    if (c === "投运异常") return '<span class="badge badge-alarm">' + icon("octagon-alert", 12) + "投运异常</span>";
    if (w) return '<span class="badge badge-warning">' + icon("alert-triangle", 12) + esc(w) + "</span>";
    return '<span class="badge badge-normal">' + icon("check-circle", 12) + "正常</span>";
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var avgPf = (rows.reduce(function (s, r) { return s + r.power_factor; }, 0) / rows.length).toFixed(2);
    var thdOver = rows.filter(function (r) { return r.thd >= 4.5; }).length;
    var weak = rows.filter(function (r) { return r.compensation === "投运异常" || r.weakness; }).length;

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("layers", "分区数", rows.length + '<small>个</small>', "", "主变 / 牵变 / 中压环网", "") +
      kpiCard("gauge", "平均功率因数", avgPf, "", "目标 ≥0.90", E.tip("功率因数", "功率因数=有功功率÷视在功率", "低功率因数 → 线损升高")) +
      kpiCard("activity", "谐波超标分区", thdOver + '<small>个</small>', "", "THD ≥4.5%", E.tip("谐波 THD", "THD=总谐波畸变率，反映谐波含量", "高 THD 与线损正相关")) +
      kpiCard("alert-triangle", "治理薄弱环节", weak + '<small>处</small>', "", "无功补偿/谐波治理", "") +
      "</div>";

    var trs = rows.map(function (r) {
      return '<tr><td>' + esc(r.zone) + "</td><td>" + esc(r.type) + "</td><td>" + esc(LINE[r.line_id].line_name) + "</td>" +
        '<td class="num">' + r.loss_rate.toFixed(1) + "%</td>" +
        '<td class="num" style="color:' + (r.power_factor < 0.90 ? "#DC2626" : "#334155") + '">' + r.power_factor.toFixed(2) + "</td>" +
        '<td class="num" style="color:' + (r.thd >= 4.5 ? "#DC2626" : "#334155") + '">' + r.thd.toFixed(1) + "%</td>" +
        "<td>" + compBadge(r.compensation, r.weakness) + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">供电损耗与电能质量关联</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 功率因数/谐波 ↔ 线损</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-7 panel"><div class="panel-head"><h3>' + icon("list-checks", 14) + "分区明细</h3><span class='meta'>主变 / 牵变 / 中压环网</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>分区</th><th>类型</th><th>线路</th><th style="text-align:right">线损率</th><th style="text-align:right">功率因数</th><th style="text-align:right">THD</th><th>补偿状态</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>" +
      '<div class="col-5 panel"><div class="panel-head"><h3>' + icon("git-branch", 14) + "谐波 ↔ 线损关联</h3><span class='meta'>散点 · 按补偿状态着色</span></div>" +
      '<div class="panel-body"><div class="chart-box h260" id="cv-scatter"></div></div></div>' +
      "</div>";

    drawScatter();
  }

  function drawScatter() {
    var el = $("#cv-scatter");
    if (!el) return;
    var data = rows.map(function (r) {
      return {
        name: r.zone,
        value: [+r.thd.toFixed(1), +r.loss_rate.toFixed(1)],
        itemStyle: { color: r.compensation === "投运异常" ? "#DC2626" : r.weakness ? "#F59E0B" : "#059669" },
      };
    });
    E.chart(el, {
      tooltip: { trigger: "item", formatter: function (p) { return p.name + "<br>THD " + p.value[0] + "% · 线损率 " + p.value[1] + "%"; } },
      grid: { left: 48, right: 20, top: 24, bottom: 34 },
      xAxis: { type: "value", name: "谐波 THD %", nameTextStyle: { color: "#64748B" }, axisLabel: { color: "#64748B" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      yAxis: { type: "value", name: "线损率 %", nameTextStyle: { color: "#64748B" }, axisLabel: { color: "#64748B" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [{ type: "scatter", symbolSize: 14, data: data, label: { show: true, position: "top", fontSize: 10, color: "#64748B", formatter: function (p) { return p.name; } } }],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "power-quality", title: "供电损耗与电能质量关联" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();