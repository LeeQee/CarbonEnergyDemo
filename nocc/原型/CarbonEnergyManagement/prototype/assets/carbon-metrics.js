/* 页面：能源监控 · 碳指标展示（carbon-metrics.html）
   依据 pages/energy-monitoring.md §7；图表用 ECharts；全部指标带 Tip */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var FACTOR = 0.5703;
  var MONTHS = ["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var DOMS = M.energyDomains;
  var state = { layer: "network", cLine: "01", cStation: "01DJY" };

  function tco2(kwh) { return +(kwh * FACTOR / 1000).toFixed(2); }
  function tipCarbon() { return E.tip("碳排放量", "碳排放量=电量×排放因子", "排放因子 0.5703 tCO₂/MWh（可参数化，版本记录）"); }
  function tipIntKm() { return E.tip("碳强度（里程口径）", "碳强度=碳排放量÷运营里程", "单位：tCO₂/万车公里"); }
  function tipIntRid() { return E.tip("碳强度（客流口径）", "碳强度=碳排放量÷客运量", "单位：tCO₂/万人次"); }
  function latestMonth() { return MONTHS[MONTHS.length - 1]; }

  function render() {
    var content = $("#page-content");
    if (!content) return;

    var layerSwitch =
      '<div class="segmented" role="group" aria-label="碳指标层级" style="margin-left:auto">' +
      ['network', 'line', 'station'].map(function (l) {
        return '<button data-layer="' + l + '" class="' + (state.layer === l ? "active" : "") + '">' + { network: "线网", line: "线路", station: "车站" }[l] + "</button>";
      }).join("") + "</div>";

    var selector = "";
    if (state.layer !== "network") {
      selector += '<select class="select" id="c-line" title="选择线路">' +
        M.lines.map(function (l) { return '<option value="' + l.line_id + '"' + (state.cLine === l.line_id ? " selected" : "") + ">" + esc(l.line_name) + "</option>"; }).join("") + "</select>";
    }
    if (state.layer === "station") {
      selector += '<select class="select" id="c-station" title="选择车站">' +
        M.stations.filter(function (s) { return s.line_id === state.cLine; }).map(function (s) {
          return '<option value="' + s.station_id + '"' + (state.cStation === s.station_id ? " selected" : "") + ">" + esc(s.name) + "</option>";
        }).join("") + "</select>";
    }

    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">碳指标展示</h1>' +
      '<span class="level-badge network">' + icon("leaf", 13) + "碳排放 · 分层展示</span>" +
      selector + layerSwitch + "</div>" +
      kpiHtml() +
      '<div class="grid">' +
      '<div class="col-8 panel"><div class="panel-head"><h3>' + icon("leaf", 14) + '碳排放趋势</h3><span class="meta">' + (state.layer === "station" ? "近 30 天 · 日排放 tCO₂" : "近 12 月 · 月排放 tCO₂") + "</span></div>" +
      '<div class="panel-body"><div class="chart-box" id="cv-trend"></div></div></div>' +
      '<div class="col-4 panel"><div class="panel-head"><h3>' + icon("pie-chart", 14) + '结构占比</h3><span class="meta">' + (state.layer === "station" ? "近 30 天" : latestMonth()) + "</span></div>" +
      '<div class="panel-body"><div class="chart-box h240" id="cv-ring"></div></div></div>' +
      "</div>" +
      '<div class="panel"><div class="panel-head"><h3>' + icon("bar-chart-3", 14) + '碳强度双口径对比</h3><span class="meta">柱状=左轴（里程/面积） · 折线=右轴（客流）</span></div>' +
      '<div class="panel-body"><div class="chart-box" id="cv-intensity"></div></div></div>' +
      '<div class="panel"><div class="panel-head"><h3>' + icon("list-checks", 14) + '分层明细</h3><span class="meta">' + (state.layer === "network" ? "线路" : state.layer === "line" ? "7 分域" : "车站") + "</span></div>" +
      '<div class="table-wrap"><table class="table" id="detail-table"></table></div></div>';

    drawTrend();
    drawRing();
    drawIntensity();
    drawDetail();
    bind();
  }

  function kpiHtml() {
    if (state.layer === "network") return kpiNetwork();
    if (state.layer === "line") return kpiLine();
    return kpiStation();
  }

  function kpiNetwork() {
    var cm = M.carbonMonthly.filter(function (r) { return r.month === latestMonth(); });
    var pm = M.carbonMonthly.filter(function (r) { return r.month === MONTHS[10]; });
    var om = M.operMetrics.filter(function (r) { return r.month === latestMonth(); });
    var total = cm.reduce(function (s, r) { return s + r.tco2e; }, 0);
    var prev = pm.reduce(function (s, r) { return s + r.tco2e; }, 0);
    var km = om.reduce(function (s, r) { return s + r.train_km_wan; }, 0);
    var rid = om.reduce(function (s, r) { return s + r.ridership_wan; }, 0);
    var mom = prev ? (total - prev) / prev * 100 : 0;
    return kpiRow("碳排放总量", total.toFixed(1) + '<small>tCO₂</small>', latestMonth() + " 全网", tipCarbon(),
      "碳强度（里程）", (total / km).toFixed(2) + '<small>tCO₂/万车公里</small>', "运营里程 " + km.toFixed(1) + " 万车公里", tipIntKm(),
      "碳强度（客流）", (total / rid).toFixed(2) + '<small>tCO₂/万人次</small>', "客运量 " + E.fmt(rid) + " 万人次", tipIntRid(),
      "环比", (mom > 0 ? "+" : "") + mom.toFixed(1) + '<small>%</small>', "较上月", "");
  }

  function kpiLine() {
    var cm = M.carbonMonthly.filter(function (r) { return r.line_id === state.cLine && r.month === latestMonth(); });
    var pm = M.carbonMonthly.filter(function (r) { return r.line_id === state.cLine && r.month === MONTHS[10]; });
    var om = M.operMetrics.filter(function (r) { return r.line_id === state.cLine && r.month === latestMonth(); });
    var total = cm[0] ? cm[0].tco2e : 0, prev = pm[0] ? pm[0].tco2e : 0;
    var km = om[0] ? om[0].train_km_wan : 0, rid = om[0] ? om[0].ridership_wan : 0;
    var mom = prev ? (total - prev) / prev * 100 : 0;
    return kpiRow("碳排放总量", total.toFixed(1) + '<small>tCO₂</small>', LINE[state.cLine].line_name + " · " + latestMonth(), tipCarbon(),
      "碳强度（里程）", (total / km).toFixed(2) + '<small>tCO₂/万车公里</small>', "运营里程 " + km.toFixed(1) + " 万车公里", tipIntKm(),
      "碳强度（客流）", (total / rid).toFixed(2) + '<small>tCO₂/万人次</small>', "客运量 " + E.fmt(rid) + " 万人次", tipIntRid(),
      "环比", (mom > 0 ? "+" : "") + mom.toFixed(1) + '<small>%</small>', "较上月", "");
  }

  function kpiStation() {
    var rows = M.stationEnergyDaily.filter(function (r) { return r.station_id === state.cStation; });
    var st = M.stations.filter(function (s) { return s.station_id === state.cStation; })[0];
    var total = rows.reduce(function (s, r) { return s + r.total_kwh; }, 0);
    var totalT = tco2(total);
    var areaInt = totalT / st.area_m2 * 1000;
    var ridWan = st.ridership_day * 30 / 10000;
    var ridInt = totalT / ridWan;
    return kpiRow("碳排放总量", totalT.toFixed(1) + '<small>tCO₂</small>', st.name + " · 近 30 天", tipCarbon(),
      "单位面积碳强度", areaInt.toFixed(2) + '<small>kgCO₂/m²</small>', "面积 " + E.fmt(st.area_m2) + " m²", E.tip("单位面积碳强度", "面积碳强度=碳排放量÷车站建筑面积", "车站级口径"),
      "单位客流碳强度", ridInt.toFixed(2) + '<small>tCO₂/万人次</small>', "日均客流 " + E.fmt(st.ridership_day) + " 人次", tipIntRid(),
      "埋深 / 屏蔽门", "", "埋深 " + st.depth + " m · " + (st.has_psd ? "全高屏蔽门" : "半高安全门"), "");
  }

  function kpiRow(l1, v1, s1, t1, l2, v2, s2, t2, l3, v3, s3, t3, l4, v4, s4, t4) {
    function card(ic, label, value, sub, tipHtml) {
      return '<div class="kpi"><span class="kpi-label">' + icon(ic, 13) + esc(label) + (tipHtml || "") + '</span><div class="kpi-body"><span class="kpi-value mono">' + value + "</span></div><span class='kpi-sub'>" + (sub || "") + "</span></div>";
    }
    return '<div class="kpi-grid k4">' +
      card("leaf", l1, v1, s1, t1) + card("activity", l2, v2, s2, t2) + card("users", l3, v3, s3, t3) + card("trending-up", l4, v4, s4, t4) + "</div>";
  }

  function drawTrend() {
    var el = $("#cv-trend");
    if (!el) return;
    var labels, series;
    if (state.layer === "network") {
      labels = MONTHS;
      var lineIds = M.lines.map(function (l) { return l.line_id; });
      series = lineIds.map(function (id, i) {
        return { name: LINE[id].line_name, type: "line", stack: "total", smooth: true, symbol: "none", lineStyle: { width: 1 }, areaStyle: { opacity: 0.85 }, itemStyle: { color: E.SERIES[i] }, data: labels.map(function (m) { var r = M.carbonMonthly.filter(function (x) { return x.line_id === id && x.month === m; })[0]; return r ? r.tco2e : 0; }) };
      });
    } else if (state.layer === "line") {
      labels = MONTHS;
      series = [{ name: "碳排放", type: "line", stack: "total", smooth: true, symbol: "none", lineStyle: { width: 1.5 }, areaStyle: { opacity: 0.85 }, itemStyle: { color: "#059669" }, data: labels.map(function (m) { var r = M.carbonMonthly.filter(function (x) { return x.line_id === state.cLine && x.month === m; })[0]; return r ? r.tco2e : 0; }) }];
    } else {
      var rows = M.stationEnergyDaily.filter(function (r) { return r.station_id === state.cStation; });
      labels = rows.map(function (r) { return r.date.slice(5); });
      series = [{ name: "碳排放", type: "line", smooth: true, symbol: "none", lineStyle: { width: 2 }, areaStyle: { opacity: 0.3 }, itemStyle: { color: "#059669" }, data: rows.map(function (r) { return tco2(r.total_kwh); }) }];
    }
    E.chart(el, {
      tooltip: { trigger: "axis", valueFormatter: function (v) { return v.toFixed(1) + " tCO₂"; } },
      legend: { top: 0, type: "scroll", textStyle: { fontSize: 11 } },
      grid: { left: 54, right: 16, top: 36, bottom: 26 },
      xAxis: { type: "category", data: labels, axisLabel: { color: "#64748B", hideOverlap: true } },
      yAxis: { type: "value", name: "tCO₂", axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
      series: series,
    });
  }

  function drawRing() {
    var el = $("#cv-ring");
    if (!el) return;
    var items;
    if (state.layer === "network") {
      var lineIds = M.lines.map(function (l) { return l.line_id; });
      items = lineIds.map(function (id, i) {
        var r = M.carbonMonthly.filter(function (x) { return x.line_id === id && x.month === latestMonth(); })[0];
        return { name: LINE[id].line_name, value: r ? r.tco2e : 0, itemStyle: { color: E.SERIES[i] } };
      });
    } else if (state.layer === "line") {
      var dt = M.domainDaily.filter(function (r) { return r.line_id === state.cLine && r.date === "2026-11-27"; });
      items = DOMS.map(function (d) {
        var v = 0; dt.forEach(function (r) { if (r.domain_code === d.code) v += tco2(r.kwh); });
        return { name: d.name, value: v, itemStyle: { color: d.color } };
      });
    } else {
      var st = M.stations.filter(function (s) { return s.station_id === state.cStation; })[0];
      var p = M.lineEnergyProfile.filter(function (x) { return x.line_id === st.line_id; })[0];
      var total = M.stationEnergyDaily.filter(function (r) { return r.station_id === state.cStation; }).reduce(function (s, r) { return s + r.total_kwh; }, 0);
      items = p.sys_shares.map(function (s, i) {
        var sys = M.energySystems[i];
        return { name: sys ? sys.name : s.code, value: tco2(total * s.share), itemStyle: { color: sys ? sys.color : E.SERIES[i] } };
      });
    }
    var total = items.reduce(function (s, x) { return s + x.value; }, 0);
    E.chart(el, {
      tooltip: { trigger: "item", formatter: "{b}：{c} tCO₂（{d}%）" },
      title: { text: total.toFixed(0), subtext: "tCO₂", left: "center", top: "38%", textStyle: { fontSize: 18, fontFamily: "JetBrains Mono, monospace", color: "#0F172A" }, subtextStyle: { fontSize: 11, color: "#94A3B8" } },
      legend: { orient: "vertical", right: 4, top: "middle", itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11 } },
      series: [{ type: "pie", radius: ["48%", "70%"], center: ["36%", "52%"], data: items, label: { show: false }, emphasis: { itemStyle: { shadowBlur: 8, shadowColor: "rgba(0,0,0,0.2)" } } }],
    });
  }

  function drawIntensity() {
    var el = $("#cv-intensity");
    if (!el) return;
    var rows, barName, lineName;
    if (state.layer === "network") {
      barName = "tCO₂/万车公里"; lineName = "tCO₂/万人次";
      rows = M.lines.map(function (l) {
        var cm = M.carbonMonthly.filter(function (x) { return x.line_id === l.line_id && x.month === latestMonth(); })[0];
        var om = M.operMetrics.filter(function (x) { return x.line_id === l.line_id && x.month === latestMonth(); })[0];
        return { label: l.line_name, bar: +(cm.tco2e / om.train_km_wan).toFixed(2), line: +(cm.tco2e / om.ridership_wan).toFixed(2) };
      });
    } else {
      barName = "kgCO₂/m²"; lineName = "tCO₂/万人次";
      rows = M.stations.filter(function (s) { return s.line_id === state.cLine; }).map(function (s) {
        var total = M.stationEnergyDaily.filter(function (r) { return r.station_id === s.station_id; }).reduce(function (a, r) { return a + r.total_kwh; }, 0);
        var t = tco2(total);
        return { label: s.name, bar: +(t / s.area_m2 * 1000).toFixed(2), line: +(t / (s.ridership_day * 30 / 10000)).toFixed(2) };
      });
    }
    E.chart(el, {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 56, right: 56, top: 34, bottom: 30 },
      xAxis: { type: "category", data: rows.map(function (r) { return r.label; }), axisLabel: { color: "#334155" } },
      yAxis: [
        { type: "value", name: barName, nameTextStyle: { color: "#059669" }, axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace" }, splitLine: { lineStyle: { color: "#EEF2F7" } } },
        { type: "value", name: lineName, nameTextStyle: { color: "#F59E0B" }, axisLabel: { color: "#B45309", fontFamily: "JetBrains Mono, monospace" }, splitLine: { show: false } },
      ],
      series: [
        { name: barName, type: "bar", barMaxWidth: 30, data: rows.map(function (r) { return r.bar; }), itemStyle: { color: "#059669", borderRadius: [3, 3, 0, 0] } },
        { name: lineName, type: "line", yAxisIndex: 1, data: rows.map(function (r) { return r.line; }), smooth: true, symbol: "circle", symbolSize: 6, lineStyle: { color: "#F59E0B", width: 2 }, itemStyle: { color: "#F59E0B" } },
      ],
    });
  }

  function drawDetail() {
    var tbl = $("#detail-table");
    if (!tbl) return;
    var head, body;
    if (state.layer === "network") {
      head = "<thead><tr><th>线路</th><th style='text-align:right'>电量 kWh</th><th style='text-align:right'>排放量 tCO₂</th><th style='text-align:right'>强度(里程)</th><th style='text-align:right'>强度(客流)</th><th style='text-align:right'>环比</th></tr></thead>";
      body = M.lines.map(function (l) {
        var cm = M.carbonMonthly.filter(function (x) { return x.line_id === l.line_id && x.month === latestMonth(); })[0];
        var pm = M.carbonMonthly.filter(function (x) { return x.line_id === l.line_id && x.month === MONTHS[10]; })[0];
        var om = M.operMetrics.filter(function (x) { return x.line_id === l.line_id && x.month === latestMonth(); })[0];
        var mom = pm ? (cm.tco2e - pm.tco2e) / pm.tco2e * 100 : 0;
        return '<tr><td>' + esc(l.line_name) + '</td><td class="num">' + E.fmt(cm.energy_kwh) + '</td><td class="num">' + cm.tco2e.toFixed(1) + '</td><td class="num">' + (cm.tco2e / om.train_km_wan).toFixed(2) + '</td><td class="num">' + (cm.tco2e / om.ridership_wan).toFixed(2) + '</td><td class="num" style="color:' + (mom > 0 ? "#DC2626" : "#059669") + '">' + (mom > 0 ? "+" : "") + mom.toFixed(1) + "%</td></tr>";
      }).join("");
    } else if (state.layer === "line") {
      head = "<thead><tr><th>分域</th><th style='text-align:right'>电量 kWh</th><th style='text-align:right'>排放量 tCO₂</th><th style='text-align:right'>占比</th></tr></thead>";
      var dt = M.domainDaily.filter(function (r) { return r.line_id === state.cLine && r.date === "2026-11-27"; });
      var tot = dt.reduce(function (s, r) { return s + r.kwh; }, 0);
      body = DOMS.map(function (d) {
        var v = 0; dt.forEach(function (r) { if (r.domain_code === d.code) v = r.kwh; });
        return '<tr><td><span class="sw" style="display:inline-block;width:9px;height:9px;border-radius:2px;background:' + esc(d.color) + '"></span> ' + esc(d.name) + '</td><td class="num">' + E.fmt(v) + '</td><td class="num">' + tco2(v).toFixed(1) + '</td><td class="num">' + (tot ? (v / tot * 100).toFixed(1) : "0") + "%</td></tr>";
      }).join("");
    } else {
      head = "<thead><tr><th>车站</th><th style='text-align:right'>近30天电量 kWh</th><th style='text-align:right'>排放量 tCO₂</th><th style='text-align:right'>面积强度 kg/m²</th><th style='text-align:right'>客流强度 tCO₂/万人次</th></tr></thead>";
      body = M.stations.filter(function (s) { return s.line_id === state.cLine; }).map(function (s) {
        var total = M.stationEnergyDaily.filter(function (r) { return r.station_id === s.station_id; }).reduce(function (a, r) { return a + r.total_kwh; }, 0);
        var t = tco2(total);
        return '<tr><td>' + esc(s.name) + '</td><td class="num">' + E.fmt(total) + '</td><td class="num">' + t.toFixed(1) + '</td><td class="num">' + (t / s.area_m2 * 1000).toFixed(2) + '</td><td class="num">' + (t / (s.ridership_day * 30 / 10000)).toFixed(2) + "</td></tr>";
      }).join("");
    }
    tbl.innerHTML = head + "<tbody>" + body + "</tbody>";
  }

  function bind() {
    document.querySelectorAll(".segmented button[data-layer]").forEach(function (b) {
      b.addEventListener("click", function () { state.layer = b.dataset.layer; EUI.disposeAll(); render(); });
    });
    var lsel = $("#c-line");
    if (lsel) lsel.addEventListener("change", function () { state.cLine = lsel.value; var st = M.stations.filter(function (s) { return s.line_id === state.cLine; })[0]; state.cStation = st.station_id; EUI.disposeAll(); render(); });
    var ssel = $("#c-station");
    if (ssel) ssel.addEventListener("change", function () { state.cStation = ssel.value; EUI.disposeAll(); render(); });
  }

  APP.renderShell({ active: "carbon-metrics", title: "碳指标展示" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();
