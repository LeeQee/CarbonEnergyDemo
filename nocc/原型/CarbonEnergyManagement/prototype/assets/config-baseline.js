/* 页面：配置管理 · 基准模型条件适配（config-baseline.html）依据 pages/config-management.md §4 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var bases = JSON.parse(JSON.stringify(M.baselineVersions));
  var audit = JSON.parse(JSON.stringify(M.configAudit));

  function statusBadge(st) {
    var cls = st === "现行" ? "badge-normal" : st === "待生效" ? "badge-warning" : "badge-neutral";
    var ic = st === "现行" ? "check-circle" : st === "待生效" ? "clock" : "history";
    return '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(st) + "</span>";
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var cur = bases.filter(function (b) { return b.status === "现行"; })[0];
    var pending = bases.filter(function (b) { return b.status === "待生效"; });

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("target", "现行基准", cur ? cur.version : "—", "", cur ? cur.note : "", "") +
      kpiCard("layers", "基准版本数", bases.length + '<small>个</small>', "", "历史保留可回溯", "") +
      kpiCard("clock", "待生效", pending.length + '<small>个</small>', "", "运行条件变更重算", "") +
      kpiCard("building-2", "适用范围", "", "", "全线路 / 车站 / 系统", E.tip("基准维度", "车站类型/埋深/规模/屏蔽门/客流强度/站间距坡道/车辆段配置", "基准模型按维度适配运行条件")) +
      "</div>";

    var trs = bases.map(function (b) {
      var op = b.status === "现行" ? '<span class="muted">当前生效</span>'
        : b.status === "待生效" ? '<button class="btn btn-primary btn-sm" data-act="apply" data-v="' + esc(b.version) + '">' + icon("check-circle", 12) + "确认生效</button>"
        : '<button class="btn btn-ghost btn-sm" data-act="restore" data-v="' + esc(b.version) + '">' + icon("undo-2", 12) + "恢复</button>";
      return '<tr><td class="mono">' + esc(b.version) + "</td><td>" + esc(b.scope) + "</td><td>" + esc(b.conditions) + "</td><td class=\"mono\">" + esc(b.effective_from) + "</td><td>" + statusBadge(b.status) + '</td><td class="muted">' + esc(b.note) + "</td><td>" + op + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">基准模型条件适配</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 运行条件变更重算并保留历史</span>" +
      '<div class="actions"><button class="btn btn-primary" id="btn-recalc">' + icon("refresh-cw", 14) + "重新计算基准</button></div></div>" +
      kpi +
      '<div class="notice-bar" style="margin-bottom:0">' + icon("alert-triangle", 14) +
      '<span><strong>运行条件变更检测：</strong>1号线 行车密度 +8%、老街站 屏蔽门改造 → 原基准不再适用，已重算生成待生效版本 BV-3（历史版本 BV-1/BV-2 保留）。</span></div>' +
      '<div class="panel"><div class="panel-head"><h3>' + icon("target", 14) + "基准模型版本</h3><span class=\"meta\">现行 / 历史 / 待生效</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>版本</th><th>适用范围</th><th>运行条件</th><th>生效时间</th><th>状态</th><th>备注</th><th>操作</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>";

    $("#btn-recalc").addEventListener("click", function () {
      APP.toast("基准重算已提交：运行条件变更 → 生成待生效版本 BV-3，保留历史版本", "success");
    });
    content.querySelectorAll('[data-act="apply"]').forEach(function (b) {
      b.addEventListener("click", function () { confirmSwap(b.dataset.v, "apply"); });
    });
    content.querySelectorAll('[data-act="restore"]').forEach(function (b) {
      b.addEventListener("click", function () { confirmSwap(b.dataset.v, "restore"); });
    });
  }

  function confirmSwap(ver, kind) {
    var b = bases.filter(function (x) { return x.version === ver; })[0];
    if (!b) return;
    APP.confirmBox({
      title: kind === "apply" ? "确认基准生效" : "恢复历史基准",
      icon: kind === "apply" ? "check-circle" : "undo-2",
      body: '<p>即将把 <strong class="mono">' + esc(ver) + "</strong>（" + esc(b.conditions) + "）设为现行基准，原现行版本转为历史，历史版本保留。</p>",
      okText: kind === "apply" ? "确认生效" : "恢复为现行",
      onOk: function () {
        bases.forEach(function (x) { if (x.status === "现行") x.status = "历史"; });
        b.status = "现行";
        audit.unshift({ time: "2026-11-27 15:20", operator: "王工", target: "基准模型 " + ver, action: kind === "apply" ? "确认生效" : "恢复", before: "—", after: ver });
        APP.toast("基准已切换为 " + ver + "（历史保留）", "success");
        render();
      },
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "config-baseline", title: "基准模型条件适配" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else render();
  });
})();