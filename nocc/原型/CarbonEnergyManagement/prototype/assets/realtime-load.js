/* 页面：能源监控 · 实时负荷监控（realtime-load.html）
   依据 pages/energy-monitoring.md §4；曲线用 ECharts */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var TODAY = "2026-11-27";
  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var PROFILE = {}; M.lineEnergyProfile.forEach(function (p) { PROFILE[p.line_id] = p; });
  var state = { tractionOnly: false };

  function curLine() { return APP.state.line; }
  function curve() { return M.loadCurve.filter(function (p) { return p.line_id === curLine(); }); }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var id = curLine();
    var p = PROFILE[id];
    var cv = curve();
    var last = cv[cv.length - 1];
    var alerts = [];
    cv.forEach(function (pt, i) { if (pt.load_kw > p.capacity_kw) alerts.push(i); });
    var maxPt = cv.slice().sort(function (a, b) { return b.load_kw - a.load_kw; })[0];

    var kpi =
      '<div class="kpi-grid k4">' +
      kpiCard("activity", "当前总负荷", E.kw(last.load_kw) + '<small>kW</small>', "", "实时 · " + last.time + " · 刷新 ≤5s", "") +
      kpiCard("zap", "牵引负荷", E.kw(last.traction_kw) + '<small>kW</small>', "", "占总负荷 " + (last.traction_kw / last.load_kw * 100).toFixed(0) + "%", "") +
      kpiCard("octagon-alert", "越限点数", alerts.length + '<small>个</small>', "", "今日 15 分钟采样 · 容量 " + E.kw(p.capacity_kw) + " kW", "") +
      kpiCard("clock", "最高负荷时段", "", "", esc(maxPt.time) + " · " + E.kw(maxPt.load_kw) + " kW", "") +
      "</div>";

    var sh = {};
    p.sys_shares.forEach(function (s) { sh[s.code] = s.share; });
    var nonTrac = sh.HV + sh.PL + sh.WS + sh.ES + sh.CM;
    var sysMeta = [
      { code: "TR", name: "牵引供电", color: "#064E3B" },
      { code: "HV", name: "环控通风", color: "#0EA5E9" },
      { code: "PL", name: "动力照明", color: "#F59E0B" },
      { code: "WS", name: "给排水", color: "#14B8A6" },
      { code: "ES", name: "电扶梯", color: "#8B5CF6" },
      { code: "CM", name: "商业", color: "#F97316" },
    ];

    // ③ 分系统实时列表
    var sysList = sysMeta.map(function (m) {
      var v = m.code === "TR" ? last.traction_kw : (last.load_kw - last.traction_kw) * (sh[m.code] / nonTrac);
      var pct = (v / last.load_kw * 100).toFixed(1);
      var st = (m.code === "TR" && alerts.length) ? '<span class="badge badge-warning">' + icon("alert-triangle", 12) + "预警</span>"
        : '<span class="badge badge-normal">' + icon("wifi", 12) + "正常</span>";
      return '<tr><td><span class="sw" style="display:inline-block;width:9px;height:9px;border-radius:2px;background:' + esc(m.color) + '"></span> ' + esc(m.name) + '</td><td class="num">' + E.kw(v) + '</td><td class="num">' + pct + "%</td><td>" + st + "</td></tr>";
    });

    var alarmRows = M.energyAlarms.filter(function (a) { return a.line_id === id && a.status === "活动中"; });

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">实时负荷监控</h1>' +
      '<span class="level-badge line">' + icon("activity", 13) + "线路级 · " + esc(LINE[id].line_name) + "</span>" +
      '<div class="actions"><button class="chip-toggle' + (state.tractionOnly ? " on" : "") + '" id="traction-view">' + icon("zap", 14) + "牵引专用视图</button></div></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("activity", 14) + '全系统实时负荷曲线</h3><span class="meta">单位：kW · 支持缩放/复位</span></div>' +
      '<div class="panel-body"><div class="chart-box" id="cv-curve"></div></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("list-checks", 14) + '分系统实时负荷</h3><span class="meta">' + last.time + "</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>分系统</th><th style="text-align:right">当前 kW</th><th style="text-align:right">占比</th><th>状态</th></tr></thead><tbody>' + sysList.join("") + "</tbody></table></div></div>" +
      "</div>" +
      '<div class="panel"><div class="panel-head"><h3>' + icon("bell", 14) + '越限与告警</h3><span class="meta">本线活动中事件 ' + alarmRows.length + " 条</span></div>" +
      '<div class="panel-body"><div style="max-height:220px;overflow-y:auto">' +
      (alarmRows.length ? alarmRows.map(function (a) {
        var cls = a.level === "紧急" ? "badge-alarm" : a.level === "重要" ? "badge-warning" : "badge-neutral";
        var ic = a.level === "紧急" ? "octagon-alert" : a.level === "重要" ? "alert-triangle" : "info";
        return '<div style="display:flex;gap:8px;align-items:center;padding:7px 8px;border-radius:6px;border-left:2px solid #DC2626;background:rgba(220,38,38,0.04);font-size:12px;margin-bottom:6px">' +
          '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(a.level) + "</span>" +
          '<span style="flex:1" title="' + esc(a.content) + '">' + esc(a.content) + "</span>" +
          '<span class="muted">' + esc(a.source) + " · " + esc(a.start_time.slice(11, 16)) + "</span></div>";
      }).join("") : '<div class="empty-state">' + icon("check-circle", 22) + "<p>当前无越限告警</p></div>") +
      "</div></div></div>";

    drawCurve(cv, p, sysMeta, sh, nonTrac, alerts);
    $("#traction-view").addEventListener("click", function () { state.tractionOnly = !state.tractionOnly; EUI.disposeAll(); render(); });
  }

  function drawCurve(cv, p, sysMeta, sh, nonTrac, alerts) {
    var el = $("#cv-curve");
    if (!el) return;
    var labels = cv.map(function (x) { return x.time; });
    var series;
    if (state.tractionOnly) {
      series = [{ name: "牵引供电", type: "line", data: cv.map(function (x) { return x.traction_kw; }), smooth: true, symbol: "none", lineStyle: { color: "#064E3B", width: 2 }, areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "rgba(6,78,59,0.2)" }, { offset: 1, color: "rgba(6,78,59,0.02)" }] } } }];
    } else {
      series = sysMeta.map(function (m, i) {
        var data = cv.map(function (x) { return m.code === "TR" ? x.traction_kw : (x.load_kw - x.traction_kw) * (sh[m.code] / nonTrac); });
        return { name: m.name, type: "line", data: data, smooth: true, symbol: "none", lineStyle: { color: m.color, width: i === 0 ? 2 : 1.4, type: i === 0 ? "solid" : "dashed" } };
      });
    }
    series[0].markLine = { silent: true, symbol: "none", lineStyle: { color: "#F59E0B", type: "dashed" }, label: { formatter: "越限阈值", color: "#B45309" }, data: [{ yAxis: p.capacity_kw }] };
    series[0].markPoint = { symbol: "circle", symbolSize: 7, itemStyle: { color: "#DC2626" }, label: { show: false }, data: alerts.map(function (i) { return { coord: [labels[i], cv[i].load_kw] }; }) };
    E.chart(el, {
      tooltip: { trigger: "axis", valueFormatter: function (v) { return E.kw(v) + " kW"; } },
      legend: { top: 0, type: "scroll", textStyle: { fontSize: 11 } },
      grid: { left: 60, right: 20, top: 40, bottom: 60 },
      xAxis: { type: "category", data: labels, boundaryGap: false, axisLabel: { color: "#64748B", hideOverlap: true } },
      yAxis: { type: "value", name: "kW", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      dataZoom: [{ type: "inside" }, { type: "slider", height: 18, bottom: 8 }],
      series: series,
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  if (APP.state.level !== "line") { APP.state.level = "line"; localStorage.setItem("sm-level", "line"); }
  APP.renderShell({ active: "realtime-load", title: "实时负荷监控" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "network") location.href = "net-overview.html";
    else { EUI.disposeAll(); render(); }
  });
})();
