/* 页面：能源报告 · 报告中心（report-center.html）依据 pages/energy-report.md §1 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var reports = JSON.parse(JSON.stringify(M.reports));
  var templates = M.reportTemplates;
  var state = { filters: { category: "", period: "", level: "", status: "" } };

  var STATUS_BADGE = { "草稿": "badge-neutral", "校验中": "badge-warning", "已审核": "badge-normal", "已确认": "badge-normal", "已归档": "badge-offline" };

  function stBadge(s) {
    return '<span class="badge ' + (STATUS_BADGE[s] || "badge-neutral") + '">' + esc(s) + "</span>";
  }

  function filtered() {
    var f = state.filters;
    return reports.filter(function (r) {
      if (f.category && r.category !== f.category) return false;
      if (f.period && r.period !== f.period) return false;
      if (f.level && r.level !== f.level) return false;
      if (f.status && r.status !== f.status) return false;
      return true;
    });
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var pending = reports.filter(function (r) { return r.status === "校验中"; }).length;
    var thisMonth = reports.filter(function (r) { return r.period_label === "2026-11"; }).length;
    var archived = reports.filter(function (r) { return r.status === "已归档"; }).length;

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("file-text", "报告总数", reports.length + '<small>份</small>', "", "分层分专业", "") +
      kpiCard("alert-triangle", "待审核", pending + '<small>份</small>', "", "校验中", "") +
      kpiCard("calendar", "本月生成", thisMonth + '<small>份</small>', "", "自动生成", "") +
      kpiCard("archive", "已归档", archived + '<small>份</small>', "", "PDF 存档", "") +
      "</div>";

    var f = state.filters;
    function sel(id, label, opts) {
      return '<select class="select" id="' + id + '"><option value="">' + label + '</option>' + opts.map(function (o) { return '<option value="' + o + '"' + (f[id.replace("f-", "")] === o ? " selected" : "") + ">" + o + "</option>"; }).join("") + "</select>";
    }
    var filterBar =
      '<div class="card"><div class="filter-bar" style="gap:10px">' +
      sel("f-category", "全部分类", ["线网用能评估", "线路用能评估", "车站异常分析", "专项能效评估", "碳排放", "节能验证"]) +
      sel("f-period", "全部周期", ["月", "季", "年", "周", "天"]) +
      sel("f-level", "全部层级", ["线网", "线路", "车站", "专项"]) +
      sel("f-status", "全部状态", ["草稿", "校验中", "已审核", "已确认", "已归档"]) +
      '<button class="btn btn-primary btn-sm" id="btn-gen">' + icon("plus", 13) + "生成报告</button>" +
      "</div></div>";

    var rows = filtered().map(function (r) {
      var act = r.status === "草稿" ? '<button class="btn btn-ghost btn-sm" data-act="to-check" data-id="' + esc(r.report_id) + '">送校验</button>'
        : r.status === "校验中" ? '<button class="btn btn-ghost btn-sm" data-act="to-audit" data-id="' + esc(r.report_id) + '">审核</button>'
        : r.status === "已审核" ? '<button class="btn btn-primary btn-sm" data-act="to-confirm" data-id="' + esc(r.report_id) + '">确认</button>'
        : r.status === "已确认" ? '<button class="btn btn-secondary btn-sm" data-act="pdf" data-id="' + esc(r.report_id) + '">' + icon("download", 12) + "导出 PDF</button>"
        : '<span class="muted">已归档</span>';
      return '<tr><td>' + esc(r.title) + '<span class="sub-line mono">' + esc(r.report_id) + '</span></td>' +
        "<td>" + esc(r.category) + "</td><td>" + esc(r.period) + " · " + esc(r.level) + " · " + esc(r.period_label) + "</td>" +
        "<td>" + stBadge(r.status) + '</td><td class="mono" style="font-size:12px">' + esc(r.generated_at) + "</td>" +
        "<td>" + esc(r.generator) + "</td><td>" + act + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">报告中心</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 分层分专业报告</span></div>" +
      kpi + filterBar +
      '<div class="panel"><div class="panel-head"><h3>' + icon("file-text", 14) + "报告清单</h3><span class='meta'>生成 → 校验 → 审核 → 确认 → 归档</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>报告</th><th>分类</th><th>周期·层级·期次</th><th>状态</th><th>生成时间</th><th>方式</th><th>操作</th></tr></thead><tbody>' + rows + "</tbody></table></div></div>" +
      '<div class="grid"><div class="col-6 panel"><div class="panel-head"><h3>' + icon("layers", 14) + "报告模板</h3><span class='meta'>格式统一 · 术语标准</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>模板</th><th>字段</th><th>依据规范</th></tr></thead><tbody>' +
      templates.map(function (t) { return '<tr><td>' + esc(t.name) + '</td><td class="muted">' + esc(t.fields.join(" / ")) + '</td><td class="mono" style="font-size:11.5px">' + esc(t.standard) + "</td></tr>"; }).join("") +
      "</tbody></table></div></div>" +
      '<div class="col-6 panel"><div class="panel-head"><h3>' + icon("badge-check", 14) + "报告规范性</h3></div>" +
      '<ul style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.9;color:#334155">' +
      "<li><strong>权威性</strong>：自动采集为主、人工录入为辅。</li>" +
      "<li><strong>准确性</strong>：校验/审核/确认流程，关键数据可追溯。</li>" +
      "<li><strong>及时性</strong>：定期自动生成推送，专项按需即时编制。</li>" +
      "<li><strong>规范性</strong>：格式统一、术语标准，符合国家统计/能源/碳排放规范。</li>" +
      "<li><strong>报送周期</strong>：月 / 季 / 年固定报送；PDF 生成存档。</li></ul></div></div>";

    bindActions();
    bindFilters();
  }

  function bindActions() {
    document.querySelectorAll("[data-act]").forEach(function (b) {
      b.addEventListener("click", function () {
        var r = reports.filter(function (x) { return x.report_id === b.dataset.id; })[0];
        if (!r) return;
        var act = b.dataset.act;
        if (act === "to-check") { r.status = "校验中"; APP.toast("已送校验：" + r.report_id, "success"); }
        else if (act === "to-audit") { r.status = "已审核"; APP.toast("已审核：" + r.report_id, "success"); }
        else if (act === "to-confirm") { r.status = "已确认"; APP.toast("已确认：" + r.report_id, "success"); }
        else if (act === "pdf") { r.status = "已归档"; APP.toast("已导出 PDF 并存档（演示）", "success"); }
        render();
      });
    });
    $("#btn-gen").addEventListener("click", genModal);
  }

  function genModal() {
    var opts = { category: ["线网用能评估", "线路用能评估", "车站异常分析", "专项能效评估", "碳排放", "节能验证"], period: ["月", "季", "年", "周", "天"], level: ["线网", "线路", "车站", "专项"] };
    function sel(id, arr) { return '<select class="select" id="' + id + '" style="width:100%">' + arr.map(function (o) { return "<option>" + o + "</option>"; }).join("") + "</select>"; }
    APP.modal({
      title: "生成报告", icon: "file-text", iconKind: "lock",
      body:
        '<div class="form-row"><label class="f-label">分类</label>' + sel("g-cat", opts.category) + "</div>" +
        '<div class="form-row"><label class="f-label">周期</label>' + sel("g-per", opts.period) + "</div>" +
        '<div class="form-row"><label class="f-label">层级</label>' + sel("g-lvl", opts.level) + "</div>",
      actions: '<button class="btn btn-ghost" data-act="cancel">取消</button><button class="btn btn-primary" data-act="save">生成</button>',
      onReady: function (api) {
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="save"]').addEventListener("click", function () {
          var cat = api.el.querySelector("#g-cat").value, per = api.el.querySelector("#g-per").value, lvl = api.el.querySelector("#g-lvl").value;
          var id = "R-" + String(reports.length + 1).padStart(3, "0");
          reports.unshift({ report_id: id, title: cat + "报告", category: cat, period: per, level: lvl, period_label: "2026-11", status: "草稿", generated_at: "2026-11-27 10:00", generator: "自动", size_kb: 0 });
          api.close(); APP.toast("已生成草稿报告 " + id, "success"); render();
        });
      },
    });
  }

  function bindFilters() {
    [["f-category", "category"], ["f-period", "period"], ["f-level", "level"], ["f-status", "status"]].forEach(function (p) {
      var el = $("#" + p[0]); if (el) el.addEventListener("change", function () { state.filters[p[1]] = el.value; render(); });
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "report-center", title: "报告中心" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else render();
  });
})();