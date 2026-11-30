/* 页面：接口管理 · 主题库子域（theme-topics.html）依据 pages/interface-management.md §2 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var doms = JSON.parse(JSON.stringify(M.topicDomains));
  var state = { sel: doms[0].id };

  function statusBadge(st) {
    var cls = st === "已发布" ? "badge-normal" : st === "发布中" ? "badge-warning" : "badge-neutral";
    var ic = st === "已发布" ? "check-circle" : st === "发布中" ? "clock" : "circle-off";
    return '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(st) + "</span>";
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var topics = doms.reduce(function (s, d) { return s + d.topic_count; }, 0);
    var published = doms.filter(function (d) { return d.status === "已发布"; }).length;
    var subs = doms.reduce(function (s, d) { return s + d.subscribers; }, 0);

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("layers", "主题库子域", doms.length + '<small>个</small>', "", "标书 ≥5 子域", E.tip("主题库子域", "按业务子域组织主题，统一数据格式与发布规范", "供线路/线网/其他系统调用")) +
      kpiCard("database", "主题数合计", topics + '<small>个</small>', "", "各子域主题汇总", "") +
      kpiCard("check-circle", "已发布", published + '<small>个</small>', "", "已发布并下发", "") +
      kpiCard("users", "订阅方合计", subs + '<small>个</small>', "", "调用方合计", "") +
      "</div>";

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">主题库子域</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 统一格式与发布规范</span></div>" +
      kpi +
      '<div class="grid"><div class="col-5" id="dom-cards" style="display:flex;flex-direction:column;gap:10px"></div>' +
      '<div class="col-7" id="detail"></div></div>';

    renderCards();
    renderDetail();
  }

  function renderCards() {
    var box = $("#dom-cards");
    if (!box) return;
    box.innerHTML = doms.map(function (d) {
      var sel = d.id === state.sel ? ";box-shadow:inset 3px 0 0 #059669" : "";
      var act = d.status === "已发布"
        ? '<button class="btn btn-ghost btn-sm" data-act="offline" data-v="' + esc(d.id) + '">' + icon("circle-off", 12) + "下线</button>"
        : '<button class="btn btn-primary btn-sm" data-act="publish" data-v="' + esc(d.id) + '">' + icon("send", 12) + "发布</button>";
      return '<div class="panel" data-dom="' + esc(d.id) + '" style="cursor:pointer;padding:12px 14px' + sel + '">' +
        '<div style="display:flex;align-items:center;gap:8px"><strong style="font-size:14px">' + esc(d.name) + "</strong>" + statusBadge(d.status) + "</div>" +
        '<div class="muted" style="font-size:12px;margin-top:6px">主题 ' + d.topic_count + " 个 · 更新 " + esc(d.update_freq) + " · 订阅方 " + d.subscribers + " 个</div>" +
        '<div style="margin-top:8px;display:flex;justify-content:flex-end">' + act + "</div></div>";
    }).join("");
    box.querySelectorAll("[data-dom]").forEach(function (el) {
      el.addEventListener("click", function () { state.sel = el.dataset.dom; renderCards(); renderDetail(); });
    });
    box.querySelectorAll("[data-act]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        var d = doms.filter(function (x) { return x.id === b.dataset.v; })[0];
        if (!d) return;
        if (b.dataset.act === "publish") { d.status = "已发布"; APP.toast("子域「" + d.name + "」已发布（演示）", "success"); }
        else { d.status = "未发布"; APP.toast("子域「" + d.name + "」已下线（演示）", "warn"); }
        EUI.disposeAll(); render();
      });
    });
  }

  function renderDetail() {
    var box = $("#detail");
    if (!box) return;
    var d = doms.filter(function (x) { return x.id === state.sel; })[0] || doms[0];
    var fieldRows = d.fields.map(function (f, i) {
      return '<tr><td class="mono">F' + (i + 1) + "</td><td>" + esc(f) + "</td><td>必填</td><td>JSON / Schema 校验</td></tr>";
    }).join("");

    box.innerHTML =
      '<div class="panel"><div class="panel-head"><h3>' + icon("layers", 14) + esc(d.name) + "</h3>" + statusBadge(d.status) + '<span class="meta" style="margin-left:auto">更新 ' + esc(d.update_freq) + "</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>字段</th><th>含义</th><th>约束</th><th>校验</th></tr></thead><tbody>' + fieldRows + "</tbody></table></div></div>" +
      '<div class="panel" style="margin-top:12px"><div class="panel-head"><h3>' + icon("file-text", 14) + "统一数据格式与发布规范</h3></div>" +
      '<ul style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.9;color:#334155">' +
      "<li><strong>数据格式：</strong>JSON + Schema 校验；字段命名 snake_case；时间 ISO 8601；单位 SI。</li>" +
      "<li><strong>必填校验：</strong>主键、时间戳、单位、质量标识为必填字段。</li>" +
      "<li><strong>发布规范：</strong>线网统一下发、版本化；订阅方鉴权；禁止绕过 NOCC 大数据湖直连。</li>" +
      "<li><strong>质量标识：</strong>随主题携带数据质量码（正常/可疑/缺失）。</li>" +
      "</ul></div>";
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "theme-topics", title: "主题库子域" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else render();
  });
})();