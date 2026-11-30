/* 页面：接口管理 · 接口状态监控（interface-monitor.html）依据 pages/interface-management.md §1 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var list = M.interfaces;
  var rules = M.routeRules;
  var state = { sel: list[0].id };

  function statusBadge(st) {
    var cls = st === "正常" ? "badge-normal" : st === "告警" ? "badge-warning" : "badge-alarm";
    var ic = st === "正常" ? "check-circle" : st === "告警" ? "alert-triangle" : "octagon-alert";
    return '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(st) + "</span>";
  }

  function trend(iface) {
    var seed = 7;
    for (var i = 0; i < iface.id.length; i++) seed = (seed * 31 + iface.id.charCodeAt(i)) >>> 0;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var qps = [], rt = [];
    for (var h = 0; h < 24; h++) {
      var peak = ((h >= 7 && h <= 9) || (h >= 17 && h <= 19)) ? 1.35 : 0.72;
      qps.push(Math.round(iface.qps * peak * (0.85 + rnd() * 0.3)));
      rt.push(Math.max(5, Math.round(iface.avg_rt * (0.85 + rnd() * 0.35) * (peak > 1 ? 1.2 : 0.9))));
    }
    return { qps: qps, rt: rt };
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var totalQps = list.reduce(function (s, i) { return s + i.qps; }, 0);
    var avgRt = Math.round(list.reduce(function (s, i) { return s + i.avg_rt; }, 0) / list.length);
    var avgTo = (list.reduce(function (s, i) { return s + i.timeout_rate; }, 0) / list.length).toFixed(2);
    var avgErr = (list.reduce(function (s, i) { return s + i.error_rate; }, 0) / list.length).toFixed(2);

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("activity", "总 QPS", E.fmt(totalQps), "", "全部接口 每秒请求合计", E.tip("QPS", "QPS=每秒请求数（Requests per Second）", "吞吐量指标")) +
      kpiCard("clock", "平均响应时间", avgRt + '<small>ms</small>', "", "各接口均值", E.tip("平均响应时间", "平均响应时间=响应耗时总和÷请求数", "目标：常规接口 < 100ms")) +
      kpiCard("alert-triangle", "超时率", avgTo + '<small>%</small>', "", "均值 · 目标 ≤1%", E.tip("超时率", "超时率=超时请求数÷总请求数", "目标 ≤1%")) +
      kpiCard("octagon-alert", "错误率", avgErr + '<small>%</small>', "", "均值 · 目标 ≤0.5%", E.tip("错误率", "错误率=失败请求数÷总请求数", "目标 ≤0.5%")) +
      "</div>";

    var notice = '<div class="notice-bar">' + icon("shield-check", 14) +
      '<span><strong>NOCC 数据湖红线：</strong>禁止建立绕过 NOCC 大数据湖的直连接口；对外接口具备访问鉴权、数据脱敏、操作审计。</span></div>';

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">接口状态监控</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 接口网关微服务</span></div>" +
      kpi + notice +
      '<div class="grid">' +
      '<div class="col-7 panel"><div class="panel-head"><h3>' + icon("server", 14) + "接口列表</h3><span class=\"meta\">点击查看监控趋势</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>接口</th><th>协议</th><th>路由</th><th>服务</th><th style=\"text-align:right\">QPS</th><th style=\"text-align:right\">响应</th><th>状态</th></tr></thead><tbody id="if-body"></tbody></table></div></div>' +
      '<div class="col-5 panel"><div class="panel-head"><h3>' + icon("activity", 14) + "监控趋势</h3><span class=\"meta\" id=\"trend-meta\"></span></div>" +
      '<div class="panel-body"><div class="chart-box h260" id="iv-trend"></div></div></div>' +
      "</div>" +
      '<div class="panel"><div class="panel-head"><h3>' + icon("git-branch", 14) + "网关路由规则</h3><span class=\"meta\">服务 → 路径 → 实例 / 权重 / 超时 / 重试</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>规则</th><th>服务</th><th>路径</th><th>目标实例</th><th style=\"text-align:right\">权重</th><th style=\"text-align:right\">超时</th><th style=\"text-align:right\">重试</th><th>状态</th></tr></thead><tbody>' +
      rules.map(function (r) {
        return '<tr><td class="mono">' + esc(r.id) + "</td><td>" + esc(r.service) + '</td><td class="mono">' + esc(r.path) + '</td><td class="mono">' + esc(r.target) + '</td><td class="num">' + r.weight + '</td><td class="num">' + r.timeout_ms + 'ms</td><td class="num">' + r.retry + "</td><td>" + statusBadge(r.status) + "</td></tr>";
      }).join("") + "</tbody></table></div></div>";

    renderList();
    renderTrend();
  }

  function renderList() {
    var body = $("#if-body");
    if (!body) return;
    body.innerHTML = list.map(function (i) {
      var sel = i.id === state.sel ? " selected" : "";
      return '<tr data-id="' + esc(i.id) + '" class="' + sel + '">' +
        "<td>" + esc(i.name) + '<span class="sub-line mono">' + esc(i.id) + "</span></td>" +
        '<td class="badge badge-neutral">' + esc(i.protocol) + "</td>" +
        '<td class="mono" style="font-size:12px">' + esc(i.route) + "</td>" +
        "<td>" + esc(i.service) + "</td>" +
        '<td class="num">' + E.fmt(i.qps) + "</td>" +
        '<td class="num">' + i.avg_rt + "ms</td>" +
        "<td>" + statusBadge(i.status) + "</td></tr>";
    }).join("");
    body.querySelectorAll("tr[data-id]").forEach(function (tr) {
      tr.addEventListener("click", function () { state.sel = tr.dataset.id; renderList(); renderTrend(); });
    });
  }

  function renderTrend() {
    var el = $("#iv-trend");
    if (!el) return;
    var iface = list.filter(function (i) { return i.id === state.sel; })[0] || list[0];
    var meta = $("#trend-meta");
    if (meta) meta.textContent = iface.name + " · " + iface.protocol;
    var t = trend(iface);
    var hours = []; for (var h = 0; h < 24; h++) hours.push((h < 10 ? "0" + h : h) + ":00");
    E.chart(el, {
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 56, right: 52, top: 34, bottom: 26 },
      xAxis: { type: "category", data: hours, axisLabel: { color: "#64748B", fontSize: 10 } },
      yAxis: [
        { type: "value", name: "QPS", axisLabel: { color: "#64748B" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
        { type: "value", name: "ms", axisLabel: { color: "#B45309" }, splitLine: { show: false } },
      ],
      series: [
        { name: "QPS", type: "bar", data: t.qps, barMaxWidth: 12, itemStyle: { color: "#059669" } },
        { name: "响应时间(ms)", type: "line", yAxisIndex: 1, data: t.rt, smooth: true, symbol: "circle", symbolSize: 4, lineStyle: { color: "#F59E0B", width: 2 }, itemStyle: { color: "#F59E0B" } },
      ],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "interface-monitor", title: "接口状态监控" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();