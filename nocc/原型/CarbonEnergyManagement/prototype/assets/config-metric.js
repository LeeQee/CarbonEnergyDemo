/* 页面：配置管理 · 指标与参数版本化（config-metric.html）依据 pages/config-management.md §2 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var rows = M.metricVersions;
  var audit = M.configAudit;

  function versionBadge(st) {
    var cls = st === "现行" ? "badge-normal" : "badge-neutral";
    var ic = st === "现行" ? "check-circle" : "history";
    return '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(st) + "</span>";
  }

  function groups() {
    var map = {};
    rows.forEach(function (r) { (map[r.metric_name] || (map[r.metric_name] = [])).push(r); });
    return map;
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var g = groups();
    var names = Object.keys(g);
    var cur = rows.filter(function (r) { return r.status === "现行"; }).length;
    var his = rows.filter(function (r) { return r.status === "历史"; }).length;
    var metricAudit = audit.filter(function (a) { return /口径|版本|评估|能耗|强度|损耗|COP/i.test(a.target); });

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("calculator", "指标数", names.length + '<small>个</small>', "", "统一下发 · 版本化", "") +
      kpiCard("check-circle", "现行版本", cur + '<small>个</small>', "", "当前生效口径", "") +
      kpiCard("history", "历史版本", his + '<small>个</small>', "", "保留可回溯", "") +
      kpiCard("file-text", "近期变更", metricAudit.length + '<small>条</small>', "", "可追溯", E.tip("指标版本化", "口径/参数变更留版本记录，可按变更前后口径分别出报表", "线网统一下发，线路不得自行修改")) +
      "</div>";

    var trs = rows.map(function (r) {
      var grp = g[r.metric_name];
      var multi = grp.length > 1;
      var op = multi ? '<button class="btn btn-ghost btn-sm" data-report="' + esc(r.metric_name) + '">' + icon("file-text", 12) + "按版本出报表</button>" : '<span class="muted">单版本</span>';
      return '<tr><td>' + esc(r.metric_name) + '<span class="sub-line mono">' + esc(r.metric_code) + '</span></td><td class="mono">' + esc(r.version) + "</td><td>" + esc(r.formula) + "</td><td class=\"mono\">" + esc(r.effective_from) + "</td><td>" + versionBadge(r.status) + "</td><td>" + op + "</td></tr>";
    }).join("");

    var auditRows = metricAudit.map(function (a) {
      return '<tr><td class="mono" style="font-size:12px">' + esc(a.time) + "</td><td>" + esc(a.operator) + "</td><td>" + esc(a.target) + "</td><td>" + esc(a.action) + '</td><td class="muted">' + esc(a.before) + " → " + esc(a.after) + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">指标与参数版本化</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 口径统一版本化</span></div>" +
      kpi +
      '<div class="panel"><div class="panel-head"><h3>' + icon("calculator", 14) + "指标版本</h3><span class=\"meta\">现行 / 历史并存，可按版本分别出报表</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>指标</th><th>版本</th><th>计算公式</th><th>生效时间</th><th>状态</th><th>操作</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>" +
      '<div class="panel"><div class="panel-head"><h3>' + icon("history", 14) + "变更记录</h3><span class=\"meta\">可追溯</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>时间</th><th>操作人</th><th>对象</th><th>动作</th><th>前 → 后</th></tr></thead><tbody>' + auditRows + "</tbody></table></div></div>";

    content.querySelectorAll("[data-report]").forEach(function (b) {
      b.addEventListener("click", function () { reportModal(b.dataset.report, g); });
    });
  }

  function reportModal(name, g) {
    var grp = g[name] || [];
    var vrows = grp.map(function (r) {
      return '<tr><td class="mono">' + esc(r.version) + "</td><td>" + esc(r.formula) + "</td><td>" + versionBadge(r.status) + "</td></tr>";
    }).join("");
    APP.modal({
      title: "按版本出报表 · " + name, icon: "file-text", iconKind: "lock",
      body:
        '<p class="help" style="margin-bottom:8px">同一数据按变更前后口径分别出具报表，满足指标口径变更追溯要求。</p>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>版本</th><th>公式</th><th>状态</th></tr></thead><tbody>' + vrows + "</tbody></table></div>" +
        '<div class="notice-bar" style="margin-top:10px">' + icon("info", 14) + '<span>示例：现行版结果 <strong class="mono">4,928</strong>，历史版结果 <strong class="mono">5,210</strong>（差异 −5.4%，源于口径差异）。</span></div>',
      actions: '<button class="btn btn-ghost" data-act="close">关闭</button><button class="btn btn-primary" data-act="export">' + icon("download", 13) + "导出双口径报表</button>",
      onReady: function (api) {
        api.el.querySelector('[data-act="close"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="export"]').addEventListener("click", function () { api.close(); APP.toast("已导出双口径报表（演示）", "success"); });
      },
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "config-metric", title: "指标与参数版本化" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else render();
  });
})();