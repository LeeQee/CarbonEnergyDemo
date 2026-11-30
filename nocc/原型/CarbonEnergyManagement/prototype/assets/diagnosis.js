/* 页面：关联建模分析 · 用能异常诊断（diagnosis.html）依据 pages/modeling-analysis.md §2 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var cases = M.diagnosisCases;
  var CAUSE_BADGE = { "设备能效劣化": "warning", "运行策略不当": "neutral", "用能行为": "maintenance", "外部条件变化": "warning", "计量链路异常": "alarm" };
  var state = { sel: cases[0].case_id };

  function causeBadge(c) { return '<span class="badge badge-' + (CAUSE_BADGE[c] || "neutral") + '">' + esc(c) + "</span>"; }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var avgConf = Math.round(cases.reduce(function (s, c) { return s + c.confidence; }, 0) / cases.length);
    var closed = M.workOrders.filter(function (w) { return w.status === "已闭环"; }).length;
    var causes = {};
    cases.forEach(function (c) { causes[c.cause_type] = (causes[c.cause_type] || 0) + 1; });

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("stethoscope", "诊断案例", cases.length + '<small>例</small>', "", "横/纵/基准三对比", "") +
      kpiCard("target", "平均置信度", avgConf + '<small>%</small>', "", "多因素关联模型输出", E.tip("置信度", "置信度=模型对该成因判定的把握程度", "目标：诊断准确率 ≥85%")) +
      kpiCard("check-circle", "已闭环", closed + '<small>例</small>', "", "与 M6 处置闭环联动", "") +
      kpiCard("layers", "成因类型", Object.keys(causes).length + '<small>类</small>', "", "5 类成因自动区分", "") +
      "</div>";

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">用能异常诊断</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 5 类成因自动区分</span></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("stethoscope", 14) + "诊断案例</h3><span class='meta'>点击查看对比详情</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>对象</th><th style="text-align:right">基准</th><th style="text-align:right">横向</th><th style="text-align:right">纵向</th><th>成因</th><th style="text-align:right">置信度</th></tr></thead><tbody id="case-body"></tbody></table></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("pie-chart", 14) + "成因分布</h3></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-cause"></div></div></div>' +
      "</div>" +
      '<div class="panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + "对比详情</h3><span class='meta' id='detail-meta'></span></div>" +
      '<div class="panel-body" style="display:grid;grid-template-columns:8fr 4fr;gap:12px">' +
      '<div class="chart-box" id="cv-detail"></div><div id="detail-side"></div></div></div>';

    renderList();
    drawCause();
    renderDetail();
  }

  function renderList() {
    var body = $("#case-body");
    if (!body) return;
    body.innerHTML = cases.map(function (c) {
      var sel = c.case_id === state.sel ? " selected" : "";
      return '<tr data-id="' + esc(c.case_id) + '" class="' + sel + '">' +
        "<td>" + esc(c.scope) + "</td>" +
        '<td class="num">' + c.baseline + "</td>" +
        '<td class="num">' + c.horizontal + "</td>" +
        '<td class="num" style="color:' + (c.vertical > 0 ? "#DC2626" : "#059669") + '">' + (c.vertical > 0 ? "+" : "") + c.vertical + "%</td>" +
        "<td>" + causeBadge(c.cause_type) + "</td>" +
        '<td class="num">' + c.confidence + "%</td></tr>";
    }).join("");
    body.querySelectorAll("tr[data-id]").forEach(function (tr) {
      tr.addEventListener("click", function () { state.sel = tr.dataset.id; renderList(); renderDetail(); });
    });
  }

  function drawCause() {
    var el = $("#cv-cause");
    if (!el) return;
    var causes = {};
    cases.forEach(function (c) { causes[c.cause_type] = (causes[c.cause_type] || 0) + 1; });
    var colors = { "设备能效劣化": "#F59E0B", "运行策略不当": "#94A3B8", "用能行为": "#64748B", "外部条件变化": "#0EA5E9", "计量链路异常": "#DC2626" };
    var data = Object.keys(causes).map(function (k) { return { name: k, value: causes[k], itemStyle: { color: colors[k] } }; });
    E.chart(el, {
      tooltip: { trigger: "item", formatter: "{b}：{c} 例（{d}%）" },
      legend: { orient: "vertical", right: 4, top: "middle", itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11 } },
      series: [{ type: "pie", radius: ["40%", "68%"], center: ["38%", "50%"], data: data, label: { show: false } }],
    });
  }

  function renderDetail() {
    var c = cases.filter(function (x) { return x.case_id === state.sel; })[0] || cases[0];
    var meta = $("#detail-meta");
    if (meta) meta.textContent = c.scope + " · " + c.metric;
    var el = $("#cv-detail");
    if (el) {
      E.chart(el, {
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        grid: { left: 50, right: 16, top: 20, bottom: 26 },
        xAxis: { type: "category", data: ["基准值", "横向对比", "纵向对比"], axisLabel: { color: "#334155" } },
        yAxis: { type: "value", axisLabel: { color: "#64748B" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
        series: [{
          type: "bar", barMaxWidth: 44,
          data: [
            { value: c.baseline, itemStyle: { color: "#94A3B8" } },
            { value: c.horizontal, itemStyle: { color: "#0EA5E9" } },
            { value: Math.round(c.baseline * (1 + c.vertical / 100)), itemStyle: { color: c.vertical > 0 ? "#DC2626" : "#059669" } },
          ],
          label: { show: true, position: "top", color: "#334155", fontFamily: "JetBrains Mono, monospace" },
        }],
      });
    }
    var side = $("#detail-side");
    if (side) {
      side.innerHTML =
        '<div style="font-size:13px;font-weight:600;margin-bottom:8px">' + esc(c.scope) + "</div>" +
        '<div style="margin-bottom:8px">' + causeBadge(c.cause_type) + ' <span class="mono" style="font-weight:700">' + c.confidence + "%</span></div>" +
        '<div class="section-head" style="padding:0 0 4px;border:none"><h3 style="font-size:12.5px">' + icon("sparkles", 12) + "处置建议</h3></div>" +
        '<div style="font-size:12.5px;color:#334155">' + esc(c.suggestion) + "</div>" +
        '<button class="btn btn-primary btn-sm" id="btn-dispatch" style="margin-top:10px;width:100%">' + icon("send", 13) + "转处置（M6）</button>";
      $("#btn-dispatch").addEventListener("click", function () { APP.toast("已推送至 M6 故障处置闭环", "success"); });
    }
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "diagnosis", title: "用能异常诊断" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();