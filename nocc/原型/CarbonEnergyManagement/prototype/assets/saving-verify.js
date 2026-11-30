/* 页面：能源报告 · 节能效果验证报告（saving-verify.html）依据 pages/energy-report.md §4 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var rows = M.savingVerify;
  var state = { sel: rows[0].verify_id };

  function basisBadge(b) {
    var ic = b === "验收" ? "badge-check" : b === "结算" ? "calculator" : "leaf";
    return '<span class="badge badge-neutral">' + icon(ic, 12) + esc(b) + "</span>";
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var passed = rows.filter(function (r) { return r.verify_result === "通过"; }).length;
    var totalSaved = rows.reduce(function (s, r) { return s + r.saved_kwh; }, 0);
    var attributed = rows.reduce(function (s, r) { return s + r.attributed_kwh; }, 0);
    var carbon = +(attributed * 0.5703 / 1000).toFixed(0);

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("file-text", "验证项目", rows.length + '<small>个</small>', "", "节能项目验证", "") +
      kpiCard("badge-check", "通过", passed + '<small>个</small>', "", "验证结论", "") +
      kpiCard("trending-down", "累计节能量", E.kwh(totalSaved) + '<small>kWh</small>', "", "基线 − 实际", "") +
      kpiCard("leaf", "认定碳减排", carbon + '<small>tCO₂</small>', "", "按归因节能量折算", E.tip("认定碳减排", "认定碳减排=归因节能量×排放因子", "作为碳减排量认定依据")) +
      "</div>";

    var trs = rows.map(function (r) {
      var sel = r.verify_id === state.sel ? " selected" : "";
      return '<tr data-id="' + esc(r.verify_id) + '" class="' + sel + '">' +
        "<td>" + esc(r.project) + "</td><td>" + esc(LINE[r.line_id].line_name) + "</td>" +
        '<td class="num">' + E.kwh(r.baseline_kwh) + '</td><td class="num">' + E.kwh(r.actual_kwh) + '</td>' +
        '<td class="num">' + E.kwh(r.saved_kwh) + '</td><td class="num" style="color:#059669">' + E.kwh(r.attributed_kwh) + "</td>" +
        '<td><span class="badge badge-normal">' + icon("check-circle", 12) + esc(r.verify_result) + "</span></td>" +
        "<td>" + basisBadge(r.basis) + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">节能效果验证报告</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 验收/结算/碳减排认定依据</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("badge-check", 14) + "验证报告清单</h3><span class='meta'>点击查看详情</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>项目</th><th>线路</th><th style="text-align:right">基线 kWh</th><th style="text-align:right">实际 kWh</th><th style="text-align:right">节能量</th><th style="text-align:right">归因节能量</th><th>结论</th><th>依据</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>" +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + "验证详情</h3><span class='meta' id='detail-meta'></span></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-verify"></div><div id="detail-side"></div></div></div>' +
      "</div>";

    content.querySelectorAll("tr[data-id]").forEach(function (tr) {
      tr.addEventListener("click", function () { state.sel = tr.dataset.id; render(); });
    });
    drawDetail();
  }

  function drawDetail() {
    var r = rows.filter(function (x) { return x.verify_id === state.sel; })[0] || rows[0];
    var meta = $("#detail-meta");
    if (meta) meta.textContent = r.project;
    var el = $("#cv-verify");
    if (el) {
      E.chart(el, {
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return E.kwh(v) + " kWh"; } },
        grid: { left: 56, right: 14, top: 20, bottom: 26 },
        xAxis: { type: "category", data: ["基线", "实际"] },
        yAxis: { type: "value", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
        series: [{ type: "bar", barMaxWidth: 48, data: [{ value: r.baseline_kwh, itemStyle: { color: "#94A3B8" } }, { value: r.actual_kwh, itemStyle: { color: "#059669" } }], label: { show: true, position: "top", fontFamily: "JetBrains Mono, monospace", formatter: function (p) { return E.kwh(p.value); } } }],
      });
    }
    var side = $("#detail-side");
    if (side) {
      side.innerHTML =
        '<div style="margin-top:10px;font-size:12.5px">' +
        '<div class="kv-item" style="display:flex;justify-content:space-between;padding:3px 0"><span class="muted">总节能量</span><span class="mono">' + E.kwh(r.saved_kwh) + " kWh</span></div>" +
        '<div class="kv-item" style="display:flex;justify-content:space-between;padding:3px 0"><span class="muted">归因节能量</span><span class="mono" style="color:#059669">' + E.kwh(r.attributed_kwh) + " kWh</span></div>" +
        '<div class="kv-item" style="display:flex;justify-content:space-between;padding:3px 0"><span class="muted">验证日期</span><span class="mono">' + esc(r.verify_date) + "</span></div>" +
        '<div class="kv-item" style="display:flex;justify-content:space-between;padding:3px 0"><span class="muted">用途</span>' + basisBadge(r.basis) + "</div>" +
        '<div class="notice-bar" style="margin-top:8px">' + icon("info", 14) + "<span>作为节能项目" + esc(r.basis) + "的技术依据，数据可追溯。</span></div>" +
        "</div>";
    }
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "saving-verify", title: "节能效果验证报告" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();