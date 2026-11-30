/* 页面：性能管理 · 跨线路能效对标（benchmark.html）依据 pages/performance-management.md §2 */
(function () {
  "use strict";
  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var ST = {}; M.stations.forEach(function (s) { ST[s.station_id] = s; });
  var SYS = {}; M.energySystems.forEach(function (s) { SYS[s.code] = s; });
  var lineIds = M.lines.map(function (l) { return l.line_id; });
  var state = { view: "line" };

  var IND = [
    { key: "unit_passenger_kwh", name: "单位客运量能耗", unit: "kWh/万人次", better: "low", tip: "单位客运量能耗=总能耗÷客运量" },
    { key: "unit_km_kwh", name: "单位运营里程能耗", unit: "kWh/车公里", better: "low", tip: "单位运营里程能耗=总能耗÷运营里程" },
    { key: "unit_area_kwh", name: "单位建筑面积能耗", unit: "kWh/m²", better: "low", tip: "单位建筑面积能耗=总能耗÷建筑面积" },
    { key: "cop", name: "冷源系统能效比 COP", unit: "", better: "high", tip: "COP=制冷量÷输入功率" },
    { key: "iplv", name: "综合部分负荷性能 IPLV", unit: "", better: "high", tip: "IPLV=多负荷率加权 COP" },
    { key: "transport_coeff", name: "冷冻水/冷却水输送系数", unit: "", better: "low", tip: "输送系数=输送水量÷制冷量" },
    { key: "cooling_approach", name: "冷却塔逼近度", unit: "℃", better: "low", tip: "逼近度=出水温度−湿球温度" },
    { key: "loss_rate", name: "线损率", unit: "%", better: "low", tip: "线损率=(总进线−计量合计)÷总进线" },
    { key: "traction_loss_rate", name: "牵引网损耗率", unit: "%", better: "low", tip: "牵引网损耗率=牵引损耗÷牵引输入" },
  ];

  function rank(vals, better) {
    var order = vals.slice().sort(function (a, b) { return better === "low" ? a - b : b - a; });
    return vals.map(function (v) { return order.indexOf(v) + 1; });
  }

  function rankBadge(r) {
    if (r === 1) return '<span class="badge badge-normal">' + icon("badge-check", 11) + "1</span>";
    return '<span class="badge badge-neutral">' + r + "</span>";
  }

  function render() {
    var content = $("#page-content");
    if (!content) return;
    var best = bestLine();

    var kpi = '<div class="kpi-grid k4">' +
      kpiCard("users", "参与线路", lineIds.length + '<small>条</small>', "", "跨线路对标", "") +
      kpiCard("badge-check", "最优线路", esc(best), "", "综合得分最高", "") +
      kpiCard("target", "指标数", IND.length + '<small>项</small>', "", "归一化 + 专有能效指标", "") +
      kpiCard("git-branch", "口径版本", "v2 现行", "", "线网统一下发", "") +
      "</div>";

    var notice = '<div class="notice-bar">' + icon("info", 14) +
      '<span><strong>指标口径统一已在 M7 配置管理完成：</strong>统一定义/公式/统计边界，线网统一下发并版本化，线路不得自行修改。</span>' +
      '<span class="actions"><a class="btn btn-ghost btn-sm" href="config-metric.html">' + icon("arrow-right", 12) + "跳转 M7 指标与参数版本化</a></span></div>";

    var viewSwitch = '<div class="chips">' +
      ['line', 'station', 'system'].map(function (v) {
        return '<button class="chip' + (state.view === v ? " on" : "") + '" data-view="' + v + '">' + { line: "线路", station: "车站", system: "系统" }[v] + "维</button>";
      }).join("") + "</div>";

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">跨线路能效对标</h1>' +
      '<span class="level-badge network">' + icon("database", 13) + "线网级 · 三维排名与穿透</span></div>" +
      kpi + notice +
      '<div class="card"><div class="filter-bar">' + viewSwitch + "</div></div>" +
      '<div class="panel"><div class="panel-body" id="matrix"></div></div>';

    renderMatrix();
    bindView();
  }

  function bestLine() {
    var best = lineIds[0], bestScore = -1;
    lineIds.forEach(function (id) {
      var b = M.benchmark.filter(function (x) { return x.line_id === id; })[0];
      var score = 0;
      IND.forEach(function (ind) { score += rank(lineIds.map(function (y) { return M.benchmark.filter(function (z) { return z.line_id === y; })[0][ind.key]; }), ind.better)[lineIds.indexOf(id)]; });
      if (bestScore < 0 || score < bestScore) { bestScore = score; best = id; }
    });
    return LINE[best].line_name;
  }

  function renderMatrix() {
    var box = $("#matrix");
    if (!box) return;
    if (state.view === "line") {
      var rows = IND.map(function (ind) {
        var vals = lineIds.map(function (id) { return M.benchmark.filter(function (x) { return x.line_id === id; })[0][ind.key]; });
        var rks = rank(vals, ind.better);
        var cells = lineIds.map(function (id, i) {
          return '<td class="num">' + vals[i].toFixed(ind.key === "cop" || ind.key === "iplv" ? 1 : 2) + (ind.unit ? " " + ind.unit : "") + ' <span style="margin-left:4px">' + rankBadge(rks[i]) + "</span></td>";
        }).join("");
        return '<tr><td>' + esc(ind.name) + E.tip(ind.name, ind.tip, "归一化能效指标") + "</td>" + cells + "</tr>";
      }).join("");
      box.innerHTML = '<div class="table-wrap"><table class="table"><thead><tr><th>指标</th>' + lineIds.map(function (id) { return '<th style="text-align:right">' + esc(LINE[id].line_name) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tbody></table></div>" +
        '<div class="muted" style="font-size:12px;margin-top:8px">数值后徽章为排名（1=最优）；COP/IPLV 越大越好，其余越小越好。</div>';
    } else if (state.view === "station") {
      var rows = M.benchmarkStation.slice().sort(function (a, b) { return a.unit_area_kwh - b.unit_area_kwh; }).map(function (s, i) {
        return '<tr><td>' + rankBadge(i + 1) + "</td><td>" + esc(ST[s.station_id].name) + "</td><td>" + esc(LINE[ST[s.station_id].line_id].line_name) + "</td>" +
          '<td class="num">' + s.unit_area_kwh.toFixed(1) + '</td><td class="num">' + s.unit_passenger_kwh.toFixed(2) + '</td><td class="num">' + s.cop.toFixed(1) + "</td></tr>";
      }).join("");
      box.innerHTML = '<div class="table-wrap"><table class="table"><thead><tr><th>排名</th><th>车站</th><th>线路</th><th style="text-align:right">单位面积能耗 kWh/m²</th><th style="text-align:right">单位客流能耗 kWh/人次</th><th style="text-align:right">COP</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
    } else {
      var rows = M.benchmarkSystem.map(function (s) {
        return '<tr><td>' + esc(SYS[s.system_code] ? SYS[s.system_code].name : s.system_code) + "</td><td>" + esc(s.indicator) + '</td><td class="num" style="font-weight:600;color:' + (s.rate >= 90 ? "#059669" : s.rate >= 88 ? "#F59E0B" : "#DC2626") + '">' + s.rate + "%</td></tr>";
      }).join("");
      box.innerHTML = '<div class="table-wrap"><table class="table"><thead><tr><th>系统</th><th>能效指标</th><th style="text-align:right">达标率</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
    }
  }

  function bindView() {
    document.querySelectorAll("[data-view]").forEach(function (b) {
      b.addEventListener("click", function () { state.view = b.dataset.view; EUI.disposeAll(); render(); });
    });
  }

  function kpiCard(iconName, label, value, bodyExtra, sub, tipHtml) {
    return '<div class="kpi"><span class="kpi-label">' + icon(iconName, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span>" + (bodyExtra || "") + "</div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
  }

  APP.renderShell({ active: "benchmark", title: "跨线路能效对标" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();