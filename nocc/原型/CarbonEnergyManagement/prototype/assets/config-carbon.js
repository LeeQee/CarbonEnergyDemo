/* 页面：配置管理 · 碳排放因子参数化（config-carbon.html）依据 pages/config-management.md §3 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var factors = JSON.parse(JSON.stringify(M.carbonFactors));
  var audit = JSON.parse(JSON.stringify(M.configAudit));
  var refKwh = M.carbonMonthly.filter(function (r) { return r.month === "2026-11"; }).reduce(function (s, r) { return s + r.energy_kwh; }, 0);

  function statusBadge(st) {
    var cls = st === "现行" ? "badge-normal" : st === "待发布" ? "badge-warning" : "badge-neutral";
    var ic = st === "现行" ? "check-circle" : st === "待发布" ? "clock" : "history";
    return '<span class="badge ' + cls + '">' + icon(ic, 12) + esc(st) + "</span>";
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var cur = factors.filter(function (f) { return f.status === "现行"; })[0] || factors[1];
    var pending = factors.filter(function (f) { return f.status === "待发布"; }).length;

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("leaf", "现行因子", cur.factor.toFixed(4) + '<small>tCO₂/MWh</small>', "", cur.region + " · " + cur.version, E.tip("碳排放因子", "碳排放量=电量×排放因子", "来源：南方区域电网平均，参数化可更新")) +
      kpiCard("layers", "因子版本数", factors.length + '<small>个</small>', "", "历史保留可回溯", "") +
      kpiCard("calculator", "核算口径", "按因子版本", "", "可多口径分别核算", E.tip("多口径核算", "同一电量在不同因子版本下分别核算碳排放量", "满足因子调整追溯要求")) +
      kpiCard("clock", "待发布", pending + '<small>个</small>', "", "绿电比例提升版本", "") +
      "</div>";

    var trs = factors.map(function (f) {
      return '<tr><td class="mono">' + esc(f.version) + "</td><td class=\"mono\">" + f.factor.toFixed(4) + "</td><td>" + esc(f.region) + "</td><td class=\"mono\">" + esc(f.effective_from) + "</td><td>" + statusBadge(f.status) + "</td><td class=\"muted\">" + esc(f.note) + "</td></tr>";
    }).join("");

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">碳排放因子参数化</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 因子可参数化多口径核算</span>" +
      '<div class="actions"><button class="btn btn-primary" id="btn-add">' + icon("plus", 14) + "新增因子版本</button></div></div>" +
      kpi +
      '<div class="grid">' +
      '<div class="col-7 panel"><div class="panel-head"><h3>' + icon("leaf", 14) + "因子版本</h3><span class=\"meta\">现行 / 历史 / 待发布</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>版本</th><th>因子值(tCO₂/MWh)</th><th>区域</th><th>生效时间</th><th>状态</th><th>备注</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>" +
      '<div class="col-5 panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + "多口径核算对比</h3><span class=\"meta\">同一口径电量 · 不同因子</span></div>" +
      '<div class="panel-body"><div class="chart-box h300" id="cv-compare"></div>' +
      '<div class="muted" style="font-size:12px;margin-top:6px">基准电量：线网近 30 天 ' + E.kwh(refKwh) + ' kWh（按各因子版本折算排放量）</div></div></div>' +
      "</div>";

    drawCompare();
    $("#btn-add").addEventListener("click", addModal);
  }

  function drawCompare() {
    var el = $("#cv-compare");
    if (!el) return;
    var labels = factors.map(function (f) { return f.version + " · " + f.factor.toFixed(4) + "（" + f.status + "）"; });
    var data = factors.map(function (f) { return { value: +(refKwh * f.factor / 1000).toFixed(0), itemStyle: { color: f.status === "现行" ? "#059669" : "#94A3B8", borderRadius: [3, 3, 0, 0] } }; });
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return E.fmt(v) + " tCO₂"; } },
      grid: { left: 64, right: 16, top: 20, bottom: 48 },
      xAxis: { type: "category", data: labels, axisLabel: { color: "#334155", fontSize: 10, interval: 0, rotate: 16 } },
      yAxis: { type: "value", name: "tCO₂", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: [{ type: "bar", barMaxWidth: 46, data: data, label: { show: true, position: "top", color: "#334155", fontFamily: "JetBrains Mono, monospace", formatter: function (p) { return E.fmt(p.value); } } }],
    });
  }

  function addModal() {
    APP.modal({
      title: "新增碳因子版本", icon: "leaf", iconKind: "lock",
      body:
        '<p class="help" style="margin-bottom:8px">新增后生成「待发布」版本，历史版本保留；可多口径分别核算。</p>' +
        '<div class="form-row"><label class="f-label">因子值（tCO₂/MWh）</label><input class="input" id="cf-val" type="number" step="0.0001" value="0.5602" style="width:100%"></div>' +
        '<div class="form-row"><label class="f-label">区域</label><input class="input" id="cf-region" value="南方区域电网" style="width:100%"></div>' +
        '<div class="form-row"><label class="f-label">备注</label><input class="input" id="cf-note" placeholder="如：绿电比例提升" style="width:100%"></div>',
      actions: '<button class="btn btn-ghost" data-act="cancel">取消</button><button class="btn btn-primary" data-act="save">保存为待发布</button>',
      onReady: function (api) {
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="save"]').addEventListener("click", function () {
          var v = parseFloat(api.el.querySelector("#cf-val").value);
          if (isNaN(v) || v <= 0) { APP.toast("请输入有效因子值", "warn"); return; }
          var region = api.el.querySelector("#cf-region").value.trim() || "南方区域电网";
          var note = api.el.querySelector("#cf-note").value.trim() || "新增因子";
          var vno = "CV-" + (factors.length + 1);
          factors.push({ version: vno, factor: v, region: region, effective_from: "2026-12-01", status: "待发布", note: note });
          audit.unshift({ time: "2026-11-27 15:10", operator: "王工", target: "碳排放因子 " + vno, action: "新增待发布", before: "—", after: v.toFixed(4) });
          api.close(); APP.toast("已新增待发布因子 " + vno + "（" + v.toFixed(4) + "）", "success"); EUI.disposeAll(); render();
        });
      },
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "config-carbon", title: "碳排放因子参数化" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();