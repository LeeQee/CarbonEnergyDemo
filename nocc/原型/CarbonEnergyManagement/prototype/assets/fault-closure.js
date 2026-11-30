/* 页面：故障管理 · 故障处置闭环（fault-closure.html）
   依据 pages/fault-management.md §2 */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var DIAG = {}; M.alarmDiagnosis.forEach(function (d) { DIAG[d.event_id] = d; });
  var ALARM = {}; M.energyAlarms.forEach(function (a) { ALARM[a.event_id] = a; });

  var COLS = ["待派单", "处置中", "待复核", "已升级", "已闭环"];
  var LEVEL_COLOR = { "紧急": "#DC2626", "重要": "#F59E0B", "一般": "#64748B" };

  var orders = JSON.parse(JSON.stringify(M.workOrders));

  function countBy(status) { return orders.filter(function (o) { return o.status === status; }).length; }

  function levelBadge(level) {
    var cls = level === "紧急" ? "badge-alarm" : level === "重要" ? "badge-warning" : "badge-neutral";
    var ic = level === "紧急" ? "octagon-alert" : level === "重要" ? "alert-triangle" : "info";
    return '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(level) + "</span>";
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var kpi =
      '<div class="kpi-grid k4">' +
      kpiCard("clock", "待派单", countBy("待派单") + '<small>单</small>', "", "需尽快指派责任层级", "") +
      kpiCard("activity", "处置中", countBy("处置中") + '<small>单</small>', "", "现场处置进行中", "") +
      kpiCard("list-checks", "待复核", countBy("待复核") + '<small>单</small>', "", "处置完成待效果复核", "") +
      kpiCard("check-circle", "已闭环", countBy("已闭环") + '<small>单</small>', "", "已消除并归档知识库", "") +
      "</div>";

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">故障处置闭环</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 诊断-处置-复核闭环</span></div>" +
      kpi +
      '<div class="card" style="padding:12px"><div id="board" style="display:grid;grid-template-columns:repeat(5,1fr);gap:10px"></div></div>' +
      '<div class="muted" style="font-size:12px">提示：点击工单卡片查看详情并操作（派单 / 处置 / 复核 / 升级 / 归档）。当前为演示态，操作改本地状态。</div>';

    renderBoard();
  }

  function renderBoard() {
    var board = $("#board");
    if (!board) return;
    board.innerHTML = COLS.map(function (st) {
      var list = orders.filter(function (o) { return o.status === st; });
      return '<div>' +
        '<div style="display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:2px solid var(--color-border);margin-bottom:8px">' +
        '<strong style="font-size:13px">' + esc(st) + '</strong><span class="badge badge-neutral">' + list.length + "</span></div>" +
        '<div style="display:flex;flex-direction:column;gap:8px;min-height:40px">' +
        (list.length ? list.map(cardHtml).join("") : '<div class="muted" style="font-size:12px;padding:8px">暂无</div>') +
        "</div></div>";
    }).join("");
    board.querySelectorAll("[data-wo]").forEach(function (el) {
      el.addEventListener("click", function () { openWo(el.dataset.wo); });
    });
  }

  function cardHtml(o) {
    var up = o.upgrade_count > 0 ? '<span class="badge badge-alarm">' + icon("trending-up", 11) + "已升级</span>" : "";
    return '<div data-wo="' + esc(o.wo_id) + '" style="background:var(--color-card);border:1px solid var(--color-border);border-left:3px solid ' + (LEVEL_COLOR[o.level] || "#64748B") + ';border-radius:8px;padding:9px 10px;cursor:pointer">' +
      '<div style="display:flex;justify-content:space-between;gap:6px;align-items:flex-start"><strong style="font-size:12.5px;line-height:1.3">' + esc(o.title) + "</strong>" + levelBadge(o.level) + "</div>" +
      '<div class="muted" style="font-size:11.5px;margin-top:4px">责任：' + esc(o.responsibility) + " · " + esc(o.line_id + " 号线") + "</div>" +
      '<div class="muted" style="font-size:11.5px">SLA ' + o.sla_hours + "h · " + esc(o.assignee) + "</div>" +
      (up ? '<div style="margin-top:4px">' + up + "</div>" : "") +
      "</div>";
  }

  function timelineHtml(o) {
    return '<div class="timeline">' + o.timeline.map(function (t) {
      var cls = t.state === "alarm" ? " alarm" : t.state === "active" ? " warning" : "";
      return '<div class="tl-item' + cls + '"><div class="tl-time">' + esc(t.t) + '</div><div class="tl-title">' + esc(t.label) + "</div></div>";
    }).join("") + "</div>";
  }

  function openWo(id) {
    var o = orders.filter(function (x) { return x.wo_id === id; })[0];
    if (!o) return;
    var d = DIAG[o.event_id] || {};
    var a = ALARM[o.event_id] || {};

    var actions = '<button class="btn btn-ghost" data-act="close">关闭</button>';
    if (o.status === "待派单") actions = '<button class="btn btn-ghost" data-act="close">关闭</button><button class="btn btn-primary" data-act="dispatch">' + icon("send", 13) + "派单</button>";
    else if (o.status === "处置中") actions = '<button class="btn btn-ghost" data-act="close">关闭</button><button class="btn btn-primary" data-act="dispose">' + icon("check-circle", 13) + "提交处置</button>";
    else if (o.status === "待复核") actions = '<button class="btn btn-ghost" data-act="close">关闭</button><button class="btn btn-danger" data-act="escalate">' + icon("trending-up", 13) + "未消除·升级</button><button class='btn btn-primary' data-act='verify-ok'>" + icon("check-circle", 13) + "复核消除</button>";
    else if (o.status === "已升级") actions = '<button class="btn btn-ghost" data-act="close">关闭</button><button class="btn btn-primary" data-act="redispatch">' + icon("refresh-cw", 13) + "重新派单</button>";
    else actions = '<button class="btn btn-ghost" data-act="close">关闭</button><button class="btn btn-secondary" data-act="archive">' + icon("save", 13) + "归档知识库</button>";

    var verifyHtml = o.verify_result ? '<span class="badge ' + (o.verify_result === "消除" ? "badge-normal" : "badge-alarm") + '">' + esc(o.verify_result) + "</span>" : '<span class="muted">待复核</span>';

    APP.drawer({
      title: esc(o.wo_id) + " · " + esc(o.title),
      icon: "wrench",
      body:
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:10px">' + levelBadge(o.level) +
        '<span class="badge badge-neutral">' + esc(o.status) + "</span>" + (o.upgrade_count > 0 ? '<span class="badge badge-alarm">升级 ' + o.upgrade_count + " 次</span>" : "") + "</div>" +
        '<dl class="kv-list">' +
        "<dt>责任层级</dt><dd>" + esc(o.responsibility) + "</dd>" +
        "<dt>处置人</dt><dd>" + esc(o.assignee) + "</dd>" +
        "<dt>处置时限</dt><dd>SLA " + o.sla_hours + " 小时</dd>" +
        "<dt>关联异常</dt><dd class='mono'>" + esc(o.event_id) + " · " + esc(a.content || "") + "</dd>" +
        "</dl>" +
        '<div class="section-head" style="padding:12px 0 6px;border:none"><h3 style="font-size:13px">' + icon("stethoscope", 13) + "诊断摘要</h3></div>" +
        '<div style="font-size:12.5px">成因 <strong>' + esc(d.cause_type || "—") + "</strong> · 置信度 <span class=\"mono\">" + (d.confidence || 0) + "%</span>" + (d.is_metric_link ? ' · <span class="badge badge-alarm">计量链路异常</span>' : "") + "</div>" +
        '<div class="section-head" style="padding:12px 0 6px;border:none"><h3 style="font-size:13px">' + icon("file-text", 13) + "处置记录</h3></div>" +
        '<div style="font-size:12.5px;color:' + (o.disposal_note ? "#334155" : "#94A3B8") + '">' + esc(o.disposal_note || "暂无处置记录") + "</div>" +
        '<div class="section-head" style="padding:12px 0 6px;border:none"><h3 style="font-size:13px">' + icon("badge-check", 13) + "效果复核</h3></div>" +
        '<div style="font-size:12.5px">复核结论：' + verifyHtml + "</div>" +
        '<div class="section-head" style="padding:12px 0 6px;border:none"><h3 style="font-size:13px">' + icon("history", 13) + "处置时间线</h3></div>" +
        timelineHtml(o),
      actions: actions,
      onReady: function (api) {
        bindDrawer(api, o);
      },
    });
  }

  function bindDrawer(api, o) {
    function on(act, fn) { var b = api.el.querySelector('[data-act="' + act + '"]'); if (b) b.addEventListener("click", fn); }
    on("close", function () { api.close(); });
    on("dispatch", function () { transition(o.wo_id, "dispatch"); api.close(); });
    on("dispose", function () { transition(o.wo_id, "dispose"); api.close(); });
    on("verify-ok", function () { transition(o.wo_id, "verify-ok"); api.close(); });
    on("escalate", function () { transition(o.wo_id, "escalate"); api.close(); });
    on("redispatch", function () { transition(o.wo_id, "redispatch"); api.close(); });
    on("archive", function () { APP.toast("已归档至知识库（演示）", "success"); });
  }

  function transition(id, action) {
    var o = orders.filter(function (x) { return x.wo_id === id; })[0];
    if (!o) return;
    var now = "2026-11-27T14:00";
    var label = "";
    if (action === "dispatch") { o.status = "处置中"; o.assignee = o.responsibility + "专业·处置组"; o.timeline.push({ t: "14:00", label: "派单：" + o.responsibility, state: "done" }); label = "已派单至 " + o.responsibility + " 层级"; }
    else if (action === "dispose") { o.status = "待复核"; o.disposed_at = now; o.disposal_note = o.disposal_note || "现场处置完成，提交复核"; o.timeline.push({ t: "14:00", label: "提交处置，待复核", state: "active" }); label = "已提交处置，进入复核"; }
    else if (action === "verify-ok") { o.status = "已闭环"; o.verify_result = "消除"; o.timeline.push({ t: "14:00", label: "复核消除，闭环", state: "done" }); label = "复核消除，工单闭环"; }
    else if (action === "escalate") { o.status = "已升级"; o.verify_result = "未消除"; o.upgrade_count = (o.upgrade_count || 0) + 1; o.timeline.push({ t: "14:00", label: "复核未消除，升级", state: "alarm" }); label = "异常未消除，已升级提示"; }
    else if (action === "redispatch") { o.status = "处置中"; o.timeline.push({ t: "14:00", label: "升级后再派单", state: "active" }); label = "已重新派单"; }
    APP.toast(label, action === "escalate" ? "warn" : "success");
    render();
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "fault-closure", title: "故障处置闭环" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();