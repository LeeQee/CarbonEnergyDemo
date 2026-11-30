/* 页面：能源监控 · 线路能耗管理（line-energy.html）
   依据 pages/line-energy.md（③④ 升级为 7 分域口径）；图表用 ECharts */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var TODAY = "2026-11-27";
  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var PROFILE = {}; M.lineEnergyProfile.forEach(function (p) { PROFILE[p.line_id] = p; });

  function curLine() { return APP.state.line; }
  function profile() { return PROFILE[curLine()]; }
  function lineCurve() { return M.loadCurve.filter(function (p) { return p.line_id === curLine(); }); }
  function domainToday() { return M.domainDaily.filter(function (r) { return r.line_id === curLine() && r.date === TODAY; }); }
  function execRate() {
    var sts = M.strategies.filter(function (s) { return s.line_id === curLine(); });
    if (!sts.length) return 0;
    return sts.filter(function (s) { return s.status === "已完成" || s.status === "执行中"; }).length / sts.length * 100;
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var id = curLine();
    var p = profile();
    var lineLabel = LINE[id].line_name;

    var rows = M.energyDaily.filter(function (r) { return r.line_id === id && r.date === TODAY; });
    var todayKwh = rows[0] ? rows[0].total_kwh : 0;
    var curve = lineCurve();
    var curLoad = curve.length ? curve[curve.length - 1].load_kw : 0;
    var rate = execRate();
    var rateOk = rate >= 90;

    var kpi =
      '<div class="kpi-grid k4">' +
      kpiCard("zap", "今日能耗", E.kwh(todayKwh) + '<small>kWh</small>', "", "进线电量 · " + TODAY, "") +
      kpiCard("activity", "实时负荷", E.kw(curLoad) + '<small>kW</small>', E.spark(curve.slice(-24).map(function (p) { return p.load_kw; }), "#059669"), "当前值 · 实时刷新 ≤5s", "") +
      kpiCard("layers", "峰平谷分布", "", E.stackedMini([p.peak_share, p.flat_share, p.valley_share], ["#DC2626", "#F59E0B", "#059669"]), "峰 " + (p.peak_share * 100).toFixed(0) + "% · 平 " + (p.flat_share * 100).toFixed(0) + "% · 谷 " + (p.valley_share * 100).toFixed(0) + "%", "") +
      kpiCard("target", "节能策略执行率", rate.toFixed(0) + '<small>%</small>', "", (rateOk ? '<span class="txt-ok">达标</span>' : '<span class="badge badge-warning">' + icon("alert-triangle", 12) + "未达标</span>") + " · 目标 ≥90%", E.tip("节能策略执行率", "执行率=已完成+执行中策略数÷策略总数", "含待启动/已延期策略（置顶展示）")) +
      "</div>";

    // ③ 分域环形
    var dt = domainToday();
    var ringTotal = dt.reduce(function (s, r) { return s + r.kwh; }, 0);
    var ringData = M.energyDomains.map(function (d) {
      var v = 0; dt.forEach(function (r) { if (r.domain_code === d.code) v = r.kwh; });
      return { name: d.name, value: v, itemStyle: { color: d.color } };
    });

    // ④ 明细表
    var tableRows = M.energyDomains.map(function (d) {
      var todayV = 0, yestV = 0;
      dt.forEach(function (r) { if (r.domain_code === d.code) todayV = r.kwh; });
      var yest = M.domainDaily.filter(function (r) { return r.line_id === id && r.date !== TODAY && r.domain_code === d.code; });
      yest.forEach(function (r) { yestV = r.kwh; });
      var mom = yestV ? (todayV - yestV) / yestV * 100 : 0;
      var pct = ringTotal ? (todayV / ringTotal * 100).toFixed(1) : "0.0";
      var st = d.code === "LOSS" ? '<span class="badge badge-neutral">' + icon("git-branch", 12) + "损耗域</span>"
        : Math.abs(mom) > 15 ? '<span class="badge badge-warning">' + icon("alert-triangle", 12) + "环比异常</span>"
        : '<span class="badge badge-normal">' + icon("check-circle", 12) + "正常</span>";
      return '<tr><td><span class="sw" style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + esc(d.color) + '"></span> ' + esc(d.name) + "</td>" +
        '<td class="num">' + E.fmt(todayV) + "</td>" +
        '<td class="num" style="color:' + (mom > 0 ? "#DC2626" : mom < 0 ? "#059669" : "#64748B") + '">' + (mom > 0 ? "+" : "") + mom.toFixed(1) + "%</td>" +
        '<td class="num">' + pct + "%</td><td>" + st + "</td></tr>";
    });

    // ⑤ 策略跟踪
    var sts = M.strategies.filter(function (s) { return s.line_id === id; })
      .sort(function (a, b) { var act = { "待启动": 0, "已延期": 1, "执行中": 2, "已完成": 3 }; return (act[a.status] || 2) - (act[b.status] || 2); });
    var stratRows = sts.map(function (s) {
      var stBadge = s.status === "已完成" ? '<span class="badge badge-normal">' + icon("check-circle", 12) + "已完成</span>"
        : s.status === "执行中" ? '<span class="badge badge-normal">' + icon("activity", 12) + "执行中</span>"
        : s.status === "待启动" ? '<span class="badge badge-neutral">' + icon("clock", 12) + "待启动</span>"
        : '<span class="badge badge-warning">' + icon("alert-triangle", 12) + "已延期</span>";
      return '<tr><td>' + esc(s.name) + '<span class="sub-line">' + esc(s.category) + "</span></td>" +
        '<td class="num">' + E.kwh(s.target_kwh_year) + "</td>" +
        '<td style="min-width:140px"><div class="progress"><div class="bar' + (s.status === "已延期" ? " danger" : "") + '" style="width:' + s.progress + '%"></div></div></td>' +
        "<td>" + stBadge + "</td>" +
        '<td class="muted">' + esc(s.reason || (s.status === "已完成" ? "已见效 " + E.kwh(s.effect_kwh) : "—")) + "</td></tr>";
    });

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">线路能耗管理</h1>' +
      '<span class="level-badge line">' + icon("chart-line", 13) + "线路级 · " + esc(lineLabel) + "</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("activity", 14) + '实时负荷监控</h3><span class="meta">单位：kW · 牵引为独立图层 · 支持缩放/复位</span></div>' +
      '<div class="panel-body"><div class="chart-box" id="cv-curve"></div></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("pie-chart", 14) + '分系统能耗占比</h3><span class="meta">' + TODAY + " · 7 分域</span></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-ring"></div></div></div>' +
      "</div>" +
      '<div class="panel"><div class="panel-head"><h3>' + icon("list-checks", 14) + '分系统能耗明细</h3><span class="meta">数值右对齐</span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>分域</th><th style="text-align:right">今日能耗 kWh</th><th style="text-align:right">环比</th><th style="text-align:right">占比</th><th>状态</th></tr></thead><tbody>' + tableRows.join("") + "</tbody></table></div></div>" +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("target", 14) + '节能策略执行跟踪</h3><span class="meta">未执行策略置顶 · 含原因列</span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>策略</th><th style="text-align:right">目标节能量 kWh</th><th style="width:160px">执行进度</th><th>状态</th><th>备注 / 延期原因</th></tr></thead><tbody>' + stratRows.join("") + "</tbody></table></div></div>" +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + '节能效果对比</h3><span class="meta">基线 vs 当前（近 12 月）</span></div>' +
      '<div class="panel-body"><div class="chart-box h240" id="cv-effect"></div></div></div>' +
      "</div>";

    drawCurve(curve, p);
    drawRing(ringData, ringTotal);
    drawEffect(id);
  }

  function drawCurve(curve, p) {
    var el = $("#cv-curve");
    if (!el) return;
    var sh = {};
    p.sys_shares.forEach(function (s) { sh[s.code] = s.share; });
    var nonTrac = sh.HV + sh.PL + sh.WS + sh.ES + sh.CM;
    var labels = curve.map(function (x) { return x.time; });
    function mk(name, color, data, dash) {
      return { name: name, type: "line", data: data, smooth: true, symbol: "none", lineStyle: { color: color, width: 2, type: dash ? "dashed" : "solid" } };
    }
    var series = [
      mk("牵引供电", "#064E3B", curve.map(function (x) { return x.traction_kw; })),
      mk("环控通风", "#0EA5E9", curve.map(function (x) { return (x.load_kw - x.traction_kw) * sh.HV / nonTrac; }), true),
      mk("动力照明", "#F59E0B", curve.map(function (x) { return (x.load_kw - x.traction_kw) * sh.PL / nonTrac; }), true),
      mk("给排水", "#14B8A6", curve.map(function (x) { return (x.load_kw - x.traction_kw) * sh.WS / nonTrac; }), true),
      mk("电扶梯", "#8B5CF6", curve.map(function (x) { return (x.load_kw - x.traction_kw) * sh.ES / nonTrac; }), true),
      mk("商业", "#F97316", curve.map(function (x) { return (x.load_kw - x.traction_kw) * sh.CM / nonTrac; }), true),
    ];
    var alerts = [];
    curve.forEach(function (x, i) { if (x.load_kw > p.capacity_kw) alerts.push(i); });
    series[0].markLine = { silent: true, symbol: "none", lineStyle: { color: "#F59E0B", type: "dashed" }, label: { formatter: "越限阈值", color: "#B45309" }, data: [{ yAxis: p.capacity_kw }] };
    series[0].markPoint = { symbol: "circle", symbolSize: 7, itemStyle: { color: "#DC2626" }, label: { show: false }, data: alerts.map(function (i) { return { coord: [labels[i], curve[i].load_kw] }; }) };
    E.chart(el, {
      tooltip: { trigger: "axis", valueFormatter: function (v) { return E.kw(v) + " kW"; } },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 60, right: 20, top: 40, bottom: 60 },
      xAxis: { type: "category", data: labels, boundaryGap: false, axisLabel: { color: "#64748B", hideOverlap: true } },
      yAxis: { type: "value", name: "kW", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      dataZoom: [{ type: "inside" }, { type: "slider", height: 18, bottom: 8 }],
      series: series,
    });
  }

  function drawRing(ringData, total) {
    var el = $("#cv-ring");
    if (!el) return;
    E.chart(el, {
      tooltip: { trigger: "item", formatter: "{b}：{c} kWh（{d}%）" },
      title: { text: E.kwh(total), subtext: "今日总能耗 kWh", left: "center", top: "36%", textStyle: { fontSize: 20, fontFamily: "JetBrains Mono, monospace", color: "#0F172A" }, subtextStyle: { fontSize: 11, color: "#94A3B8" } },
      legend: { orient: "vertical", right: 4, top: "middle", itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11 } },
      series: [{
        type: "pie", radius: ["48%", "70%"], center: ["38%", "52%"],
        data: ringData,
        label: { show: false },
        emphasis: { itemStyle: { shadowBlur: 8, shadowColor: "rgba(0,0,0,0.2)" } },
      }],
    });
  }

  function drawEffect(id) {
    var el = $("#cv-effect");
    if (!el) return;
    var sm = M.savingMonthly.filter(function (r) { return r.line_id === id; });
    var months = sm.map(function (r) { return r.month.slice(2); });
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return E.kwh(v) + " kWh"; } },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 56, right: 12, top: 34, bottom: 26 },
      xAxis: { type: "category", data: months, axisLabel: { color: "#64748B", fontSize: 10 } },
      yAxis: { type: "value", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [
        { name: "基线", type: "bar", barWidth: 6, data: sm.map(function (r) { return r.baseline_kwh; }), itemStyle: { color: "#94A3B8" } },
        { name: "当前", type: "bar", barWidth: 6, data: sm.map(function (r) { return r.actual_kwh; }), itemStyle: { color: "#059669" } },
      ],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  if (APP.state.level !== "line") { APP.state.level = "line"; localStorage.setItem("sm-level", "line"); }
  APP.renderShell({ active: "line-overview", title: "线路能耗管理" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "network") location.href = "net-overview.html";
    else { EUI.disposeAll(); render(); }
  });
})();
