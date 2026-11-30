/* 页面：配置管理 · 智能运维配置（config-ops.html）依据 pages/config-management.md §1 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var CATS = ["终端", "通信", "采集", "计算", "告警", "权限"];
  var ops = JSON.parse(JSON.stringify(M.opsConfig));
  var audit = JSON.parse(JSON.stringify(M.configAudit));

  function statusBadge(st) {
    var cls = st === "生效" ? "badge-normal" : st === "待审" ? "badge-warning" : "badge-neutral";
    var ic = st === "生效" ? "check-circle" : st === "待审" ? "alert-triangle" : "pencil";
    return '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(st) + "</span>";
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var effective = ops.filter(function (o) { return o.status === "生效"; }).length;
    var pending = ops.filter(function (o) { return o.status === "待审" || o.status === "草稿"; }).length;

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("settings", "配置项总数", ops.length + '<small>项</small>', "", "6 类运维配置", "") +
      kpiCard("check-circle", "已生效", effective + '<small>项</small>', "", "当前运行配置", "") +
      kpiCard("pencil", "待审 / 草稿", pending + '<small>项</small>', "", "待发布配置", "") +
      kpiCard("history", "近期变更", audit.length + '<small>条</small>', "", "可追溯 / 可恢复", E.tip("变更可追溯", "每次改动记录 时间/操作人/对象/动作/前→后值", "审计保留 ≥180 天")) +
      "</div>";

    var anchor = '<div class="form-anchor">' + CATS.map(function (c) {
      return '<a href="javascript:void(0)" data-cat="' + c + '">' + icon("settings", 13) + esc(c) + "</a>";
    }).join("") + "</div>";

    var sections = CATS.map(function (c) {
      var rows = ops.filter(function (o) { return o.category === c; });
      var trs = rows.map(function (o) {
        return '<tr><td class="ellipsis" title="' + esc(o.name) + '">' + esc(o.name) + '</td><td class="mono">' + esc(o.value) + (o.unit ? " " + esc(o.unit) : "") + "</td><td>" + statusBadge(o.status) + '</td><td class="mono">' + esc(o.effective_at || "—") + '</td><td><button class="btn btn-ghost btn-sm" data-edit="' + esc(o.id) + '">' + icon("pencil", 12) + "编辑</button></td></tr>";
      }).join("");
      return '<div class="panel" id="sec-' + c + '" style="scroll-margin-top:72px"><div class="panel-head"><h3>' + icon("settings", 14) + esc(c) + "配置</h3><span class=\"meta\">" + rows.length + " 项</span></div>" +
        '<div class="table-wrap"><table class="table"><thead><tr><th>配置项</th><th>当前值</th><th>状态</th><th>生效时间</th><th>操作</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">智能运维配置</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 变更可控可追溯可恢复</span>" +
      '<div class="actions"><button class="btn btn-secondary" id="btn-audit">' + icon("history", 14) + "变更记录</button></div></div>" +
      kpi +
      '<div class="grid"><div class="col-3">' + anchor + '</div><div class="col-9" style="display:flex;flex-direction:column;gap:12px">' + sections + "</div></div>";

    content.querySelectorAll(".form-anchor a[data-cat]").forEach(function (a) {
      a.addEventListener("click", function () {
        content.querySelectorAll(".form-anchor a").forEach(function (x) { x.classList.remove("active"); });
        a.classList.add("active");
        var sec = $("#sec-" + a.dataset.cat);
        if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
    content.querySelectorAll("[data-edit]").forEach(function (b) {
      b.addEventListener("click", function () { editModal(b.dataset.edit); });
    });
    $("#btn-audit").addEventListener("click", auditDrawer);
  }

  function editModal(id) {
    var item = ops.filter(function (o) { return o.id === id; })[0];
    if (!item) return;
    APP.modal({
      title: "编辑配置项", icon: "settings", iconKind: "lock",
      body:
        '<dl class="kv-list"><dt>配置项</dt><dd>' + esc(item.name) + "</dd><dt>分类</dt><dd>" + esc(item.category) + "</dd></dl>" +
        '<div class="form-row" style="margin-top:10px"><label class="f-label">新值</label><input class="input" id="cfg-val" value="' + esc(item.value) + '" style="width:100%"></div>' +
        '<div class="form-row"><label class="f-label">变更说明</label><input class="input" id="cfg-note" placeholder="变更说明（可选）" style="width:100%"></div>',
      actions: '<button class="btn btn-ghost" data-act="cancel">取消</button><button class="btn btn-primary" data-act="save">保存</button>',
      onReady: function (api) {
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="save"]').addEventListener("click", function () {
          var nv = api.el.querySelector("#cfg-val").value.trim();
          var note = api.el.querySelector("#cfg-note").value.trim();
          if (!nv) { APP.toast("新值不能为空", "warn"); return; }
          var old = item.value;
          item.value = nv; item.status = "生效"; item.effective_at = "2026-11-27"; item.operator = "王工";
          audit.unshift({ time: "2026-11-27 15:00", operator: "王工", target: item.name, action: "修改", before: old, after: nv + (note ? "（" + note + "）" : "") });
          api.close(); APP.toast("配置已保存并记录变更", "success"); render();
        });
      },
    });
  }

  function auditDrawer() {
    var rows = audit.map(function (a) {
      return '<tr><td class="mono" style="font-size:12px">' + esc(a.time) + "</td><td>" + esc(a.operator) + "</td><td>" + esc(a.target) + "</td><td>" + esc(a.action) + '</td><td class="muted">' + esc(a.before) + " → " + esc(a.after) + "</td></tr>";
    }).join("");
    APP.drawer({
      title: "变更记录（可追溯 / 可恢复）", icon: "history",
      body: '<div class="table-wrap"><table class="table"><thead><tr><th>时间</th><th>操作人</th><th>对象</th><th>动作</th><th>前 → 后</th></tr></thead><tbody>' + rows + "</tbody></table></div>",
      actions: '<button class="btn btn-ghost" data-act="close">关闭</button>',
      onReady: function (api) { api.el.querySelector('[data-act="close"]').addEventListener("click", api.close); },
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "config-ops", title: "智能运维配置" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else render();
  });
})();