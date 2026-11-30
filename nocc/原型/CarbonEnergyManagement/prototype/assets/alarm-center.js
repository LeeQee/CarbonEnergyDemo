/* 页面：故障管理 · 预警中心（alarm-center.html）
   依据 pages/fault-management.md §1；图表用 ECharts */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var LOC = {}; M.locations.forEach(function (l) { LOC[l.location_id] = l; });
  var DIAG = {}; M.alarmDiagnosis.forEach(function (d) { DIAG[d.event_id] = d; });
  var FAULT = {}; M.faultLibrary.forEach(function (f) { FAULT[f.fault_id] = f; });

  var CAUSE_BADGE = {
    "设备能效劣化": "warning", "运行策略不当": "neutral", "用能行为": "maintenance",
    "外部条件变化": "warning", "计量链路异常": "alarm",
  };
  var CAUSE_RESP = {
    "设备能效劣化": "设备", "运行策略不当": "线路", "用能行为": "车站",
    "外部条件变化": "线网", "计量链路异常": "设备",
  };
  var FACTOR_LABEL = { pax: "客流", air: "外气", ops: "行车", dev: "设备", pwr: "供电" };

  var state = {
    sel: (function () { var a = M.energyAlarms.filter(function (x) { return x.status === "活动中"; })[0]; return a ? a.event_id : M.energyAlarms[0].event_id; })(),
    filters: { level: "", status: "", line: "", cause: "", metricOnly: false },
  };

  function levelBadge(level) {
    var cls = level === "紧急" ? "badge-alarm" : level === "重要" ? "badge-warning" : "badge-neutral";
    var ic = level === "紧急" ? "octagon-alert" : level === "重要" ? "alert-triangle" : "info";
    return '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(level) + "</span>";
  }
  function causeBadge(cause) {
    return '<span class="badge badge-' + (CAUSE_BADGE[cause] || "neutral") + '">' + esc(cause) + "</span>";
  }

  function filtered() {
    var f = state.filters;
    return M.energyAlarms.filter(function (a) {
      var d = DIAG[a.event_id] || {};
      if (f.level && a.level !== f.level) return false;
      if (f.status && a.status !== f.status) return false;
      if (f.line && a.line_id !== f.line) return false;
      if (f.cause && d.cause_type !== f.cause) return false;
      if (f.metricOnly && !d.is_metric_link) return false;
      return true;
    }).sort(function (a, b) {
      var p = { "紧急": 3, "重要": 2, "一般": 1 };
      return (p[b.level] || 0) - (p[a.level] || 0);
    });
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var active = M.energyAlarms.filter(function (a) { return a.status === "活动中"; });
    var urgent = active.filter(function (a) { return a.level === "紧急"; });

    var kpi =
      '<div class="kpi-grid k4">' +
      kpiCard("bell", "活动告警", active.length + '<small>条</small>', "", "实时聚合 · 多因素判定", "") +
      kpiCard("octagon-alert", "紧急告警", urgent.length + '<small>条</small>', "", "需立即处置", "") +
      kpiCard("target", "诊断准确率", "87" + '<small>%</small>', "", "近 30 天模型评估 · 目标 ≥85%", E.tip("诊断准确率", "准确率=判定正确的异常数÷已核实异常数", "多因素关联模型，目标 ≥85%")) +
      kpiCard("trending-down", "误报率", "8" + '<small>%</small>', "", "目标 ≤10%", E.tip("误报率", "误报率=误报数÷判定为异常的告警数", "目标 ≤10%")) +
      "</div>";

    var f = state.filters;
    function chip(group, val, label, on) {
      return '<button class="chip' + (on ? " on" : "") + '" data-f="' + group + '" data-v="' + esc(val) + '">' + esc(label) + "</button>";
    }
    var filterBar =
      '<div class="card"><div class="filter-bar" style="gap:14px">' +
      '<span class="chips">' + chip("level", "", "全部等级", !f.level) + chip("level", "紧急", "紧急", f.level === "紧急") + chip("level", "重要", "重要", f.level === "重要") + chip("level", "一般", "一般", f.level === "一般") + "</span>" +
      '<span class="chips">' + chip("status", "", "全部状态", !f.status) + chip("status", "活动中", "活动中", f.status === "活动中") + chip("status", "已处理", "已处理", f.status === "已处理") + chip("status", "已忽略", "已忽略", f.status === "已忽略") + "</span>" +
      '<select class="select" id="f-line"><option value="">全部线路</option>' + M.lines.map(function (l) { return '<option value="' + l.line_id + '"' + (f.line === l.line_id ? " selected" : "") + ">" + esc(l.line_name) + "</option>"; }).join("") + "</select>" +
      '<select class="select" id="f-cause"><option value="">全部成因</option>' + Object.keys(CAUSE_BADGE).map(function (c) { return '<option value="' + c + '"' + (f.cause === c ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select>" +
      '<button class="chip-toggle' + (f.metricOnly ? " on" : "") + '" id="f-metric">' + icon("git-branch", 14) + "仅计量链路异常</button>" +
      "</div></div>";

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">预警中心</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 异常判定与定位</span></div>" +
      kpi + filterBar +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("bell", 14) + '异常列表</h3><span class="meta" id="list-meta"></span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>等级</th><th>时间</th><th>线路 · 场站</th><th>来源</th><th class="ellipsis">内容</th><th>成因 · 置信度</th><th>计量链路</th></tr></thead><tbody id="list-body"></tbody></table></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("stethoscope", 14) + '诊断详情</h3></div>' +
      '<div class="panel-body" id="detail" style="overflow-y:auto;max-height:560px"></div></div>' +
      "</div>";

    renderList();
    renderDetail();
    bindFilters();
  }

  function renderList() {
    var body = $("#list-body");
    if (!body) return;
    var rows = filtered();
    var meta = $("#list-meta");
    if (meta) meta.textContent = rows.length + " 条";
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="7"><div class="empty-state">' + icon("search", 22) + "<p>无匹配告警，请调整筛选</p></div></td></tr>";
      return;
    }
    if (!rows.some(function (r) { return r.event_id === state.sel; })) state.sel = rows[0].event_id;
    body.innerHTML = rows.map(function (a) {
      var d = DIAG[a.event_id] || { cause_type: "—", confidence: 0, is_metric_link: false };
      var loc = LOC[a.location_id];
      var sel = a.event_id === state.sel ? " selected" : "";
      var metric = d.is_metric_link ? '<span class="badge badge-alarm">' + icon("git-branch", 12) + "计量</span>" : '<span class="muted">—</span>';
      return '<tr data-id="' + esc(a.event_id) + '" class="' + sel + '">' +
        "<td>" + levelBadge(a.level) + "</td>" +
        '<td class="mono">' + esc(a.start_time.slice(11, 16)) + "</td>" +
        "<td>" + esc(a.line_id + " 号线") + '<span class="sub-line">' + esc(loc ? loc.location_name : a.location_id) + "</span></td>" +
        "<td>" + esc(a.source) + "</td>" +
        '<td class="ellipsis" title="' + esc(a.content) + '">' + esc(a.content) + "</td>" +
        "<td>" + causeBadge(d.cause_type) + ' <span class="mono">' + d.confidence + "%</span></td>" +
        "<td>" + metric + "</td></tr>";
    }).join("");
    body.querySelectorAll("tr[data-id]").forEach(function (tr) {
      tr.addEventListener("click", function () {
        state.sel = tr.dataset.id;
        renderList();
        renderDetail();
      });
    });
  }

  function renderDetail() {
    var box = $("#detail");
    if (!box) return;
    var a = M.energyAlarms.filter(function (x) { return x.event_id === state.sel; })[0];
    if (!a) { box.innerHTML = '<div class="empty-state">未选择告警</div>'; return; }
    var d = DIAG[a.event_id] || {};
    var loc = LOC[a.location_id];
    var flt = FAULT[d.fault_match] || null;
    var factors = d.factors || { pax: 0, air: 0, ops: 0, dev: 0, pwr: 0 };

    var traceHtml = (d.trace || []).map(function (t) {
      return '<div class="kv-item" style="display:flex;justify-content:space-between;border-bottom:1px dashed #EAF7F0;padding:4px 0;font-size:12.5px"><span class="muted">' + esc(t.label) + '</span><span class="mono">' + esc(t.value) + "</span></div>";
    }).join("");

    var metricBox = d.is_metric_link ? (
      '<div class="notice-bar" style="margin-top:8px">' + icon("git-branch", 14) +
      '<div style="flex:1"><strong>计量链路异常</strong><br><span style="font-size:12px">' + esc(d.metric_evidence) + "</span></div>" +
      '<button class="btn btn-secondary btn-sm" id="btn-meter">' + icon("eye", 13) + "查看表计</button></div>"
    ) : "";

    var faultHtml = flt ? (
      '<div style="margin-top:6px;padding:8px 10px;background:#F0FDF9;border:1px solid var(--color-border);border-radius:8px;font-size:12.5px">' +
      "<strong>" + esc(flt.name) + '</strong> <span class="muted">（' + esc(flt.fault_id) + "）</span><br>" +
      '<span class="muted">处置建议：</span>' + esc(flt.disposal) + "</div>"
    ) : '<div class="muted">未命中故障库</div>';

    box.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' + levelBadge(a.level) +
      '<span class="mono" style="font-size:12px;color:#64748B">' + esc(a.event_id) + "</span></div>" +
      '<div style="font-size:14px;font-weight:600;margin:6px 0">' + esc(a.content) + "</div>" +
      '<div class="muted" style="font-size:12px">' + esc(a.line_id + " 号线 · " + (loc ? loc.location_name : "") + " · " + a.source) + " · " + esc(a.start_time.slice(5, 16).replace("T", " ")) + "</div>" +
      '<hr style="border:none;border-top:1px solid #EAF7F0;margin:10px 0">' +
      '<div class="section-head" style="padding:0 0 6px;border:none"><h3 style="font-size:13px">' + icon("stethoscope", 13) + "判定结论</h3></div>" +
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">' + causeBadge(d.cause_type) +
      '<span class="mono" style="font-weight:700;color:#0F172A">' + d.confidence + '%</span><span class="muted">置信度</span></div>' +
      '<div class="progress"><div class="bar' + (d.confidence < 75 ? " warn" : "") + '" style="width:' + d.confidence + '%"></div></div>' +
      '<div class="section-head" style="padding:10px 0 4px;border:none"><h3 style="font-size:13px">' + icon("activity", 13) + "多因素贡献</h3></div>" +
      '<div class="chart-box h200" id="factor-chart"></div>' +
      '<div class="section-head" style="padding:8px 0 4px;border:none"><h3 style="font-size:13px">' + icon("list-checks", 13) + "可追溯依据</h3></div>" +
      traceHtml +
      '<div class="section-head" style="padding:10px 0 4px;border:none"><h3 style="font-size:13px">' + icon("database", 13) + "故障库匹配</h3></div>" +
      faultHtml + metricBox +
      '<div style="margin-top:12px;display:flex;gap:8px"><button class="btn btn-primary btn-sm" id="btn-dispatch" style="flex:1">' + icon("send", 13) + "转处置</button></div>";

    drawFactor(factors);

    var btnMeter = $("#btn-meter");
    if (btnMeter) btnMeter.addEventListener("click", function () {
      if (d.related_meter_id) location.href = "meter-detail.html?id=" + encodeURIComponent(d.related_meter_id);
    });
    $("#btn-dispatch").addEventListener("click", function () {
      APP.toast("已生成处置工单并推送至「" + (CAUSE_RESP[d.cause_type] || "线网") + "」责任层级", "success");
    });
  }

  function drawFactor(factors) {
    var el = $("#factor-chart");
    if (!el) return;
    var keys = ["pax", "air", "ops", "dev", "pwr"];
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return (v * 100).toFixed(0) + "%"; } },
      grid: { left: 42, right: 40, top: 8, bottom: 18 },
      xAxis: { type: "value", max: 1, axisLabel: { color: "#94A3B8", formatter: function (v) { return v * 100 + "%"; } }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      yAxis: { type: "category", data: keys.map(function (k) { return FACTOR_LABEL[k]; }), axisLabel: { color: "#334155", fontSize: 11 } },
      series: [{ type: "bar", barWidth: 10, data: keys.map(function (k) { return { value: factors[k] || 0, itemStyle: { color: "#059669", borderRadius: [0, 3, 3, 0] } }; }), label: { show: true, position: "right", color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: function (p) { return (p.value * 100).toFixed(0) + "%"; } } }],
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  function bindFilters() {
    document.querySelectorAll(".chip[data-f]").forEach(function (b) {
      b.addEventListener("click", function () { state.filters[b.dataset.f] = b.dataset.v; EUI.disposeAll(); render(); });
    });
    $("#f-line").addEventListener("change", function (e) { state.filters.line = e.target.value; renderList(); renderDetail(); });
    $("#f-cause").addEventListener("change", function (e) { state.filters.cause = e.target.value; renderList(); renderDetail(); });
    $("#f-metric").addEventListener("click", function () { state.filters.metricOnly = !state.filters.metricOnly; EUI.disposeAll(); render(); });
  }

  APP.renderShell({ active: "alarm-center", title: "预警中心" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();