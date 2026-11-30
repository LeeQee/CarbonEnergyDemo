/* 页面：能源监控 · 能源驾驶舱大屏（energy-cockpit.html）
   依据 pages/energy-monitoring.md §5：四级视角 + three.js 地铁车站/隧道/列车/能源流三维数字孪生 + ECharts 仪表/曲线 */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var E = window.EUI;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var LINE = {}; M.lines.forEach(function (l) { LINE[l.line_id] = l; });
  var PROFILE = {}; M.lineEnergyProfile.forEach(function (p) { PROFILE[p.line_id] = p; });
  var LOSS = {}; M.lineLoss.forEach(function (l) { LOSS[l.line_id] = l; });
  var LINE_COLOR_HEX = { "01": "#10B981", "03": "#38BDF8", "11": "#F59E0B" };
  var VIEW_CAM = {
    network: { yaw: 0.54, pitch: 0.44, dist: 33.5, targetY: 2.6 },
    line: { yaw: 0.40, pitch: 0.36, dist: 29.5, targetY: 2.5 },
    station: { yaw: 0.52, pitch: 0.32, dist: 23.5, targetY: 2.8 },
    system: { yaw: -0.44, pitch: 0.40, dist: 30.5, targetY: 2.6 },
  };

  var state = { view: "network", line: "01", station: "01DJY", streamPaused: false };
  var three = {
    renderer: null, scene: null, camera: null, group: null,
    sprites: [], trains: [], fans: [], pulses: [], radarRings: [],
    yaw: 0.54, pitch: 0.44, dist: 33.5, targetY: 2.6,
    dragging: false, autoRotate: true, down: null, rafId: null, listenersBound: false,
    t0: 0,
  };
  var clockTimer = null;
  var liveTimer = null;
  var liveChart = null;
  var gaugeCharts = {};
  var streamBuf = { labels: [], total: [], traction: [], threshold: 0, tick: 0 };

  function stopLiveTelemetry() {
    if (liveTimer != null) {
      clearInterval(liveTimer);
      liveTimer = null;
    }
    liveChart = null;
    gaugeCharts = {};
  }

  function disposeThree() {
    stopLiveTelemetry();
    if (three.rafId != null) {
      cancelAnimationFrame(three.rafId);
      three.rafId = null;
    }
    if (three.scene) {
      three.scene.traverse(function (obj) {
        if (obj.geometry) { try { obj.geometry.dispose(); } catch (e) {} }
        if (obj.material) {
          var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(function (m) {
            if (m.map) { try { m.map.dispose(); } catch (e) {} }
            try { m.dispose(); } catch (e) {}
          });
        }
      });
    }
    if (three.renderer) {
      try { three.renderer.dispose(); } catch (e) {}
      if (three.renderer.domElement && three.renderer.domElement.parentNode) {
        three.renderer.domElement.parentNode.removeChild(three.renderer.domElement);
      }
      three.renderer = null;
    }
    three.scene = null;
    three.camera = null;
    three.group = null;
    three.sprites = [];
    three.trains = [];
    three.fans = [];
    three.pulses = [];
    three.radarRings = [];
    three.dragging = false;
    three.down = null;
  }

  function applyViewPreset(view) {
    var preset = VIEW_CAM[view] || VIEW_CAM.network;
    three.yaw = preset.yaw;
    three.pitch = preset.pitch;
    three.dist = preset.dist;
    three.targetY = preset.targetY;
  }

  function render() {
    disposeThree();
    var content = $("#page-content");
    if (!content) return;
    var lineStations = M.stations.filter(function (s) { return s.line_id === state.line; });
    if (!lineStations.some(function (s) { return s.station_id === state.station; }) && lineStations.length) {
      state.station = lineStations[0].station_id;
    }

    var stationSelectHtml = state.view === "station"
      ? '<select class="select" id="ck-station" style="background:#0D1B2E;color:#D7E3F4;border-color:#1E3A5F">' +
        lineStations.map(function (s) { return '<option value="' + s.station_id + '"' + (state.station === s.station_id ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("") + "</select>"
      : "";

    content.innerHTML =
      '<div class="cockpit">' +
      '<div class="ck-panel">' + leftPanel() + "</div>" +
      '<div class="ck-panel" style="padding:0;overflow:hidden">' +
      '<div style="display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid rgba(56,189,248,0.2);flex-wrap:wrap">' +
      '<h3>' + icon("monitor", 14) + "xxx地铁能源数字孪生驾驶舱</h3>" +
      '<div class="ck-view-switch" style="margin-left:auto">' +
      ["network", "line", "station", "system"].map(function (v) {
        return '<button data-view="' + v + '" class="' + (state.view === v ? "active" : "") + '">' + { network: "线网", line: "线路", station: "车站", system: "系统" }[v] + "</button>";
      }).join("") + "</div>" +
      '<select class="select" id="ck-line" style="background:#0D1B2E;color:#D7E3F4;border-color:#1E3A5F">' +
      M.lines.map(function (l) { return '<option value="' + l.line_id + '"' + (state.line === l.line_id ? " selected" : "") + ">" + esc(l.line_name) + "</option>"; }).join("") + "</select>" +
      stationSelectHtml +
      '<span id="ck-clock" class="mono" style="color:#4ADE80;font-size:12.5px"></span>' +
      "</div>" +
      '<div id="ck-scene">' +
      '<div class="ck-loading" id="ck-loading">三维数字孪生加载中…</div>' +
      '<div class="ck-fallback" id="ck-fallback"></div>' +
      '<div class="ck-scene-hud">' +
      '<div class="ck-scene-legend">' +
      '<span><i style="background:#F59E0B"></i>牵引接触网 1500V</span>' +
      '<span><i style="background:#22D3EE"></i>环控冷源/盾构隧道</span>' +
      '<span><i style="background:#34D399"></i>站台屏蔽门/电扶梯</span>' +
      "</div>" +
      '<div class="ck-scene-ctrl">' +
      '<button type="button" id="btn-autorot" class="' + (three.autoRotate ? "on" : "") + '">自动巡航</button>' +
      '<button type="button" id="btn-resetcam">复位视角</button>' +
      "</div></div>" +
      "</div>" +
      "</div>" +
      '<div class="ck-panel">' + rightPanel() + "</div>" +
      "</div>" +
      '<div class="ck-bottom">' +
      '<div class="ck-panel"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
      '<h3 style="color:#A8C7E8;margin:0;font-size:13px">' + icon("activity", 14) + "实时负荷动态曲线</h3>" +
      '<span class="ck-live-tag' + (state.streamPaused ? " paused" : "") + '" id="ck-stream-tag"><i></i><span id="ck-live-load">' + E.kw(curLoad()) + " kW</span></span>" +
      '<span style="margin-left:auto;font-size:11px;color:#5E7A9E">实时流 · 2.5s 刷新（≤5s）</span>' +
      '<button type="button" class="ck-mini-btn' + (state.streamPaused ? "" : " on") + '" id="btn-stream">' + (state.streamPaused ? "继续推送" : "暂停推送") + "</button>" +
      "</div>" +
      '<div class="chart-box" id="ck-cv"></div></div>' +
      '<div class="ck-panel"><div style="display:flex;align-items:center;gap:8px">' +
      '<h3>' + icon("bell", 14) + "实时告警</h3>" +
      '<span class="ck-live-tag" style="margin-left:auto"><i></i>滚动播报 · 悬停暂停</span>' +
      "</div>" +
      '<div class="ck-alarm-viewport ck-alarm-list" id="ck-alarms"></div></div>' +
      "</div>";

    bind();
    initGauges();
    drawCurve();
    drawAlarms();
    startClock();
    startLiveTelemetry();
    if (window.THREE) initThree(); else drawFallback();
  }

  /* 多层全息科技仪表盘（外圈脉冲刻环 + 渐变发光主弧 + 精密刻度 + 指针 + 状态标签） */
  function gaugeOption(value, max, decimals, unit, colorStart, colorEnd, statusText) {
    return {
      series: [
        {
          type: "gauge", min: 0, max: max, radius: "98%", center: ["50%", "57%"],
          startAngle: 215, endAngle: -35,
          axisLine: { lineStyle: { width: 2, color: [[1, "rgba(56,189,248,0.22)"]] } },
          axisTick: { show: true, splitNumber: 4, length: 4, distance: 3, lineStyle: { color: "rgba(125,162,198,0.38)", width: 1 } },
          splitLine: { show: true, length: 7, distance: 3, lineStyle: { color: "rgba(56,189,248,0.5)", width: 1.5 } },
          axisLabel: { show: false }, pointer: { show: false }, detail: { show: false },
          data: [],
        },
        {
          type: "gauge", min: 0, max: max, radius: "84%", center: ["50%", "57%"],
          startAngle: 215, endAngle: -35,
          progress: {
            show: true, width: 11, roundCap: true,
            itemStyle: {
              color: { type: "linear", x: 0, y: 1, x2: 1, y2: 0, colorStops: [{ offset: 0, color: colorStart }, { offset: 1, color: colorEnd }] },
              shadowBlur: 14, shadowColor: colorEnd,
            },
          },
          axisLine: { roundCap: true, lineStyle: { width: 11, color: [[1, "rgba(22,48,78,0.85)"]] } },
          axisTick: { show: false }, splitLine: { show: false },
          axisLabel: { distance: 14, color: "#5E7A9E", fontSize: 9, fontFamily: "JetBrains Mono, monospace", formatter: function (v) { return v === 0 || v === max ? v : ""; } },
          pointer: { show: true, length: "46%", width: 3.5, offsetCenter: [0, "-18%"], itemStyle: { color: colorEnd, shadowBlur: 8, shadowColor: colorEnd } },
          anchor: { show: true, size: 7, showAbove: true, itemStyle: { color: "#0B1B30", borderColor: colorEnd, borderWidth: 2 } },
          title: { offsetCenter: [0, "42%"], fontSize: 10.5, color: "#67E8F9", backgroundColor: "rgba(6,182,212,0.12)", borderColor: "rgba(34,211,238,0.28)", borderWidth: 1, borderRadius: 99, padding: [2, 8] },
          detail: {
            valueAnimation: true, offsetCenter: [0, "14%"],
            fontSize: 21, fontFamily: "JetBrains Mono, monospace", fontWeight: 700,
            color: "#F0FDFA", textShadowBlur: 10, textShadowColor: colorEnd,
            formatter: function (v) { return v.toFixed(decimals) + unit; },
          },
          data: [{ value: value, name: statusText || "达标" }],
        },
      ],
    };
  }

  function leftPanel() {
    var loss = state.view === "network" ? netLoss() : LOSS[state.line];
    var tkwh = todayKwh();
    var lossKwh = Math.round(tkwh * loss.loss_rate / 100);
    var capKw = state.view === "network"
      ? M.lineEnergyProfile.reduce(function (s, p) { return s + p.capacity_kw; }, 0)
      : (PROFILE[state.line] ? PROFILE[state.line].capacity_kw : 50000);
    var loadRatio = capKw ? (curLoad() / capKw * 100).toFixed(1) : "0.0";
    var tracShare = state.view === "network"
      ? "55.6%"
      : ((PROFILE[state.line] ? PROFILE[state.line].sys_shares[0].share * 100 : 55).toFixed(1) + "%");

    // 实时分域能耗 Top4（取今日 domainDaily）
    var domMap = {};
    M.domainDaily.forEach(function (r) {
      if (r.date !== "2026-11-27") return;
      if (state.view !== "network" && r.line_id !== state.line) return;
      domMap[r.domain_code] = (domMap[r.domain_code] || 0) + r.kwh;
    });
    var domList = M.energyDomains.map(function (d) {
      return { name: d.name, color: d.color, kwh: domMap[d.code] || 0 };
    }).sort(function (a, b) { return b.kwh - a.kwh; }).slice(0, 4);
    var domMax = domList.length && domList[0].kwh ? domList[0].kwh : 1;

    var domBarsHtml = domList.map(function (d) {
      var pct = tkwh ? (d.kwh / tkwh * 100).toFixed(1) : "0.0";
      var w = Math.max(8, (d.kwh / domMax) * 100).toFixed(1);
      return '<div class="ck-bar-row">' +
        '<div class="ck-bar-meta"><span>' + esc(d.name) + '</span><span class="val">' + E.kwh(d.kwh) + " · " + pct + "%</span></div>" +
        '<div class="ck-bar-track"><div class="ck-bar-fill" style="width:' + w + "%;background:linear-gradient(90deg," + d.color + ',#38BDF8)"></div></div></div>';
    }).join("");

    return (
      '<div class="ck-panel-head"><h3>' + icon("gauge", 14) + '核心损耗指标</h3><span class="ck-tag">' + (state.view === "network" ? "全网 3 线" : LINE[state.line].line_name) + "</span></div>" +
      '<div class="ck-gauge-row">' +
      '<div class="ck-gauge-card">' +
      '<div class="ck-gc-head"><span>线损率</span><span class="ck-tip">' + E.tip("线损率", "线损率=(总进线电量−分系统计量电量合计)÷总进线电量", "分线 2.9%/3.4%/3.1%") + '</span><span class="ck-gc-delta">同比 -0.18%</span></div>' +
      '<div class="ck-gauge-box" id="g-line"></div>' +
      '<div class="ck-gc-foot"><div class="m-cell"><span class="m-k">红线标准</span><span class="m-v">≤ 3.50%</span></div><div class="m-cell"><span class="m-k">今日损耗</span><span class="m-v">' + E.kwh(lossKwh) + " kWh</span></div></div>" +
      "</div>" +
      '<div class="ck-gauge-card">' +
      '<div class="ck-gc-head"><span>牵引网损耗率</span><span class="ck-tip">' + E.tip("牵引网损耗率", "牵引网损耗率=牵引网损耗电量÷牵引供电输入电量", "按牵引变电所分区") + '</span><span class="ck-gc-delta cyan">回馈 +22.4%</span></div>' +
      '<div class="ck-gauge-box" id="g-trac"></div>' +
      '<div class="ck-gc-foot"><div class="m-cell"><span class="m-k">牵引占比</span><span class="m-v">' + tracShare + '</span></div><div class="m-cell"><span class="m-k">牵变所状态</span><span class="m-v" style="color:#4ADE80">6/6 正常</span></div></div>' +
      "</div>" +
      "</div>" +
      '<div class="ck-sub-block">' +
      '<div class="ck-sub-title">' + icon("git-branch", 12) + "分域用能结构<small>今日实时 Top4</small></div>" +
      domBarsHtml +
      "</div>" +
      '<div class="ck-kpi">' +
      '<div class="kk"><div class="k-l">' + icon("zap", 12) + "今日能耗</div><div class='k-v' id='kv-today'>" + E.kwh(tkwh) + '</div><div class="k-s">峰32 平42 谷26%</div></div>' +
      '<div class="kk"><div class="k-l">' + icon("activity", 12) + "实时负荷</div><div class='k-v' id='kv-load'>" + E.kw(curLoad()) + '</div><div class="k-s">负载率 ' + loadRatio + "%</div></div>" +
      "</div>"
    );
  }

  function rightPanel() {
    var carb = state.view === "network" ? netCarbon() : lineCarbon();
    var rt = M.stationRealtime.filter(function (x) { return x.station_id === state.station; })[0];
    var cm = state.view === "network"
      ? M.carbonMonthly.filter(function (r) { return r.month === "2026-11"; })
      : M.carbonMonthly.filter(function (r) { return r.line_id === state.line && r.month === "2026-11"; });
    var om = state.view === "network"
      ? M.operMetrics.filter(function (r) { return r.month === "2026-11"; })
      : M.operMetrics.filter(function (r) { return r.line_id === state.line && r.month === "2026-11"; });
    var totC = cm.reduce(function (s, r) { return s + r.tco2e; }, 0);
    var totKm = om.reduce(function (s, r) { return s + r.train_km_wan; }, 0);
    var intKm = totKm ? (totC / totKm).toFixed(1) : "—";
    var savedT = (M.savingKpi.reduce(function (s, k) { return s + (state.view === "network" || k.line_id === state.line ? k.saving_yoy_kwh : 0); }, 0) * 0.5703 / 1000).toFixed(0);

    var saveBarsHtml = M.savingKpi.map(function (k, idx) {
      var w = Math.min(100, (k.saving_rate / 10) * 100).toFixed(1);
      var col = ["#10B981", "#38BDF8", "#F59E0B"][idx] || "#10B981";
      var activeTag = state.view !== "network" && k.line_id === state.line ? " · 当前" : "";
      return '<div class="ck-bar-row">' +
        '<div class="ck-bar-meta"><span>' + esc(LINE[k.line_id].line_name + activeTag) + '</span><span class="val">' + k.saving_rate.toFixed(1) + "% · " + E.kwh(k.saving_yoy_kwh) + "</span></div>" +
        '<div class="ck-bar-track"><div class="ck-bar-fill" style="width:' + w + "%;background:linear-gradient(90deg," + col + ',#4ADE80)"></div></div></div>';
    }).join("");

    return (
      '<div class="ck-panel-head"><h3>' + icon("leaf", 14) + '碳与能效指标</h3><span class="ck-tag">0.5703 t/MWh</span></div>' +
      '<div class="ck-gauge-row">' +
      '<div class="ck-gauge-card">' +
      '<div class="ck-gc-head"><span>碳强度(客流)</span><span class="ck-tip">' + E.tip("碳强度（客流口径）", "碳强度=碳排放量÷客运量", "排放因子 0.5703 tCO₂/MWh") + '</span><span class="ck-gc-delta">同比 -6.8%</span></div>' +
      '<div class="ck-gauge-box" id="g-carbon"></div>' +
      '<div class="ck-gc-foot"><div class="m-cell"><span class="m-k">里程口径</span><span class="m-v">' + intKm + ' t/万km</span></div><div class="m-cell"><span class="m-k">年度减碳</span><span class="m-v" style="color:#4ADE80">' + savedT + " tCO₂</span></div></div>" +
      "</div>" +
      '<div class="ck-gauge-card">' +
      '<div class="ck-gc-head"><span>环控能效 COP</span><span class="ck-tip">' + E.tip("冷源 COP", "COP=制冷量÷输入功率", "典型车站冷水机组实时值") + '</span><span class="ck-gc-delta cyan">冷机 ' + (rt ? rt.chiller_load_pct : 72) + "%</span></div>" +
      '<div class="ck-gauge-box" id="g-cop"></div>' +
      '<div class="ck-gc-foot"><div class="m-cell"><span class="m-k">站厅 CO₂</span><span class="m-v">' + (rt ? rt.co2_ppm : 680) + ' ppm</span></div><div class="m-cell"><span class="m-k">相对湿度</span><span class="m-v">' + (rt ? rt.rh : 54) + "%</span></div></div>" +
      "</div>" +
      "</div>" +
      '<div class="ck-sub-block">' +
      '<div class="ck-sub-title">' + icon("trending-down", 12) + "各线节能达成<small>年度同比节能率</small></div>" +
      saveBarsHtml +
      "</div>" +
      '<div class="ck-kpi">' +
      '<div class="kk"><div class="k-l">' + icon("leaf", 12) + "碳排放量</div><div class='k-v' id='kv-carbon'>" + carb.total.toFixed(0) + ' t</div><div class="k-s">本月累计 · 误差≤3%</div></div>' +
      '<div class="kk"><div class="k-l">' + icon("thermometer", 12) + "站厅温度</div><div class='k-v' id='kv-temp'>" + stationTemp() + ' ℃</div><div class="k-s">舒适区间 24–26℃</div></div>' +
      "</div>"
    );
  }

  function initGauges() {
    var loss = state.view === "network" ? netLoss() : LOSS[state.line];
    var carb = state.view === "network" ? netCarbon() : lineCarbon();
    var cop = stationCop();
    var g1 = $("#g-line"); if (g1) gaugeCharts.line = E.chart(g1, gaugeOption(loss.loss_rate, 5, 2, "%", "#059669", "#4ADE80", loss.loss_rate <= 3.5 ? "达标 · 优" : "关注"));
    var g2 = $("#g-trac"); if (g2) gaugeCharts.trac = E.chart(g2, gaugeOption(loss.traction_loss_rate, 3, 2, "%", "#0284C7", "#22D3EE", loss.traction_loss_rate <= 2.0 ? "高效运行" : "偏高"));
    var g3 = $("#g-carbon"); if (g3) gaugeCharts.carbon = E.chart(g3, gaugeOption(carb.intRid, 5, 2, "", "#10B981", "#34D399", "低碳 · 达标"));
    var g4 = $("#g-cop"); if (g4) gaugeCharts.cop = E.chart(g4, gaugeOption(cop, 7, 1, "", "#0EA5E9", "#67E8F9", cop >= 4.5 ? "一级能效" : "二级能效"));
  }

  function netLoss() {
    var l = 0, w = 0, tr = 0, tw = 0;
    M.lines.forEach(function (x) { var p = PROFILE[x.line_id]; l += p.daily_kwh * LOSS[x.line_id].loss_rate; w += p.daily_kwh; });
    M.lines.forEach(function (x) { var te = PROFILE[x.line_id].daily_kwh * PROFILE[x.line_id].sys_shares[0].share; tr += te * LOSS[x.line_id].traction_loss_rate; tw += te; });
    return { loss_rate: +(l / w).toFixed(2), traction_loss_rate: +(tr / tw).toFixed(2) };
  }
  function todayKwh() {
    if (state.view === "network") return M.energyDaily.filter(function (r) { return r.date === "2026-11-27"; }).reduce(function (s, r) { return s + r.total_kwh; }, 0);
    return M.energyDaily.filter(function (r) { return r.line_id === state.line && r.date === "2026-11-27"; }).reduce(function (s, r) { return s + r.total_kwh; }, 0);
  }
  function curLoad() {
    if (state.view === "network") {
      var byT = {};
      M.loadCurve.forEach(function (p) { byT[p.time] = (byT[p.time] || 0) + p.load_kw; });
      var ks = Object.keys(byT); return byT[ks[ks.length - 1]] || 0;
    }
    var c = M.loadCurve.filter(function (p) { return p.line_id === state.line; });
    return c.length ? c[c.length - 1].load_kw : 0;
  }
  function netCarbon() {
    var cm = M.carbonMonthly.filter(function (r) { return r.month === "2026-11"; });
    var om = M.operMetrics.filter(function (r) { return r.month === "2026-11"; });
    var total = cm.reduce(function (s, r) { return s + r.tco2e; }, 0);
    var rid = om.reduce(function (s, r) { return s + r.ridership_wan; }, 0);
    return { total: total, intRid: rid ? +(total / rid).toFixed(2) : 0 };
  }
  function lineCarbon() {
    var cm = M.carbonMonthly.filter(function (r) { return r.line_id === state.line && r.month === "2026-11"; });
    var om = M.operMetrics.filter(function (r) { return r.line_id === state.line && r.month === "2026-11"; });
    var total = cm[0] ? cm[0].tco2e : 0, rid = om[0] ? om[0].ridership_wan : 0;
    return { total: total, intRid: rid ? +(total / rid).toFixed(2) : 0 };
  }
  function stationTemp() {
    var s = M.stationRealtime.filter(function (x) { return x.station_id === state.station; })[0];
    return s ? s.temp_c : "—";
  }
  function stationCop() {
    var s = M.stationRealtime.filter(function (x) { return x.station_id === state.station; })[0];
    return s ? s.cop : 4.5;
  }
  function tractionKw() {
    var c = M.loadCurve.filter(function (p) { return p.line_id === state.line; });
    return c.length ? c[c.length - 1].traction_kw : 0;
  }

  /* ==================== 三维地铁数字孪生（three.js） ==================== */
  function initThree() {
    var holder = $("#ck-scene");
    var loading = $("#ck-loading");
    if (loading) loading.style.display = "none";
    if (!holder || three.renderer) return;

    var W = holder.clientWidth || 640;
    var H = holder.clientHeight || 440;

    three.scene = new THREE.Scene();
    three.scene.fog = new THREE.FogExp2(0x06101e, 0.0155);
    three.camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 140);

    three.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    three.renderer.setSize(W, H);
    three.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    three.renderer.outputEncoding = THREE.sRGBEncoding;
    holder.insertBefore(three.renderer.domElement, holder.firstChild);

    // 多层次科技照明（环境光 + 主方向光 + 冷青背光 + 站台暖绿补光）
    three.scene.add(new THREE.AmbientLight(0x88b0d8, 0.95));
    var dir = new THREE.DirectionalLight(0xeef8ff, 1.25);
    dir.position.set(16, 28, 18);
    three.scene.add(dir);
    var rim = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rim.position.set(-18, 12, -16);
    three.scene.add(rim);
    var ptStation = new THREE.PointLight(0x34d399, 1.35, 24);
    ptStation.position.set(0, 3.6, 0);
    three.scene.add(ptStation);
    var ptSub = new THREE.PointLight(0xf59e0b, 1.1, 14);
    ptSub.position.set(-13.2, 3.0, 0);
    three.scene.add(ptSub);
    var ptHvac = new THREE.PointLight(0x22d3ee, 1.1, 14);
    ptHvac.position.set(13.2, 3.0, 0);
    three.scene.add(ptHvac);

    three.group = new THREE.Group();
    three.scene.add(three.group);

    var accentHex = LINE_COLOR_HEX[state.line] || "#10B981";
    buildCyberBase(accentHex);
    buildTracksAndCatenary();
    buildShieldTunnels();
    buildMetroStation(accentHex);
    buildMetroEntrances(accentHex);
    buildEnergySubsystems();
    buildMetroTrains(accentHex);
    buildEnergyFlowPulses();
    if (state.view === "network") buildNetworkRibbons();
    addSceneLabels(accentHex);

    three.t0 = performance.now();

    var dom = three.renderer.domElement;
    dom.addEventListener("pointerdown", function (e) {
      three.down = [e.clientX, e.clientY];
      three.dragging = true;
      three.autoRotate = false;
      var btn = $("#btn-autorot");
      if (btn) btn.classList.remove("on");
    });
    dom.addEventListener("wheel", function (e) {
      e.preventDefault();
      three.dist = Math.max(12, Math.min(38, three.dist + e.deltaY * 0.015));
    }, { passive: false });
    dom.addEventListener("dblclick", function () {
      applyViewPreset(state.view);
    });

    if (!three.listenersBound) {
      three.listenersBound = true;
      window.addEventListener("pointermove", function (e) {
        if (!three.dragging || !three.down) return;
        three.yaw -= (e.clientX - three.down[0]) * 0.0065;
        three.pitch = Math.max(0.14, Math.min(1.25, three.pitch + (e.clientY - three.down[1]) * 0.0045));
        three.down = [e.clientX, e.clientY];
      });
      window.addEventListener("pointerup", function () { three.dragging = false; three.down = null; });
      window.addEventListener("resize", function () {
        var h = $("#ck-scene");
        if (!three.renderer || !three.camera || !h || !h.clientWidth || !h.clientHeight) return;
        three.camera.aspect = h.clientWidth / h.clientHeight;
        three.camera.updateProjectionMatrix();
        three.renderer.setSize(h.clientWidth, h.clientHeight);
      });
    }

    function loop(now) {
      if (!three.renderer || !three.scene || !three.camera) return;
      three.rafId = requestAnimationFrame(loop);
      var dt = Math.min(0.05, ((now || performance.now()) - three.t0) / 1000);
      three.t0 = now || performance.now();
      var elapsed = (now || performance.now()) * 0.001;

      if (three.autoRotate) three.yaw += 0.0022;

      // 列车双线动画：匀速进站 -> 站台停靠 -> 加速出站
      three.trains.forEach(function (tr) {
        tr.phase = (tr.phase + dt * tr.speed) % 1;
        // 0..0.38 进站, 0.38..0.52 站台停靠, 0.52..1.0 出站循环
        var p = tr.phase;
        var x;
        if (p < 0.38) {
          var u = p / 0.38;
          var easeOut = 1 - Math.pow(1 - u, 2.2);
          x = -26 + easeOut * 26;
        } else if (p < 0.52) {
          x = 0;
        } else {
          var u2 = (p - 0.52) / 0.48;
          var easeIn = Math.pow(u2, 1.8);
          x = easeIn * 26;
        }
        tr.group.position.x = x * tr.dir;
      });

      // 冷却塔风机高速旋转
      three.fans.forEach(function (f) { f.rotation.y += dt * 7.5; });

      // 能源流光点沿接触网与管路流动
      three.pulses.forEach(function (pl) {
        pl.t = (pl.t + dt * pl.speed) % 1;
        var u = pl.t;
        pl.mesh.position.set(
          pl.from[0] + (pl.to[0] - pl.from[0]) * u,
          pl.from[1] + (pl.to[1] - pl.from[1]) * u,
          pl.from[2] + (pl.to[2] - pl.from[2]) * u
        );
        var s = 0.75 + 0.35 * Math.sin(elapsed * 5 + pl.offset);
        pl.mesh.scale.set(s, s, s);
      });

      // 底部全息能量环缓慢呼吸
      three.radarRings.forEach(function (rg, i) {
        rg.rotation.z = elapsed * (i % 2 === 0 ? 0.12 : -0.09);
        var sc = 1 + 0.018 * Math.sin(elapsed * 1.8 + i);
        rg.scale.set(sc, sc, 1);
      });

      var r = three.dist;
      three.camera.position.set(
        r * Math.sin(three.yaw) * Math.cos(three.pitch),
        r * Math.sin(three.pitch) + three.targetY,
        r * Math.cos(three.yaw) * Math.cos(three.pitch)
      );
      three.camera.lookAt(0, three.targetY, 0);
      three.renderer.render(three.scene, three.camera);
    }
    loop(performance.now());
  }

  /* 辅助：带边缘发光线框的几何体 */
  function addBox(parent, w, h, d, x, y, z, opts) {
    opts = opts || {};
    var geo = new THREE.BoxGeometry(w, h, d);
    var mat = new THREE.MeshStandardMaterial({
      color: opts.color != null ? opts.color : 0x162b46,
      roughness: opts.roughness != null ? opts.roughness : 0.45,
      metalness: opts.metalness != null ? opts.metalness : 0.3,
      transparent: !!opts.opacity && opts.opacity < 1,
      opacity: opts.opacity != null ? opts.opacity : 1,
      depthWrite: opts.depthWrite != null ? opts.depthWrite : !(opts.opacity && opts.opacity < 0.6),
    });
    if (opts.emissive) {
      mat.emissive = new THREE.Color(opts.emissive);
      mat.emissiveIntensity = opts.emissiveIntensity != null ? opts.emissiveIntensity : 0.45;
    }
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    parent.add(mesh);

    if (opts.edgeColor) {
      var eGeo = new THREE.EdgesGeometry(geo);
      var eMat = new THREE.LineBasicMaterial({
        color: opts.edgeColor,
        transparent: true,
        opacity: opts.edgeOpacity != null ? opts.edgeOpacity : 0.55,
      });
      mesh.add(new THREE.LineSegments(eGeo, eMat));
    }
    return mesh;
  }

  /* 1. 全息底座网格与雷达环 */
  function buildCyberBase(accentHex) {
    var g = three.group;
    var grid = new THREE.GridHelper(64, 32, 0x1e4e6e, 0x0f2740);
    grid.position.y = 0;
    g.add(grid);

    // 底部双层全息同心能源环
    [13.8, 17.5].forEach(function (radius, idx) {
      var ringGeo = new THREE.RingGeometry(radius - 0.08, radius, 64);
      var ringMat = new THREE.MeshBasicMaterial({
        color: idx === 0 ? accentHex : 0x22d3ee,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: idx === 0 ? 0.32 : 0.16,
      });
      var ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03 + idx * 0.01;
      g.add(ring);
      three.radarRings.push(ring);
    });
  }

  /* 2. 双线钢轨、轨枕与 1500V 刚性接触网 */
  function buildTracksAndCatenary() {
    var g = three.group;
    var trackZ = [-4.1, 4.1];
    var railMat = new THREE.MeshStandardMaterial({ color: 0xb8d4ee, metalness: 0.85, roughness: 0.25, emissive: 0x1e3a5f, emissiveIntensity: 0.25 });
    var sleeperMat = new THREE.MeshStandardMaterial({ color: 0x1c2e46, roughness: 0.8 });
    var catMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85 });
    var wireBracketMat = new THREE.MeshStandardMaterial({ color: 0x476585, metalness: 0.6, roughness: 0.4 });

    trackZ.forEach(function (tz) {
      // 道床底板
      addBox(g, 56, 0.18, 2.3, 0, 0.12, tz, { color: 0x0e1d33, roughness: 0.9 });
      // 两条平行钢轨
      [-0.58, 0.58].forEach(function (dz) {
        var rail = new THREE.Mesh(new THREE.BoxGeometry(56, 0.12, 0.1), railMat);
        rail.position.set(0, 0.32, tz + dz);
        g.add(rail);
      });
      // 轨枕阵列
      for (var sx = -26.5; sx <= 26.5; sx += 1.45) {
        var sl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 1.75), sleeperMat);
        sl.position.set(sx, 0.23, tz);
        g.add(sl);
      }
      // 顶部 1500V 牵引接触网（发光琥珀色）
      var cat = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 56, 8), catMat);
      cat.rotation.z = Math.PI / 2;
      cat.position.set(0, 3.45, tz);
      g.add(cat);

      // 接触网吊柱
      for (var cx = -24; cx <= 24; cx += 6) {
        var br = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.08), wireBracketMat);
        br.position.set(cx, 3.72, tz);
        g.add(br);
      }
    });
  }

  /* 3. 双线盾构区间隧道（半透明管壁 + 发光管片环肋） */
  function buildShieldTunnels() {
    var g = three.group;
    var shellMat = new THREE.MeshStandardMaterial({
      color: 0x164e78,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.14,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    var ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
    var portalMat = new THREE.MeshStandardMaterial({ color: 0x1d3b5e, emissive: 0x0ea5e9, emissiveIntensity: 0.28, metalness: 0.4, roughness: 0.5 });

    [-4.1, 4.1].forEach(function (tz) {
      [-18.6, 18.6].forEach(function (cx) {
        // 半透明盾构管壳（上半圆+侧壁拱形）
        var cyl = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 18.2, 24, 1, true, -Math.PI * 0.12, Math.PI * 1.24), shellMat);
        cyl.rotation.z = Math.PI / 2;
        cyl.position.set(cx, 1.85, tz);
        g.add(cyl);
      });
      // 隧道盾构管片环肋（左右区间）
      for (var rx = -26.8; rx <= -10.2; rx += 2.6) addTunnelRing(g, rx, tz, ringMat);
      for (var rx2 = 10.2; rx2 <= 26.8; rx2 += 2.6) addTunnelRing(g, rx2, tz, ringMat);
      // 站台两端隧道洞门框
      [-9.55, 9.55].forEach(function (px) {
        var portal = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.16, 10, 28, Math.PI * 1.16), portalMat);
        portal.rotation.y = Math.PI / 2;
        portal.rotation.z = -Math.PI * 0.08;
        portal.position.set(px, 1.85, tz);
        g.add(portal);
      });
    });
  }

  function addTunnelRing(parent, x, z, mat) {
    var ring = new THREE.Mesh(new THREE.TorusGeometry(2.36, 0.055, 6, 26, Math.PI * 1.18), mat);
    ring.rotation.y = Math.PI / 2;
    ring.rotation.z = -Math.PI * 0.09;
    ring.position.set(x, 1.85, z);
    parent.add(ring);
  }

  /* 4. 地铁双层剖切车站（B2 岛式站台 + 屏蔽门 + 电扶梯 + B1 站厅 + 闸机） */
  function buildMetroStation(accentHex) {
    var g = three.group;
    var st = M.stations.filter(function (s) { return s.station_id === state.station; })[0];
    var stName = st ? st.name : "示范车站";

    // B2 车站大底板
    addBox(g, 19.2, 0.28, 12.6, 0, 0.14, 0, { color: 0x102238, edgeColor: 0x1e4e6e, edgeOpacity: 0.45 });

    // B2 中央岛式站台（位于上下行轨道之间）
    addBox(g, 18.6, 0.96, 5.1, 0, 0.72, 0, { color: 0x1b3452, edgeColor: 0x38bdf8, edgeOpacity: 0.45, roughness: 0.55 });
    // 站台防滑安全黄线（两侧）
    [-2.35, 2.35].forEach(function (sz) {
      addBox(g, 18.2, 0.03, 0.16, 0, 1.22, sz, { color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.7 });
    });

    // B2 全高透明屏蔽门 PSD（两侧，共 8 组滑动门框架 + 顶部状态灯带）
    [-2.52, 2.52].forEach(function (pz) {
      // 玻璃门体
      addBox(g, 17.8, 1.85, 0.08, 0, 2.15, pz, {
        color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.18,
        opacity: 0.24, edgeColor: 0x34d399, edgeOpacity: 0.65,
      });
      // 屏蔽门顶梁（带线路色发光条）
      addBox(g, 18.0, 0.18, 0.16, 0, 3.12, pz, {
        color: 0x1e3a5f, emissive: accentHex, emissiveIntensity: 0.75,
      });
      // 竖向门框立柱
      for (var dx = -8.6; dx <= 8.6; dx += 2.15) {
        addBox(g, 0.09, 1.9, 0.14, dx, 2.15, pz, { color: 0x6495b8, metalness: 0.7, roughness: 0.3 });
      }
    });

    // B2 站台立柱（带线路色发光装饰环）
    [-6.5, -2.2, 2.2, 6.5].forEach(function (cx) {
      addBox(g, 0.42, 2.85, 0.42, cx, 2.62, 0, { color: 0x264466, edgeColor: 0x38bdf8, edgeOpacity: 0.4 });
      addBox(g, 0.48, 0.18, 0.48, cx, 3.35, 0, { color: accentHex, emissive: accentHex, emissiveIntensity: 0.9 });
    });

    // 站台吊挂电子站名牌（面向两侧轨道）
    var signTex = makeSignTexture(LINE[state.line].line_name + " · " + stName, accentHex);
    [-1.4, 1.4].forEach(function (sz) {
      var signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.62), signMat);
      sign.position.set(0, 3.6, sz);
      if (sz < 0) sign.rotation.y = Math.PI;
      g.add(sign);
    });

    // 连接 B2 站台 → B1 站厅 的两部斜向电扶梯
    [-4.3, 4.3].forEach(function (ex, idx) {
      var dir = idx === 0 ? 1 : -1;
      // 扶梯桁架
      addBox(g, 3.6, 0.24, 1.05, ex, 2.65, 0, {
        color: 0x284768, edgeColor: 0x34d399, edgeOpacity: 0.7,
        rz: dir * 0.54,
      });
      // 发光扶梯踏板灯带
      addBox(g, 3.4, 0.06, 0.72, ex, 2.78, 0, {
        color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.85,
        rz: dir * 0.54,
      });
    });

    // B1 站厅层中板（半透明建筑剖切玻璃 + 发光结构线框）
    addBox(g, 19.2, 0.22, 12.2, 0, 4.08, 0, {
      color: 0x163250, opacity: 0.42, edgeColor: 0x38bdf8, edgeOpacity: 0.6,
    });

    // B1 站厅两侧玻璃幕墙外壳（透视剖切感）
    [-6.05, 6.05].forEach(function (wz) {
      addBox(g, 19.2, 2.2, 0.1, 0, 5.2, wz, {
        color: 0x1a3d5e, opacity: 0.14, edgeColor: 0x38bdf8, edgeOpacity: 0.45,
      });
    });

    // B1 站厅 AFC 进出站闸机阵列（东西两侧）
    [-7.4, 7.4].forEach(function (gx) {
      for (var gz = -2.4; gz <= 2.4; gz += 1.2) {
        addBox(g, 0.9, 0.55, 0.18, gx, 4.46, gz, {
          color: 0x224869, emissive: 0x22d3ee, emissiveIntensity: 0.45,
        });
      }
    });

    // B1 站厅照明 LED 灯带（顶板下方）
    [-2.8, 0, 2.8].forEach(function (lz) {
      addBox(g, 17.0, 0.07, 0.14, 0, 6.18, lz, { color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.9 });
    });

    // B1 顶板结构框架（半透明玻璃顶盖，清晰透视站厅）
    addBox(g, 19.4, 0.18, 12.4, 0, 6.32, 0, {
      color: 0x16314c, opacity: 0.28, edgeColor: accentHex, edgeOpacity: 0.72,
    });
  }

  /* 5. 地面玻璃雨棚地铁出入口（A口 / B口 + 发光 M 徽标柱） */
  function buildMetroEntrances(accentHex) {
    var g = three.group;
    var configs = [
      { x: -6.2, z: -4.2, code: "A" },
      { x: 6.2, z: 4.2, code: "B" },
    ];
    configs.forEach(function (c) {
      // 出入口玻璃罩
      addBox(g, 3.6, 1.5, 2.2, c.x, 7.15, c.z, {
        color: 0x1e4d6b, opacity: 0.36, edgeColor: 0x38bdf8, edgeOpacity: 0.75,
      });
      // 现代斜坡金属雨棚顶
      addBox(g, 4.1, 0.14, 2.6, c.x, 8.05, c.z, {
        color: 0x2b4e70, emissive: accentHex, emissiveIntensity: 0.35,
        edgeColor: accentHex, edgeOpacity: 0.9, rx: c.z < 0 ? -0.14 : 0.14,
      });
      // 发光地铁立柱标志牌
      addBox(g, 0.28, 2.1, 0.65, c.x + (c.x < 0 ? -2.25 : 2.25), 7.45, c.z, {
        color: 0x0f253c, emissive: accentHex, emissiveIntensity: 0.7,
        edgeColor: 0x4ade80, edgeOpacity: 0.85,
      });
    });
  }

  /* 6. 两侧核心能源机房（牵引变电所 + 环控冷水机房/旋转冷却塔） */
  function buildEnergySubsystems() {
    var g = three.group;
    var hlSys = state.view === "system";

    // --- 左侧：牵引变电所 (x = -13.4, z = 0) ---
    addBox(g, 4.4, 2.6, 3.6, -13.4, 1.45, 0, {
      color: 0x261d14, opacity: hlSys ? 0.38 : 0.24,
      edgeColor: 0xf59e0b, edgeOpacity: hlSys ? 0.95 : 0.6,
    });
    // 3 台整流变压器发光核心
    [-1.1, 0, 1.1].forEach(function (tz) {
      addBox(g, 1.4, 1.35, 0.72, -13.4, 0.95, tz, {
        color: 0x78350f, emissive: 0xf59e0b, emissiveIntensity: hlSys ? 0.95 : 0.65,
        edgeColor: 0xfbbf24, edgeOpacity: 0.85,
      });
    });
    // 变电所馈线母排连接至上下行接触网
    [-4.1, 4.1].forEach(function (tz) {
      addBox(g, 0.14, 0.14, Math.abs(tz), -13.4, 3.45, tz * 0.5, {
        color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.9,
      });
    });

    // --- 右侧：环控冷水机房与冷却塔 (x = +13.4, z = 0) ---
    addBox(g, 4.4, 2.6, 3.6, 13.4, 1.45, 0, {
      color: 0x0d2638, opacity: hlSys ? 0.38 : 0.24,
      edgeColor: 0x22d3ee, edgeOpacity: hlSys ? 0.95 : 0.6,
    });
    // 两台离心冷水机组圆柱体
    [-0.85, 0.85].forEach(function (cz) {
      var chill = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 2.8, 16),
        new THREE.MeshStandardMaterial({ color: 0x0e7490, emissive: 0x22d3ee, emissiveIntensity: hlSys ? 0.8 : 0.5, metalness: 0.5, roughness: 0.35 })
      );
      chill.rotation.z = Math.PI / 2;
      chill.position.set(13.4, 0.95, cz);
      g.add(chill);
    });
    // 顶部两台旋转冷却风机
    [-0.9, 0.9].forEach(function (fz) {
      var shroud = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.82, 0.55, 20, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x164e63, emissive: 0x06b6d4, emissiveIntensity: 0.35, side: THREE.DoubleSide })
      );
      shroud.position.set(13.4, 3.05, fz);
      g.add(shroud);

      var fanGroup = new THREE.Group();
      fanGroup.position.set(13.4, 3.12, fz);
      var bladeMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
      for (var b = 0; b < 4; b++) {
        var blade = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.04, 0.16), bladeMat);
        blade.rotation.y = (b * Math.PI) / 4;
        fanGroup.add(blade);
      }
      g.add(fanGroup);
      three.fans.push(fanGroup);
    });
    // 冷冻水供回水管通入站厅层
    [-0.6, 0.6].forEach(function (pz) {
      var pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 4.2, 10),
        new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.75 })
      );
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(11.3, 2.4, pz);
      g.add(pipe);
    });
  }

  /* 7. 双线 4 节编组流线型地铁列车（带车灯/车窗/线路涂装/受电弓） */
  function buildMetroTrains(accentHex) {
    var configs = [
      { z: -4.1, dir: 1, phase: 0.24, speed: 0.075 },
      { z: 4.1, dir: -1, phase: 0.74, speed: 0.068 },
    ];
    configs.forEach(function (cfg) {
      var tg = new THREE.Group();
      tg.position.set(0, 0.42, cfg.z);

      var bodyMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.45, roughness: 0.25, emissive: 0x1e3a5f, emissiveIntensity: 0.2 });
      var roofMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.35 });
      var stripeMat = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.85 });
      var winMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
      var headLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
      var tailLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      var bogieMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

      var carLen = 2.75, gap = 0.16, count = 4;
      var totalLen = count * carLen + (count - 1) * gap;
      var startX = -totalLen / 2 + carLen / 2;

      for (var i = 0; i < count; i++) {
        var cx = startX + i * (carLen + gap);
        // 车体
        var car = new THREE.Mesh(new THREE.BoxGeometry(carLen, 1.52, 1.48), bodyMat);
        car.position.set(cx, 1.02, 0);
        tg.add(car);
        // 车顶弧形罩 + 空调机组
        var roof = new THREE.Mesh(new THREE.BoxGeometry(carLen - 0.08, 0.18, 1.28), roofMat);
        roof.position.set(cx, 1.84, 0);
        tg.add(roof);
        var hvac = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.88), roofMat);
        hvac.position.set(cx, 1.98, 0);
        tg.add(hvac);
        // 转向架底盘
        var bogie = new THREE.Mesh(new THREE.BoxGeometry(carLen - 0.35, 0.26, 1.2), bogieMat);
        bogie.position.set(cx, 0.18, 0);
        tg.add(bogie);
        // 车身双侧线路涂装腰线
        [-0.75, 0.75].forEach(function (sz) {
          var stripe = new THREE.Mesh(new THREE.BoxGeometry(carLen + 0.01, 0.22, 0.03), stripeMat);
          stripe.position.set(cx, 0.78, sz);
          tg.add(stripe);
          // 发光车窗（每节车厢 4 扇）
          for (var w = -0.9; w <= 0.91; w += 0.6) {
            var win = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.03), winMat);
            win.position.set(cx + w, 1.26, sz);
            tg.add(win);
          }
        });
        // 第 2、3 节车顶受电弓（连接至接触网）
        if (i === 1 || i === 2) {
          var panto = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, 0.6), new THREE.MeshBasicMaterial({ color: 0xfbbf24, wireframe: true }));
          panto.position.set(cx, 2.48, 0);
          tg.add(panto);
        }
        // 车厢连接风挡
        if (i < count - 1) {
          var coupler = new THREE.Mesh(new THREE.BoxGeometry(gap + 0.06, 1.32, 1.18), bogieMat);
          coupler.position.set(cx + carLen / 2 + gap / 2, 0.98, 0);
          tg.add(coupler);
        }
      }

      // 前后流线型驾驶室车头 + 前照灯/尾灯
      var frontX = totalLen / 2 + 0.22;
      var rearX = -totalLen / 2 - 0.22;
      [[frontX, 1], [rearX, -1]].forEach(function (end) {
        var ex = end[0], sgn = end[1];
        var nose = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.38, 1.44), bodyMat);
        nose.position.set(ex, 0.96, 0);
        nose.rotation.z = -sgn * 0.16;
        tg.add(nose);
        // 驾驶室挡风玻璃
        var glass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 1.18), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
        glass.position.set(ex + sgn * 0.21, 1.26, 0);
        glass.rotation.z = -sgn * 0.16;
        tg.add(glass);
        // 车头灯（前进方向白灯，车尾红灯）
        var isFront = sgn === cfg.dir;
        var lMat = isFront ? headLightMat : tailLightMat;
        [-0.44, 0.44].forEach(function (lz) {
          var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), lMat);
          lamp.position.set(ex + sgn * 0.25, 0.72, lz);
          tg.add(lamp);
        });
      });

      three.group.add(tg);
      three.trains.push({ group: tg, dir: cfg.dir, phase: cfg.phase, speed: cfg.speed });
    });
  }

  /* 8. 沿牵引接触网与环控冷水管流动的能量脉冲光点 */
  function buildEnergyFlowPulses() {
    var g = three.group;
    var paths = [
      { from: [-13.4, 3.45, -4.1], to: [24, 3.45, -4.1], color: 0xfbbf24, count: 7, speed: 0.22 },
      { from: [-13.4, 3.45, 4.1], to: [24, 3.45, 4.1], color: 0xfbbf24, count: 7, speed: 0.20 },
      { from: [-13.4, 3.45, -4.1], to: [-26, 3.45, -4.1], color: 0xf59e0b, count: 4, speed: 0.26 },
      { from: [13.4, 2.4, -0.6], to: [7.5, 2.4, -0.6], color: 0x22d3ee, count: 4, speed: 0.45 },
      { from: [13.4, 2.4, 0.6], to: [7.5, 2.4, 0.6], color: 0x38bdf8, count: 4, speed: 0.42 },
      { from: [-8.5, 6.18, 0], to: [8.5, 6.18, 0], color: 0x4ade80, count: 5, speed: 0.28 },
    ];
    paths.forEach(function (pt) {
      var mat = new THREE.MeshBasicMaterial({ color: pt.color });
      var geo = new THREE.SphereGeometry(0.13, 8, 8);
      for (var i = 0; i < pt.count; i++) {
        var m = new THREE.Mesh(geo, mat);
        g.add(m);
        three.pulses.push({ mesh: m, from: pt.from, to: pt.to, t: i / pt.count, speed: pt.speed, offset: i * 1.3 });
      }
    });
  }

  /* 9. 线网视角附加：外围多条地铁线路全息能流光带 */
  function buildNetworkRibbons() {
    var g = three.group;
    var ribbons = [
      { z: -10.5, color: "#10B981" },
      { z: 10.5, color: "#38BDF8" },
      { z: 13.8, color: "#F59E0B" },
    ];
    ribbons.forEach(function (rb) {
      addBox(g, 52, 0.08, 0.22, 0, 0.14, rb.z, { color: rb.color, emissive: rb.color, emissiveIntensity: 0.85, opacity: 0.72 });
      [-16, 0, 16].forEach(function (sx) {
        var node = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, 0.28, 16),
          new THREE.MeshBasicMaterial({ color: rb.color, transparent: true, opacity: 0.8 })
        );
        node.position.set(sx, 0.22, rb.z);
        g.add(node);
      });
    });
  }

  /* 站台电子站牌纹理 */
  function makeSignTexture(text, accentHex) {
    var cv = document.createElement("canvas");
    cv.width = 512; cv.height = 96;
    var c = cv.getContext("2d");
    c.fillStyle = "#081426";
    c.fillRect(0, 0, 512, 96);
    c.fillStyle = accentHex;
    c.fillRect(0, 0, 512, 12);
    c.strokeStyle = accentHex;
    c.lineWidth = 4;
    c.strokeRect(2, 2, 508, 92);
    c.fillStyle = "#ECFEFF";
    c.font = "bold 38px 'Microsoft YaHei', sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 256, 56);
    var tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  /* 10. 带引导线的科技感三维悬浮标牌 */
  function addSceneLabels(accentHex) {
    three.sprites = [];
    var st = M.stations.filter(function (s) { return s.station_id === state.station; })[0];
    var rt = M.stationRealtime.filter(function (x) { return x.station_id === state.station; })[0];
    var mainTitle = state.view === "network" ? "全网能源态势 · " + E.kw(curLoad()) + " kW" :
      state.view === "line" ? LINE[state.line].line_name + " · " + E.kw(curLoad()) + " kW" :
      state.view === "station" ? (st.name + " · " + E.kw(curLoad()) + " kW") :
      "能源系统剖面 · 牵引 " + E.kw(tractionKw()) + " kW";
    var mainSub = rt ? "站厅 " + rt.temp_c + "℃ · COP " + rt.cop + " · CO₂ " + rt.co2_ppm + " ppm" : "";

    addCallout(mainTitle, mainSub, [0, 9.6, 0], [0, 6.4, 0], accentHex, 6.4, 1.55);
    addCallout("牵引变电所 · 1500V", "牵引负荷 " + E.kw(tractionKw()) + " kW", [-12.2, 5.5, 0], [-13.4, 2.8, 0], "#F59E0B", 4.6, 1.15);
    addCallout("环控冷水机房", "COP " + (rt ? rt.cop : "4.8") + " · 负荷 " + (rt ? rt.chiller_load_pct : 72) + "%", [12.2, 5.5, 0], [13.4, 3.3, 0], "#22D3EE", 4.6, 1.15);
  }

  function addCallout(title, sub, pos, anchor, borderHex, sw, sh) {
    // 引导线
    var lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(anchor[0], anchor[1], anchor[2]),
      new THREE.Vector3(pos[0], pos[1] - sh * 0.45, pos[2]),
    ]);
    var lineMat = new THREE.LineBasicMaterial({ color: borderHex, transparent: true, opacity: 0.72 });
    three.group.add(new THREE.Line(lineGeo, lineMat));

    // 锚点光球
    var dot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), new THREE.MeshBasicMaterial({ color: borderHex }));
    dot.position.set(anchor[0], anchor[1], anchor[2]);
    three.group.add(dot);

    // 高清 Canvas 标牌
    var cv = document.createElement("canvas");
    cv.width = 560; cv.height = 140;
    var c = cv.getContext("2d");
    c.fillStyle = "rgba(6, 18, 34, 0.88)";
    c.fillRect(4, 4, 552, 132);
    c.fillStyle = borderHex;
    c.fillRect(4, 4, 8, 132);
    c.strokeStyle = borderHex;
    c.lineWidth = 3;
    c.strokeRect(4, 4, 552, 132);
    c.fillStyle = "#F0FDFA";
    c.font = "bold 36px 'Microsoft YaHei', sans-serif";
    c.fillText(title, 28, 58);
    c.fillStyle = "#94B8D8";
    c.font = "27px 'Microsoft YaHei', sans-serif";
    c.fillText(sub, 28, 106);

    var tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.position.set(pos[0], pos[1], pos[2]);
    sp.scale.set(sw, sh, 1);
    three.group.add(sp);
    three.sprites.push(sp);
  }

  /* 离线回退 2.5D 地铁车站剖面 SVG */
  function drawFallback() {
    var fb = $("#ck-fallback");
    var loading = $("#ck-loading");
    if (!fb) return;
    if (loading) loading.style.display = "none";
    fb.style.display = "flex";
    var st = M.stations.filter(function (s) { return s.station_id === state.station; })[0];
    var rt = M.stationRealtime.filter(function (x) { return x.station_id === state.station; })[0];
    fb.innerHTML =
      '<div style="padding:20px;color:#9FB6D4;font-size:13px;text-align:center">' +
      '<svg width="560" height="310" viewBox="0 0 560 310" style="background:#0A182B;border-radius:10px;border:1px solid #1E3A5F">' +
      '<line x1="20" y1="245" x2="540" y2="245" stroke="#38BDF8" stroke-width="2" stroke-dasharray="6 4"/>' +
      '<rect x="110" y="160" width="340" height="82" fill="#132A45" stroke="#34D399" stroke-width="1.5"/>' +
      '<rect x="130" y="88" width="300" height="72" fill="#10233B" stroke="#38BDF8" stroke-width="1.5"/>' +
      '<rect x="30" y="182" width="76" height="58" fill="#2A1F14" stroke="#F59E0B"/>' +
      '<rect x="454" y="182" width="76" height="58" fill="#0E2A3A" stroke="#22D3EE"/>' +
      '<rect x="165" y="198" width="230" height="30" rx="6" fill="#DBEAFE" stroke="#10B981" stroke-width="2"/>' +
      '<text x="280" y="54" text-anchor="middle" fill="#4ADE80" font-size="16" font-weight="bold">' + esc(st.name) + " · 双层车站剖面（2.5D 回退）</text>" +
      '<text x="280" y="130" text-anchor="middle" fill="#D7E3F4" font-size="13">B1 站厅层 · 实时负荷 ' + E.kw(curLoad()) + " kW</text>" +
      '<text x="280" y="218" text-anchor="middle" fill="#064E3B" font-size="12" font-weight="bold">B2 站台列车 · ' + (rt ? "温度 " + rt.temp_c + "℃ · COP " + rt.cop : "") + "</text>" +
      '<text x="68" y="216" text-anchor="middle" fill="#FBBF24" font-size="11">牵引变电所</text>' +
      '<text x="492" y="216" text-anchor="middle" fill="#67E8F9" font-size="11">环控机房</text>' +
      "</svg>" +
      '<p style="color:#5E7A9E;margin-top:8px">三维引擎（three.js）离线或加载失败，已降级为 2.5D 车站剖面图</p></div>';
  }

  function drawCurve() {
    var el = $("#ck-cv");
    if (!el) return;
    var labels, totalData, tracData, threshold;
    if (state.view === "network") {
      var byT = {}, byTr = {};
      M.loadCurve.forEach(function (p) {
        byT[p.time] = (byT[p.time] || 0) + p.load_kw;
        byTr[p.time] = (byTr[p.time] || 0) + p.traction_kw;
      });
      labels = M.loadCurve.filter(function (p) { return p.line_id === "01"; }).map(function (p) { return p.time; });
      totalData = labels.map(function (t) { return byT[t] || 0; });
      tracData = labels.map(function (t) { return byTr[t] || 0; });
      threshold = M.lineEnergyProfile.reduce(function (s, p) { return s + p.peak_kw; }, 0);
    } else {
      var c = M.loadCurve.filter(function (p) { return p.line_id === state.line; });
      labels = c.map(function (p) { return p.time; });
      totalData = c.map(function (p) { return p.load_kw; });
      tracData = c.map(function (p) { return p.traction_kw; });
      threshold = PROFILE[state.line] ? PROFILE[state.line].peak_kw : 48000;
    }

    // 取最近 48 个点作为动态流窗口，保留平滑滚动趋势
    var win = 48;
    streamBuf.labels = labels.slice(-win);
    streamBuf.total = totalData.slice(-win);
    streamBuf.traction = tracData.slice(-win);
    streamBuf.threshold = threshold;
    streamBuf.tick = 0;

    var lastIdx = streamBuf.labels.length - 1;
    liveChart = E.chart(el, {
      animationDuration: 550,
      animationDurationUpdate: 480,
      tooltip: { trigger: "axis", valueFormatter: function (v) { return E.kw(v) + " kW"; }, textStyle: { color: "#E2F8F5", fontSize: 12 }, backgroundColor: "rgba(7,22,38,0.94)", borderColor: "rgba(56,189,248,0.35)" },
      legend: { right: 8, top: 0, textStyle: { color: "#9FB6D4", fontSize: 11 }, data: ["总实时负荷", "牵引供电负荷"] },
      grid: { left: 56, right: 18, top: 28, bottom: 26 },
      xAxis: { type: "category", data: streamBuf.labels, boundaryGap: false, axisLabel: { color: "#6E91B8", fontSize: 10.5, fontFamily: "JetBrains Mono, monospace", hideOverlap: true }, axisLine: { lineStyle: { color: "#1E3A5F" } } },
      yAxis: { type: "value", name: "kW", nameTextStyle: { color: "#5E7A9E", fontSize: 10.5 }, axisLabel: { color: "#6E91B8", fontFamily: "JetBrains Mono, monospace", formatter: E.kwh }, splitLine: { lineStyle: { color: "rgba(30,58,95,0.55)", type: "dashed" } } },
      dataZoom: [{ type: "inside" }],
      series: [
        {
          name: "总实时负荷", type: "line", data: streamBuf.total, smooth: true, symbol: "none",
          lineStyle: { color: "#4ADE80", width: 2.4, shadowBlur: 10, shadowColor: "rgba(74,222,128,0.45)" },
          areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "rgba(74,222,128,0.32)" }, { offset: 0.75, color: "rgba(6,182,212,0.08)" }, { offset: 1, color: "rgba(6,182,212,0)" }] } },
          markLine: { silent: true, symbol: "none", lineStyle: { color: "#F59E0B", type: "dashed", width: 1.2 }, label: { formatter: "越限阈值", position: "insideEndTop", color: "#FBBF24", fontSize: 10.5 }, data: [{ yAxis: threshold }] },
        },
        {
          name: "牵引供电负荷", type: "line", data: streamBuf.traction, smooth: true, symbol: "none",
          lineStyle: { color: "#F59E0B", width: 1.6, type: "dashed" },
        },
        {
          name: "实时锚点", type: "effectScatter", coordinateSystem: "cartesian2d",
          rippleEffect: { brushType: "stroke", scale: 3.4, period: 2.6 },
          symbolSize: 8, itemStyle: { color: "#4ADE80", shadowBlur: 12, shadowColor: "#4ADE80" },
          tooltip: { show: false },
          data: [[streamBuf.labels[lastIdx], streamBuf.total[lastIdx]]],
        },
      ],
    });
  }

  /* 2.5s 实时遥测流推送：负荷曲线动态左推 + 末端脉冲 + 四周仪表盘微幅联动 */
  function startLiveTelemetry() {
    if (liveTimer != null) clearInterval(liveTimer);
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    liveTimer = setInterval(function () {
      if (state.streamPaused || !liveChart || liveChart.isDisposed()) return;
      streamBuf.tick += 1;

      var now = new Date();
      var pad2 = function (n) { return n < 10 ? "0" + n : "" + n; };
      var ts = pad2(now.getHours()) + ":" + pad2(now.getMinutes()) + ":" + pad2(now.getSeconds());

      var prev = streamBuf.total[streamBuf.total.length - 1] || curLoad();
      var base = curLoad() || prev;
      var wave = Math.sin(streamBuf.tick * 0.72) * 0.045 + Math.cos(streamBuf.tick * 1.35) * 0.025 + (Math.random() - 0.48) * 0.03;
      var nextTotal = Math.max(Math.round(base * 0.65), Math.round(prev * 0.55 + base * 0.45 * (1 + wave)));
      var nextTrac = Math.round(nextTotal * (0.56 + 0.04 * Math.sin(streamBuf.tick * 0.55)));

      streamBuf.labels.shift(); streamBuf.labels.push(ts);
      streamBuf.total.shift(); streamBuf.total.push(nextTotal);
      streamBuf.traction.shift(); streamBuf.traction.push(nextTrac);

      liveChart.setOption({
        xAxis: { data: streamBuf.labels },
        series: [
          { data: streamBuf.total },
          { data: streamBuf.traction },
          { data: [[ts, nextTotal]] },
        ],
      });

      // 同步刷新实时负荷读数与微幅波动仪表盘
      var liveTag = $("#ck-live-load");
      if (liveTag) liveTag.textContent = E.kw(nextTotal) + " kW";
      var kvLoad = $("#kv-load");
      if (kvLoad) kvLoad.textContent = E.kw(nextTotal);

      var loss = state.view === "network" ? netLoss() : LOSS[state.line];
      var carb = state.view === "network" ? netCarbon() : lineCarbon();
      var cop = stationCop();
      var j = Math.sin(streamBuf.tick * 0.9);
      if (gaugeCharts.line && !gaugeCharts.line.isDisposed()) {
        gaugeCharts.line.setOption({ series: [{}, { data: [{ value: +(loss.loss_rate + j * 0.04).toFixed(2), name: loss.loss_rate <= 3.5 ? "达标 · 优" : "关注" }] }] });
      }
      if (gaugeCharts.trac && !gaugeCharts.trac.isDisposed()) {
        gaugeCharts.trac.setOption({ series: [{}, { data: [{ value: +(loss.traction_loss_rate - j * 0.03).toFixed(2), name: loss.traction_loss_rate <= 2.0 ? "高效运行" : "偏高" }] }] });
      }
      if (gaugeCharts.carbon && !gaugeCharts.carbon.isDisposed()) {
        gaugeCharts.carbon.setOption({ series: [{}, { data: [{ value: +(carb.intRid + j * 0.03).toFixed(2), name: "低碳 · 达标" }] }] });
      }
      if (gaugeCharts.cop && !gaugeCharts.cop.isDisposed()) {
        gaugeCharts.cop.setOption({ series: [{}, { data: [{ value: +(cop + j * 0.1).toFixed(1), name: cop >= 4.5 ? "一级能效" : "二级能效" }] }] });
      }
    }, 2500);
  }

  /* 实时告警无缝循环纵向滚动（双份轨道 + 悬停自动暂停 + 点击跳预警中心） */
  function drawAlarms() {
    var box = $("#ck-alarms");
    if (!box) return;
    var list = M.energyAlarms.filter(function (a) { return a.status === "活动中"; });
    if (list.length < 6) list = M.energyAlarms.slice(0, 10);
    var itemsHtml = list.map(function (a) {
      var cls = a.level === "紧急" ? "badge-alarm" : a.level === "重要" ? "badge-warning" : "badge-neutral";
      var rowCls = a.level === "紧急" ? "al" : "al imp";
      var ic = a.level === "紧急" ? "octagon-alert" : a.level === "重要" ? "alert-triangle" : "info";
      var tm = a.start_time ? a.start_time.slice(11, 16) : "";
      return '<div class="' + rowCls + '" data-alarm="' + esc(a.event_id) + '">' +
        '<span class="badge ' + cls + '">' + icon(ic, 11) + esc(a.level) + "</span>" +
        '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(a.content) + '">' + esc(a.content) + "</span>" +
        '<span class="al-meta">' + esc(a.line_id) + "号线 · " + esc(tm) + "</span></div>";
    }).join("");
    box.innerHTML = '<div class="ck-alarm-track" id="ck-alarm-track">' + itemsHtml + itemsHtml + "</div>";
    box.querySelectorAll("[data-alarm]").forEach(function (el) {
      el.addEventListener("click", function () { location.href = "alarm-center.html"; });
    });
  }

  function startClock() {
    if (clockTimer != null) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
    var el = $("#ck-clock");
    if (!el) return;
    function tick() {
      var target = $("#ck-clock");
      if (target) target.textContent = new Date().toLocaleString("zh-CN", { hour12: false });
    }
    tick();
    clockTimer = setInterval(tick, 1000);
  }

  function bind() {
    document.querySelectorAll(".ck-view-switch button[data-view]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.view = b.dataset.view;
        applyViewPreset(state.view);
        EUI.disposeAll();
        render();
      });
    });
    var lsel = $("#ck-line");
    if (lsel) lsel.addEventListener("change", function () {
      state.line = lsel.value;
      var st = M.stations.filter(function (s) { return s.line_id === state.line; })[0];
      if (st) state.station = st.station_id;
      EUI.disposeAll();
      render();
    });
    var ssel = $("#ck-station");
    if (ssel) ssel.addEventListener("change", function () {
      state.station = ssel.value;
      EUI.disposeAll();
      render();
    });
    var btnAuto = $("#btn-autorot");
    if (btnAuto) btnAuto.addEventListener("click", function () {
      three.autoRotate = !three.autoRotate;
      btnAuto.classList.toggle("on", three.autoRotate);
    });
    var btnReset = $("#btn-resetcam");
    if (btnReset) btnReset.addEventListener("click", function () {
      applyViewPreset(state.view);
    });
    var btnStream = $("#btn-stream");
    if (btnStream) btnStream.addEventListener("click", function () {
      state.streamPaused = !state.streamPaused;
      btnStream.textContent = state.streamPaused ? "继续推送" : "暂停推送";
      btnStream.classList.toggle("on", !state.streamPaused);
      var tag = $("#ck-stream-tag");
      if (tag) tag.classList.toggle("paused", state.streamPaused);
      var track = $("#ck-alarm-track");
      if (track) track.classList.toggle("paused", state.streamPaused);
    });
  }

  APP.renderShell({ active: "energy-cockpit", title: "能源驾驶舱" });
  render();
  document.addEventListener("app:levelchange", function () {
    if (APP.state.level === "line") location.href = "line-energy.html";
    else { EUI.disposeAll(); render(); }
  });
})();
