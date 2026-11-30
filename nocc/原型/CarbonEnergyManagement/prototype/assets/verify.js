/* 页面：表计管理 · 检定与轮换管理（meter-verify.html）
   依据 pages/meter-management.md 页面 7 规格 */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var mp = APP.maps();
  var LINE = mp.LINE, LOC = mp.LOC;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var TODAY = new Date("2026-11-27T00:00:00+08:00");
  var state = { dueChip: "90", tab: "history", hLine: "", hResult: "" };

  function scopeMeters() {
    var list = M.meters.slice();
    if (APP.state.level === "line") list = list.filter(function (m) { return m.line_id === APP.state.line; });
    return list;
  }
  function meterById(id) {
    for (var i = 0; i < M.meters.length; i++) if (M.meters[i].meter_id === id) return M.meters[i];
    return null;
  }
  function daysUntil(m) {
    if (!m.next_verify_date) return null;
    return Math.round((new Date(m.next_verify_date) - TODAY) / 86400000);
  }
  function dueInfo(m) {
    var d = daysUntil(m);
    if (d == null) return { cls: "badge-neutral", text: "未登记", icon: "clock" };
    if (d < 0) return { cls: "badge-alarm", text: "已超期 " + (-d) + " 天", icon: "octagon-alert" };
    if (d <= 30) return { cls: "badge-alarm", text: "剩余 " + d + " 天", icon: "clock" };
    if (d <= 60) return { cls: "badge-warning", text: "剩余 " + d + " 天", icon: "clock" };
    if (d <= 90) return { cls: "badge-neutral", text: "剩余 " + d + " 天", icon: "clock" };
    return { cls: "badge-normal", text: "有效", icon: "check-circle" };
  }

  /* ---------- 统计条 ---------- */
  function statsHtml() {
    var sc = scopeMeters();
    var valid = 0, due30 = 0, due60 = 0, overdue = 0;
    sc.forEach(function (m) {
      var d = daysUntil(m);
      if (d == null) return;
      if (d < 0) overdue++;
      else if (d <= 30) due30++;
      else if (d <= 60) due60++;
      else valid++;
    });
    var lv = APP.state.level;
    var lineLabel = lv === "line" ? LINE[APP.state.line].line_name : "全线路";
    var cards = [
      { cls: "normal", label: "检定有效表计（" + lineLabel + "）", value: valid + "<small>块</small>", sub: "在检定周期内，证书有效", icon: "shield-check" },
      { cls: "warning", label: "30 天内到期", value: due30 + "<small>块</small>", sub: "需安排检定计划", icon: "clock" },
      { cls: "warning", label: "60 天内到期", value: (due30 + due60) + "<small>块</small>", sub: "含 30 天内，提前排期", icon: "calendar" },
      { cls: overdue > 0 ? "danger" : "normal", label: "已超期", value: overdue + "<small>块</small>", sub: overdue > 0 ? "立即停用并安排检定" : "无超期表计", icon: "octagon-alert" },
    ];
    return '<div class="kpi-grid k4">' + cards.map(function (c) {
      return (
        '<div class="kpi ' + c.cls + '"><div class="kpi-label">' + icon(c.icon, 14) + esc(c.label) + "</div>" +
        '<div class="kpi-body"><div class="kpi-value">' + c.value + '</div><div class="kpi-sub">' + c.sub + "</div></div></div>"
      );
    }).join("") + "</div>";
  }

  /* ---------- 到期预警表 ---------- */
  function dueTableHtml() {
    var chips = [
      { k: "30", label: "30 天" },
      { k: "60", label: "60 天" },
      { k: "90", label: "90 天" },
      { k: "all", label: "全部" },
    ];
    var rows = scopeMeters().map(function (m) { return { m: m, d: daysUntil(m) }; })
      .filter(function (r) { return r.d != null; })
      .filter(function (r) {
        if (state.dueChip === "all") return true;
        return r.d <= +state.dueChip;
      })
      .sort(function (a, b) { return a.d - b.d; });
    var body = rows.map(function (r) {
      var m = r.m;
      var info = dueInfo(m);
      var verify = M.verifications.filter(function (v) { return v.meter_id === m.meter_id; })
        .sort(function (a, b) { return new Date(b.verify_date) - new Date(a.verify_date); })[0];
      return (
        '<tr data-mid="' + esc(m.meter_id) + '">' +
        '<td><a class="meter-link" href="meter-detail.html?id=' + encodeURIComponent(m.meter_id) + '#verify">' + esc(m.meter_id) + "</a></td>" +
        '<td class="ellipsis" title="' + esc(m.meter_name) + '">' + esc(m.meter_name) + "</td>" +
        '<td class="mono">' + esc(m.last_verify_date || "—") + "</td>" +
        '<td>' + esc(m.verify_org || (verify && verify.org) || "—") + "</td>" +
        '<td><span class="badge ' + (m.verify_result === "合格" ? "badge-normal" : "badge-alarm") + '">' + esc(m.verify_result || "—") + "</span></td>" +
        '<td class="mono">' + esc(m.next_verify_date || "—") + "</td>" +
        '<td class="mono num">' + (r.d < 0 ? "已超期 " + (-r.d) + " 天" : r.d + " 天") + "</td>" +
        '<td><span class="badge ' + info.cls + '">' + icon(info.icon, 12) + esc(info.text) + "</span></td>" +
        '<td><div class="cell-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" data-act="register" data-mid="' + esc(m.meter_id) + '">' + icon("badge-check", 13) + "登记检定</button>" +
        '<a class="btn btn-ghost btn-sm" href="meter-detail.html?id=' + encodeURIComponent(m.meter_id) + '#archive">' + icon("file-text", 13) + "档案</a>" +
        "</div></td></tr>"
      );
    }).join("");
    return (
      '<div class="card"><div class="section-head"><h3>' + icon("shield-check", 15) + "检定到期预警</h3>" +
      '<span class="muted">' + rows.length + " 块 · 按剩余天数升序 · 点击行跳详情</span></div>" +
      '<div class="list-filter">' + chips.map(function (c) {
        return '<button type="button" class="chip-toggle' + (state.dueChip === c.k ? " on" : "") + '" data-due="' + c.k + '">' + esc(c.label) + "</button>";
      }).join("") + "</div>" +
      '<div class="table-wrap"><table class="table">' +
      "<thead><tr><th>表计编号</th><th>名称</th><th>上次检定</th><th>检定机构</th><th>结论</th><th>下次检定</th><th>剩余天数</th><th>状态</th><th>操作</th></tr></thead>" +
      "<tbody>" + (body || '<tr><td colspan="9" class="muted">所选范围内无到期表计</td></tr>') + "</tbody></table></div></div>"
    );
  }

  /* ---------- Tab：检定履历 / 轮换记录 ---------- */
  function tabHtml() {
    var replaced = {};
    M.replacements.forEach(function (r) { replaced[r.old_meter_id] = 1; });
    var list = M.verifications.slice();
    var ids = {};
    scopeMeters().forEach(function (m) { ids[m.meter_id] = 1; });
    list = list.filter(function (v) { return ids[v.meter_id]; });
    list.sort(function (a, b) { return new Date(b.verify_date) - new Date(a.verify_date); });
    if (state.hLine) list = list.filter(function (v) {
      var m = meterById(v.meter_id);
      return m && m.line_id === state.hLine;
    });
    if (state.hResult) list = list.filter(function (v) { return v.result === state.hResult; });

    var histRows = list.slice(0, 60).map(function (v) {
      var m = meterById(v.meter_id);
      var isRep = replaced[v.meter_id];
      return (
        '<tr data-mid="' + esc(v.meter_id) + '">' +
        '<td class="mono">' + esc(v.verify_date) + "</td>" +
        '<td><a class="meter-link" href="meter-detail.html?id=' + encodeURIComponent(v.meter_id) + '#verify">' + esc(v.meter_id) + "</a>" +
        (isRep ? ' <span class="badge badge-neutral">' + icon("arrow-left-right", 11) + "已轮换</span>" : "") +
        (m ? '<span class="sub-line">' + esc(m.meter_name) + "</span>" : "") + "</td>" +
        '<td class="ellipsis" title="' + esc(v.org) + '">' + esc(v.org) + "</td>" +
        '<td class="mono">' + esc(v.cert_no) + "</td>" +
        '<td><span class="badge ' + (v.result === "合格" ? "badge-normal" : "badge-alarm") + '">' + esc(v.result) + "</span></td>" +
        '<td class="mono">' + esc(v.valid_until) + "</td>" +
        '<td class="muted">' + (v.remark ? esc(v.remark) : "—") + "</td></tr>"
      );
    }).join("");

    var repCards = M.replacements.map(function (r) {
      return (
        '<div class="replace-card">' +
        '<div class="old-box"><div class="box-title">' + icon("arrow-left-right", 12) + "旧表计（已下线）</div>" +
        '<strong class="mono">' + esc(r.old_meter_id) + "</strong> · " + esc(r.old_brand) + " " + esc(r.old_model) +
        '<div class="replace-meta" style="border:none;padding:0;margin-top:4px">安装 ' + esc(r.old_install_date) + "</div></div>" +
        '<div class="arrow-big">' + icon("arrow-right", 20) + "</div>" +
        '<div class="new-box"><div class="box-title">新表计（在运）</div>' +
        '<strong class="mono">' + esc(r.new_meter_id) + "</strong> · " + esc(r.new_brand) + " " + esc(r.new_model) +
        '<div class="replace-meta" style="border:none;padding:0;margin-top:4px">投运 ' + esc(r.replace_date) + "</div></div>" +
        '<div class="replace-meta">' +
        '<span class="badge ' + (r.reason === "故障更换" ? "badge-alarm" : "badge-warning") + '">' + icon(r.reason === "故障更换" ? "wrench" : "refresh-cw", 12) + esc(r.reason) + "</span>" +
        " · 操作人 " + esc(r.operator) + " · " + esc(r.replace_date) + " · " + esc(r.remark || "无备注") + "</div></div>"
      );
    }).join("");

    return (
      '<div class="card"><div class="section-head">' +
      '<div class="tabs" style="border:none;padding:0;margin:0">' +
      '<button type="button" class="tab-btn' + (state.tab === "history" ? " on" : "") + '" data-tab="history">' + icon("history", 14) + "检定履历</button>" +
      '<button type="button" class="tab-btn' + (state.tab === "replace" ? " on" : "") + '" data-tab="replace">' + icon("arrow-left-right", 14) + "轮换记录<span class=\"tab-count\">" + M.replacements.length + "</span></button>" +
      "</div>" +
      '<span class="muted" style="margin-left:auto">' + (state.tab === "history" ? "全量倒序 · 含已轮换表计履历" : "旧表 → 新表对照 · 标书「自动更换表计记录」") + "</span></div>" +
      (state.tab === "history"
        ? '<div class="list-filter">' +
          '<select class="select" id="h-line"><option value="">全部线路</option>' +
          M.lines.map(function (l) { return '<option value="' + l.line_id + '"' + (state.hLine === l.line_id ? " selected" : "") + ">" + esc(l.line_name) + "</option>"; }).join("") + "</select>" +
          '<select class="select" id="h-result"><option value="">全部结论</option>' +
          ["合格", "不合格"].map(function (r) { return '<option value="' + r + '"' + (state.hResult === r ? " selected" : "") + ">" + r + "</option>"; }).join("") + "</select>" +
          '<span class="muted">共 ' + M.verifications.filter(function (v) { return ids[v.meter_id]; }).length + " 条记录，展示最近 " + Math.min(60, list.length) + " 条</span></div>" +
          '<div class="table-wrap"><table class="table"><thead><tr><th>检定日期</th><th>表计</th><th>检定机构</th><th>证书编号</th><th>结论</th><th>有效期至</th><th>备注</th></tr></thead>' +
          "<tbody>" + (histRows || '<tr><td colspan="7" class="muted">无匹配记录</td></tr>') + "</tbody></table></div>"
        : '<div class="replace-grid" style="padding:12px 14px">' + (repCards || '<p class="muted">暂无轮换记录</p>') + "</div>") +
      "</div>"
    );
  }

  /* ---------- 登记检定弹窗 ---------- */
  function registerModal(m) {
    var f = function (id, label, val, type, ph) {
      return '<div class="form-row"><label class="f-label req" for="' + id + '">' + esc(label) + "</label>" +
        '<input class="input" id="' + id + '" type="' + (type || "text") + '" value="' + esc(val) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + ' style="width:100%"></div>';
    };
    var next = new Date(TODAY.getTime() + (m.verify_cycle || 6) * 365 * 86400000);
    var iso = next.toISOString().slice(0, 10);
    APP.modal({
      title: "登记检定 · " + m.meter_id,
      icon: "badge-check",
      iconKind: "ok",
      body:
        '<div class="kv-grid" style="margin-bottom:10px">' +
        '<div class="kv-item"><span class="kv-k">表计</span><span class="kv-v">' + esc(m.meter_id) + " " + esc(m.meter_name) + "</span></div>" +
        '<div class="kv-item"><span class="kv-k">检定周期</span><span class="kv-v mono">' + esc(m.verify_cycle || "6") + " 年</span></div>" +
        '<div class="kv-item"><span class="kv-k">上次检定</span><span class="kv-v mono">' + esc(m.last_verify_date || "—") + "</span></div></div>" +
        f("rg-date", "检定日期", "2026-11-27", "date") +
        f("rg-org", "检定机构", m.verify_org || "深圳市计量质量检测研究院") +
        f("rg-cert", "证书编号", "", "", "如 JJ2026-xxxxx") +
        '<div class="form-row"><label class="f-label req" for="rg-result">检定结论</label>' +
        '<select class="select" id="rg-result" style="width:100%"><option>合格</option><option>不合格</option></select></div>' +
        f("rg-next", "下次检定日期", iso, "date") +
        '<div class="form-row"><label class="f-label" for="rg-remark">备注</label>' +
        '<input class="input" id="rg-remark" placeholder="选填" style="width:100%"></div>' +
        '<p class="help">保存后将更新表计下次检定日期，电子档案自动新增检定证书条目。</p>',
      actions:
        '<button class="btn btn-ghost" data-act="cancel">取消</button>' +
        '<button class="btn btn-primary" data-act="ok">' + icon("save", 14) + "保存检定记录</button>",
      onReady: function (api) {
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="ok"]').addEventListener("click", function () {
          var cert = api.el.querySelector("#rg-cert").value.trim();
          if (!cert) { APP.toast("请填写证书编号", "warn"); return; }
          var v = {
            verify_id: "V-" + String(M.verifications.length + 1).padStart(5, "0"),
            meter_id: m.meter_id,
            verify_date: api.el.querySelector("#rg-date").value,
            org: api.el.querySelector("#rg-org").value.trim(),
            cert_no: cert,
            result: api.el.querySelector("#rg-result").value,
            valid_until: api.el.querySelector("#rg-next").value,
            remark: api.el.querySelector("#rg-remark").value.trim(),
          };
          M.verifications.push(v);
          m.last_verify_date = v.verify_date;
          m.verify_org = v.org;
          m.cert_no = v.cert_no;
          m.verify_result = v.result;
          m.next_verify_date = v.valid_until;
          api.close();
          APP.toast("检定记录已保存：" + m.meter_id + " · 电子档案已新增证书条目", "success");
          render();
        });
      },
    });
  }

  function fmtDT(iso) {
    var d = new Date(iso);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  /* ---------- 渲染 ---------- */
  function render() {
    var content = $("#page-content");
    var lv = APP.state.level;
    var lineLabel = lv === "line" ? LINE[APP.state.line].line_name : "线网";
    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">检定与轮换管理</h1>' +
      '<span class="level-badge ' + (lv === "network" ? "network" : "line") + '">' + icon("shield-check", 13) + "周期检定 · " + esc(lineLabel) + "</span></div>" +
      statsHtml() + dueTableHtml() + tabHtml();
    bind();
  }

  function bind() {
    $$('[data-due]').forEach(function (b) {
      b.addEventListener("click", function () {
        state.dueChip = b.dataset.due;
        render();
      });
    });
    $$('[data-tab]').forEach(function (b) {
      b.addEventListener("click", function () {
        state.tab = b.dataset.tab;
        render();
      });
    });
    var hLine = $("#h-line"), hResult = $("#h-result");
    if (hLine) hLine.addEventListener("change", function () { state.hLine = this.value; render(); });
    if (hResult) hResult.addEventListener("change", function () { state.hResult = this.value; render(); });
    $$('[data-act="register"]').forEach(function (b) {
      b.addEventListener("click", function () {
        var m = meterById(b.dataset.mid);
        if (m) registerModal(m);
      });
    });
    $$("#page-content tr[data-mid]").forEach(function (tr) {
      tr.addEventListener("click", function (e) {
        if (e.target.closest("a, button")) return;
        location.href = "meter-detail.html?id=" + encodeURIComponent(tr.dataset.mid) + "#verify";
      });
    });
  }

  /* ---------- 启动 ---------- */
  APP.renderShell({ active: "verify", title: "检定与轮换管理" });
  render();
  document.addEventListener("app:levelchange", render);
})();
