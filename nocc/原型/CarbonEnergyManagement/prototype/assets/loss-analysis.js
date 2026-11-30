/* 页面：能源监控 · 损耗可视化（loss-analysis.html）
   依据 pages/energy-monitoring.md §6；图表用 ECharts */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var TODAY = "2026-11-27";
  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var PROFILE = {}; M.lineEnergyProfile.forEach(function (p) { PROFILE[p.line_id] = p; });
  var MONTHS = ["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

  function lineLossMap() { var m = {}; M.lineLoss.forEach(function (l) { m[l.line_id] = l; }); return m; }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var lmap = lineLossMap();
    var lineIds = M.lines.map(function (l) { return l.line_id; });

    var totalKwh = 0, lossKwh = 0, tracKwh = 0, tracLossKwh = 0;
    lineIds.forEach(function (id) {
      var p = PROFILE[id];
      totalKwh += p.daily_kwh;
      lossKwh += p.daily_kwh * lmap[id].loss_rate / 100;
      var te = p.daily_kwh * p.sys_shares[0].share;
      tracKwh += te;
      tracLossKwh += te * lmap[id].traction_loss_rate / 100;
    });
    var netLossRate = +(lossKwh / totalKwh * 100).toFixed(2);
    var netTracLossRate = +(tracLossKwh / tracKwh * 100).toFixed(2);

    var todayLoss = M.domainDaily.filter(function (r) { return r.domain_code === "LOSS" && r.date === TODAY; }).reduce(function (s, r) { return s + r.kwh; }, 0);
    var yLoss = M.domainDaily.filter(function (r) { return r.domain_code === "LOSS" && r.date !== TODAY; }).reduce(function (s, r) { return s + r.kwh; }, 0) / 29;
    var mom = yLoss ? (todayLoss - yLoss) / yLoss * 100 : 0;

    var kpi =
      '<div class="kpi-grid k4">' +
      kpiCard("git-branch", "线网线损率", netLossRate + '<small>%</small>', "", "按线能耗加权 · 分线 2.9%/3.4%/3.1%", E.tip("线损率", "线损率=(总进线电量−分系统计量电量合计)÷总进线电量", "供电系统损耗，非计量域")) +
      kpiCard("zap", "牵引网损耗率", netTracLossRate + '<small>%</small>', "", "按牵引电量加权", E.tip("牵引网损耗率", "牵引网损耗率=牵引网损耗电量÷牵引供电输入电量", "按牵引变电所分区核算")) +
      kpiCard("activity", "今日损耗电量", E.kwh(todayLoss) + '<small>kWh</small>', "", "全网今日损耗（含线损）", "") +
      kpiCard("trending-up", "损耗环比", (mom > 0 ? "+" : "") + mom.toFixed(1) + '<small>%</small>', "", "较近 30 日均值", "") +
      "</div>";

    var tss = M.tractionSubstations;
    var tLoss = M.tractionLoss;
    var tsNodes = tss.map(function (ts) {
      var t = tLoss.filter(function (x) { return x.ts_id === ts.ts_id; })[0];
      var rate = t ? t.loss_rate : 0;
      var color = rate >= 2.2 ? "#DC2626" : rate >= 1.8 ? "#F59E0B" : "#059669";
      return { id: ts.ts_id, name: ts.name.replace("牵引变电所", ""), full: ts.name, lineId: ts.line_id, value: t ? t.loss_kwh : 0, rate: rate, color: color };
    });

    var detailRows = tsNodes.map(function (n) {
      var t = tLoss.filter(function (x) { return x.ts_id === n.id; })[0];
      var st = n.rate >= 2.2 ? '<span class="badge badge-alarm">' + icon("octagon-alert", 12) + "高损耗</span>"
        : n.rate >= 1.8 ? '<span class="badge badge-warning">' + icon("alert-triangle", 12) + "偏高</span>"
        : '<span class="badge badge-normal">' + icon("check-circle", 12) + "正常</span>";
      return '<tr><td>' + esc(LINE[n.lineId].line_name) + "</td><td>" + esc(n.full) + '</td><td class="num">' + E.kwh(t.traction_kwh) + '</td><td class="num">' + E.kwh(n.value) + '</td><td class="num" style="color:' + esc(n.color) + '">' + n.rate.toFixed(2) + "%</td><td>" + st + "</td></tr>";
    });

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">损耗可视化</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 全线路</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("git-branch", 14) + '牵引网损耗分区</h3><span class="meta">线网 → 线路 → 牵引变电所 · 按损耗率着色</span></div>' +
      '<div class="panel-body"><div class="chart-box h300" id="cv-partition"></div></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + '牵引网损耗率排行</h3><span class="meta">% · 2026-11</span></div>' +
      '<div class="panel-body"><div class="chart-box h240" id="cv-rank"></div></div></div>' +
      "</div>" +
      '<div class="panel"><div class="panel-head"><h3>' + icon("activity", 14) + '损耗率趋势</h3><span class="meta">近 12 月 · 线损率 / 牵引网损耗率（%）</span></div>' +
      '<div class="panel-body"><div class="chart-box" id="cv-trend"></div></div></div>' +
      '<div class="panel"><div class="panel-head"><h3>' + icon("list-checks", 14) + '分区损耗明细</h3><span class="meta">牵引变电所 · 2026-11</span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>线路</th><th>牵引变电所</th><th style="text-align:right">牵引电量 kWh</th><th style="text-align:right">损耗电量 kWh</th><th style="text-align:right">损耗率</th><th>状态</th></tr></thead><tbody>' + detailRows.join("") + "</tbody></table></div></div>";

    drawPartition(tsNodes);
    drawRank(tsNodes);
    drawTrend();
  }

  function drawPartition(tsNodes) {
    var el = $("#cv-partition");
    if (!el) return;
    var lineIds = M.lines.map(function (l) { return l.line_id; });
    var tLoss = M.tractionLoss;
    var lineVals = lineIds.map(function (id, i) {
      var v = tLoss.filter(function (t) { return t.line_id === id; }).reduce(function (s, t) { return s + t.loss_kwh; }, 0);
      return { name: LINE[id].line_name, value: v, color: E.SERIES[i] };
    });
    var nodes = [{ name: "线网", itemStyle: { color: "#064E3B" } }];
    var links = [];
    lineVals.forEach(function (l) { nodes.push({ name: l.name, itemStyle: { color: l.color } }); links.push({ source: "线网", target: l.name, value: l.value }); });
    tsNodes.forEach(function (n) {
      nodes.push({ name: n.full, itemStyle: { color: n.color } });
      links.push({ source: LINE[n.lineId].line_name, target: n.full, value: n.value });
    });
    E.chart(el, {
      tooltip: { trigger: "item", triggerOn: "mousemove", formatter: function (p) { return p.dataType === "edge" ? p.data.source + " → " + p.data.target + "：" + E.kwh(p.data.value) + " kWh" : p.name + "：" + E.kwh(p.value) + " kWh"; } },
      series: [{
        type: "sankey", data: nodes, links: links,
        left: 8, right: 130, top: 10, bottom: 10,
        nodeWidth: 13, nodeGap: 10, nodeAlign: "justify",
        lineStyle: { color: "gradient", opacity: 0.22, curveness: 0.5 },
        label: { color: "#334155", fontSize: 10.5 },
        emphasis: { focus: "adjacency" },
      }],
    });
  }

  function drawRank(tsNodes) {
    var el = $("#cv-rank");
    if (!el) return;
    var rows = tsNodes.slice().sort(function (a, b) { return b.rate - a.rate; });
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return v.toFixed(2) + "%"; } },
      grid: { left: 90, right: 44, top: 10, bottom: 26 },
      xAxis: { type: "value", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: "{value}%" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      yAxis: { type: "category", data: rows.map(function (r) { return r.name; }), axisLabel: { color: "#334155", fontSize: 10.5 } },
      series: [{ type: "bar", barWidth: 13, data: rows.map(function (r) { return { value: +r.rate.toFixed(2), itemStyle: { color: r.color, borderRadius: [0, 3, 3, 0] } }; }), label: { show: true, position: "right", color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: function (p) { return p.value.toFixed(2) + "%"; } } }],
    });
  }

  function drawTrend() {
    var el = $("#cv-trend");
    if (!el) return;
    var lmap = lineLossMap();
    var lineIds = M.lines.map(function (l) { return l.line_id; });
    var netLine = 0, tot = 0;
    lineIds.forEach(function (id) { netLine += PROFILE[id].daily_kwh * lmap[id].loss_rate; tot += PROFILE[id].daily_kwh; });
    var baseLine = netLine / tot;
    var netTrac = 0, totT = 0;
    lineIds.forEach(function (id) { var te = PROFILE[id].daily_kwh * PROFILE[id].sys_shares[0].share; netTrac += te * lmap[id].traction_loss_rate; totT += te; });
    var baseTrac = netTrac / totT;
    function series(base, amp) { return MONTHS.map(function (m, i) { return +(base * (1 + amp * Math.sin(i / 2.2))).toFixed(2); }); }
    E.chart(el, {
      tooltip: { trigger: "axis", valueFormatter: function (v) { return v.toFixed(2) + "%"; } },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 46, right: 16, top: 34, bottom: 26 },
      xAxis: { type: "category", data: MONTHS, axisLabel: { color: "#64748B", fontSize: 10 } },
      yAxis: { type: "value", name: "%", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [
        { name: "线损率", type: "line", data: series(baseLine, 0.05), smooth: true, symbol: "circle", symbolSize: 4, lineStyle: { color: "#DC2626", width: 2 }, itemStyle: { color: "#DC2626" } },
        { name: "牵引网损耗率", type: "line", data: series(baseTrac, 0.07), smooth: true, symbol: "circle", symbolSize: 4, lineStyle: { color: "#059669", width: 2, type: "dashed" }, itemStyle: { color: "#059669" } },
      ],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "loss-analysis", title: "损耗可视化" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();
