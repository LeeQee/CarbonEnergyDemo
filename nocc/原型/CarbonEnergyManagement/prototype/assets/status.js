/* 页面：表计管理 · 运行状态监控（meter-status.html）
   依据 pages/meter-management.md 页面 4 规格 */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var mp = APP.maps();
  var LINE = mp.LINE, LOC = mp.LOC;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var EVT_META = {
    "离线": { icon: "unplug", cls: "badge-offline" },
    "电压异常": { icon: "zap", cls: "badge-alarm" },
    "电流过载": { icon: "trending-up", cls: "badge-alarm" },
    "功率因数越限": { icon: "activity", cls: "badge-warning" },
    "相序错误": { icon: "arrow-left-right", cls: "badge-warning" },
    "电量不足": { icon: "power", cls: "badge-alarm" },
  };
  var LVL_CLS = { "紧急": "badge-alarm", "重要": "badge-warning", "一般": "badge-neutral" };

  var state = {
    filter: "all",
    selected: null,
    paused: false,
    window: 192,
    hover: -1,
    timer: null,
  };

  /* ---------- 数据范围 ---------- */
  function scopeMeters() {
    var list = M.meters.slice();
    if (APP.state.level === "line") list = list.filter(function (m) { return m.line_id === APP.state.line; });
    return list;
  }
  function meterById(id) {
    for (var i = 0; i < M.meters.length; i++) if (M.meters[i].meter_id === id) return M.meters[i];
    return null;
  }
  function activeFaultEvents(m) {
    return M.statusEvents.filter(function (e) {
      return e.meter_id === m.meter_id && e.status === "活动中" && e.event_type !== "离线";
    });
  }
  function activeOfflineEvent(m) {
    return M.statusEvents.filter(function (e) {
      return e.meter_id === m.meter_id && e.status === "活动中" && e.event_type === "离线";
    })[0] || null;
  }

  function listRows() {
    var rows = scopeMeters().map(function (m) {
      var faults = activeFaultEvents(m);
      var offline = activeOfflineEvent(m) || m.online_status === "离线";
      return {
        m: m,
        offline: offline,
        faults: faults,
        powerBad: m.power_status !== "正常",
      };
    });
    if (state.filter === "online") rows = rows.filter(function (r) { return !r.offline; });
    if (state.filter === "offline") rows = rows.filter(function (r) { return r.offline; });
    if (state.filter === "fault") rows = rows.filter(function (r) { return r.faults.length > 0 || r.powerBad; });
    return rows;
  }

  function kpis() {
    var sc = scopeMeters();
    var total = sc.length;
    var online = sc.filter(function (m) { return m.online_status === "在线"; }).length;
    var offline = total - online;
    var ids = {};
    sc.forEach(function (m) { ids[m.meter_id] = 1; });
    var workEvts = M.statusEvents.filter(function (e) {
      return ids[e.meter_id] && e.status === "活动中" && e.event_type !== "离线";
    });
    var faults = workEvts.length;
    var urgent = workEvts.filter(function (e) { return e.level === "紧急"; }).length;
    var power = sc.filter(function (m) { return m.power_status !== "正常"; }).length;
    return { total: total, online: online, offline: offline, faults: faults, urgent: urgent, power: power };
  }

  /* ---------- 曲线数据 ---------- */
  var seriesCache = {};
  function baseSeries(m) {
    if (seriesCache[m.meter_id]) return seriesCache[m.meter_id];
    var raw = M.readingsDetail && M.readingsDetail[m.meter_id];
    var s;
    if (raw && raw.length) {
      s = raw.map(function (p) { return [p[0], p[1]]; });
    } else {
      var seed = 7;
      for (var i = 0; i < m.meter_id.length; i++) seed = (seed * 31 + m.meter_id.charCodeAt(i)) >>> 0;
      var rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      var t0 = new Date("2026-11-25T00:00:00+08:00").getTime();
      var v = 30 + rnd() * 50;
      s = [];
      for (var j = 0; j < 192; j++) {
        v = v + (rnd() - 0.5) * 5 + Math.sin(j / 9) * 1.8;
        if (v < 4) v = 4;
        s.push([new Date(t0 + j * 15 * 60000).toISOString(), Math.round(v * 100) / 100]);
      }
    }
    seriesCache[m.meter_id] = s;
    return s;
  }
  var thCache = {};
  function thresholdFor(m) {
    if (thCache[m.meter_id] !== undefined) return thCache[m.meter_id];
    var s = baseSeries(m);
    var cut = Math.max(24, Math.floor(s.length * 0.6));
    var mx = 0;
    for (var i = 0; i < cut; i++) if (s[i][1] > mx) mx = s[i][1];
    thCache[m.meter_id] = Math.round(mx * 0.85 * 100) / 100;
    return thCache[m.meter_id];
  }
  function offlineGapPoints(m) {
    if (m.online_status !== "离线" || !m.offline_duration) return 0;
    return Math.max(4, Math.min(24, Math.round(m.offline_duration / 15)));
  }
  function unitFor(m) {
    if (m.system_code === "TR" || m.system_code === "HV" || m.system_code === "PL" || m.system_code === "WE" || m.system_code === "LS") return "kWh";
    if (m.system_code === "PQ") return "V";
    return "kWh";
  }

  /* ---------- 画布 ---------- */
  function fmtVal(v) {
    if (v >= 1000) return (v / 1000).toFixed(1) + "k";
    return String(Math.round(v * 10) / 10);
  }
  function fmtClock(ts) {
    var d = new Date(ts);
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function draw() {
    var canvas = $("#curve-canvas");
    if (!canvas) return;
    var wrap = $("#curve-wrap");
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr; canvas.height = h * dpr;
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var m = curMeter();
    var s = baseSeries(m);
    var win = Math.min(state.window, s.length);
    var pts = s.slice(-win);
    if (pts.length < 2) return;

    var pad = { l: 46, r: 14, t: 10, b: 26 };
    var iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    var vals = pts.map(function (p) { return p[1]; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var th = thresholdFor(m);
    if (th > hi) hi = th;
    var span = hi - lo || 1;
    lo -= span * 0.1; hi += span * 0.1;
    var X = function (i) { return pad.l + i * iw / (pts.length - 1); };
    var Y = function (v) { return pad.t + (hi - v) * ih / (hi - lo); };

    /* 越限预警带 + 阈值线 */
    var thY = Y(th);
    if (thY > pad.t) {
      ctx.fillStyle = "#FFF3CD";
      ctx.fillRect(pad.l, pad.t, iw, thY - pad.t);
      ctx.strokeStyle = "#F59E0B";
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.l, thY); ctx.lineTo(pad.l + iw, thY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#B45309";
      ctx.font = "10px sans-serif";
      ctx.fillText("越限预警线 " + fmtVal(th), pad.l + 4, thY - 4);
    }

    /* 网格 + Y 轴刻度 */
    ctx.strokeStyle = "#EAF7F0";
    ctx.fillStyle = "#94A3B8";
    ctx.font = "10px 'JetBrains Mono', monospace";
    ctx.lineWidth = 1;
    for (var gi = 0; gi <= 4; gi++) {
      var gv = lo + (hi - lo) * gi / 4;
      var gy = Y(gv);
      ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(pad.l + iw, gy); ctx.stroke();
      ctx.fillText(fmtVal(gv), 6, gy + 3);
    }

    /* 离线「数据缺失」区间 */
    var offN = offlineGapPoints(m);
    if (offN > 0) {
      var x0 = X(Math.max(0, pts.length - offN));
      var wd = pad.l + iw - x0;
      ctx.fillStyle = "rgba(148,163,184,0.20)";
      ctx.fillRect(x0, pad.t, wd, ih);
      ctx.strokeStyle = "#94A3B8";
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x0, pad.t); ctx.lineTo(x0, pad.t + ih); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#64748B";
      ctx.font = "600 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("数据缺失 · 离线 " + (m.offline_duration || 0) + " 分钟", x0 + wd / 2, pad.t + ih / 2);
      ctx.textAlign = "left";
    }

    /* 面积 + 曲线 */
    var grad = ctx.createLinearGradient(0, pad.t, 0, h - pad.b);
    grad.addColorStop(0, "rgba(5,150,105,0.26)");
    grad.addColorStop(1, "rgba(5,150,105,0.02)");
    ctx.beginPath();
    pts.forEach(function (p, i) {
      var px = X(i), py = Y(p[1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.lineTo(X(pts.length - 1), pad.t + ih);
    ctx.lineTo(X(0), pad.t + ih);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    pts.forEach(function (p, i) {
      var px = X(i), py = Y(p[1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = "#059669";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    /* 告警点 */
    pts.forEach(function (p, i) {
      if (p[1] > th) {
        ctx.beginPath();
        ctx.arc(X(i), Y(p[1]), 3, 0, Math.PI * 2);
        ctx.fillStyle = "#DC2626";
        ctx.fill();
      }
    });

    /* 悬停标记 */
    if (state.hover >= 0 && state.hover < pts.length) {
      var hx = X(state.hover), hy = Y(pts[state.hover][1]);
      ctx.strokeStyle = "rgba(15,118,110,0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, pad.t + ih); ctx.stroke();
      ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = "#0F766E"; ctx.lineWidth = 2; ctx.stroke();
    }

    /* X 轴时间刻度 */
    ctx.fillStyle = "#94A3B8";
    ctx.font = "10px 'JetBrains Mono', monospace";
    for (var xi = 0; xi <= 4; xi++) {
      var idx = Math.round((pts.length - 1) * xi / 4);
      ctx.fillText(fmtClock(pts[idx][0]), X(idx) - 14, h - 8);
    }
    if (wrap) wrap.dataset.ready = "1";
  }

  function curMeter() {
    return meterById(state.selected) || listRows()[0].m;
  }

  /* ---------- 流式模拟 ---------- */
  function tick() {
    if (state.paused) return;
    var m = curMeter();
    var s = baseSeries(m);
    var last = s[s.length - 1];
    var step = 2 + Math.random() * 2;
    var next = last[1] + (Math.random() - 0.5) * step;
    if (next < 1) next = 1;
    s.push([new Date(new Date(last[0]).getTime() + 15 * 60000).toISOString(), Math.round(next * 100) / 100]);
    if (s.length > 384) s.shift();
    draw();
  }

  /* ---------- 渲染 ---------- */
  function kpiHtml() {
    var k = kpis();
    var rate = k.total ? (k.online / k.total * 100) : 0;
    var ok = rate >= 99;
    var lv = APP.state.level;
    var lineLabel = lv === "line" ? LINE[APP.state.line].line_name : "全线路";
    var cards = [
      { cls: ok ? "normal" : "warning", label: "在线率（" + lineLabel + "）", value: rate.toFixed(1) + "<small>%</small>", sub: ok ? '<span class="txt-ok">达标（≥99%）</span>' : '<span class="txt-danger">未达标（＜99%）</span>', icon: "wifi" },
      { cls: "offline", label: "离线表计", value: k.offline + "<small>块</small>", sub: "占在线监测总量 " + k.total + " 块", icon: "unplug" },
      { cls: k.urgent > 0 ? "danger" : "warning", label: "工况告警", value: k.faults + "<small>项</small>", sub: "其中紧急 " + k.urgent + " 项 · 重要 " + (k.faults - k.urgent) + " 项", icon: "octagon-alert" },
      { cls: k.power > 0 ? "danger" : "normal", label: "电量异常", value: k.power + "<small>块</small>", sub: k.power > 0 ? "欠压 / 失电需派单处理" : "暂无欠压 / 失电表计", icon: "power" },
    ];
    return '<div class="kpi-grid k4">' + cards.map(function (c) {
      return (
        '<div class="kpi ' + c.cls + '"><div class="kpi-label">' + icon(c.icon, 14) + esc(c.label) + "</div>" +
        '<div class="kpi-body"><div class="kpi-value">' + c.value + '</div><div class="kpi-sub">' + c.sub + "</div></div></div>"
      );
    }).join("") + "</div>";
  }

  function listHtml() {
    var rows = listRows();
    var chips = [
      { k: "all", label: "全部" },
      { k: "online", label: "在线" },
      { k: "offline", label: "离线" },
      { k: "fault", label: "工况异常" },
    ];
    var rowsHtml = rows.map(function (r, i) {
      var m = r.m;
      var b = '<span class="badge ' + (r.offline ? "badge-offline" : "badge-normal") + '">' + icon(r.offline ? "unplug" : "wifi", 12) + (r.offline ? "离线 " + (m.offline_duration || "—") + "min" : "在线") + "</span>";
      var p = m.power_status === "正常"
        ? ""
        : '<span class="badge badge-alarm">' + icon("power", 12) + esc(m.power_status) + "</span>";
      var f = r.faults.map(function (e) {
        return '<span class="badge ' + EVT_META[e.event_type].cls + '">' + icon(EVT_META[e.event_type].icon, 12) + esc(e.event_type) + "</span>";
      }).join("");
      var sub = m.online_status === "在线"
        ? "心跳 " + fmtClock(m.last_heartbeat) + " · 采集 " + m.collect_interval + "s"
        : "最后心跳 " + fmtClock(m.last_heartbeat);
      return (
        '<div class="status-row' + (m.meter_id === state.selected ? " active" : "") + '" data-id="' + esc(m.meter_id) + '" role="option" aria-selected="' + (m.meter_id === state.selected ? "true" : "false") + '">' +
        '<div class="sr-main"><div class="sr-name">' + esc(m.meter_name) + '</div><div class="sr-sub">' + esc(m.meter_id) + " · " + esc(sub) + "</div></div>" +
        '<div class="sr-badges">' + b + p + f + "</div></div>"
      );
    }).join("");
    return (
      '<div class="card status-list">' +
      '<div class="section-head"><h3>' + icon("list-checks", 15) + "状态列表</h3>" +
      '<span class="muted">' + rows.length + " / " + scopeMeters().length + " 块</span></div>" +
      '<div class="list-filter">' + chips.map(function (c) {
        return '<button type="button" class="chip-toggle' + (state.filter === c.k ? " on" : "") + '" data-f="' + c.k + '">' + esc(c.label) + "</button>";
      }).join("") + "</div>" +
      '<div class="list-scroll" id="status-scroll" tabindex="0" role="listbox" aria-label="表计状态列表">' + (rowsHtml || '<p class="muted" style="padding:12px">无匹配表计</p>') + "</div></div>"
    );
  }

  function curveHtml() {
    var m = curMeter();
    var s = baseSeries(m);
    var cur = s[s.length - 1][1];
    var unit = unitFor(m);
    return (
      '<div class="card curve-panel"><div class="section-head"><h3>' + icon("activity", 15) + "实时运行曲线</h3>" +
      '<span class="muted">15 分钟粒度 · 流式刷新</span></div>' +
      '<div class="curve-head"><div><div class="cur-val" id="cur-val">' + fmtVal(cur) + '<small style="font-size:12px;font-weight:400;color:var(--color-muted-foreground)"> ' + unit + "</small></div>" +
      '<div class="cur-sub">' + esc(m.meter_id) + " · " + esc(m.meter_name) + " · 采集周期 " + m.collect_interval + "s · 倍率 " + m.multiplier + "</div></div>" +
      '<div class="curve-toolbar">' +
      '<button type="button" class="btn btn-ghost btn-sm" id="btn-pause" title="暂停/继续">' + icon("pause", 13) + "暂停</button>" +
      '<button type="button" class="btn btn-ghost btn-sm" id="btn-zoom-in" title="放大时间窗">' + icon("plus", 13) + "</button>" +
      '<button type="button" class="btn btn-ghost btn-sm" id="btn-zoom-out" title="缩小时间窗">' + icon("minus", 13) + "</button>" +
      '<button type="button" class="btn btn-ghost btn-sm" id="btn-reset" title="复位">' + icon("undo-2", 13) + "复位</button>" +
      "</div></div>" +
      '<div class="curve-canvas-wrap" id="curve-wrap"><canvas id="curve-canvas"></canvas><div class="curve-tip" id="curve-tip" style="display:none"></div></div>' +
      '<div class="curve-legend">' +
      '<span class="lg"><span class="sw" style="background:#059669"></span>实时值</span>' +
      '<span class="lg"><span class="sw" style="background:#FFF3CD;border:1px solid #F59E0B"></span>越限预警带</span>' +
      '<span class="lg"><span class="sw" style="background:#DC2626;border-radius:50%;width:8px;height:8px"></span>越限告警点</span>' +
      '<span class="lg"><span class="sw" style="background:rgba(148,163,184,0.3)"></span>离线数据缺失</span>' +
      "</div></div>"
    );
  }

  function evtHtml() {
    var sc = scopeMeters();
    var ids = {};
    sc.forEach(function (m) { ids[m.meter_id] = 1; });
    var list = M.statusEvents.filter(function (e) { return ids[e.meter_id]; });
    list.sort(function (a, b) {
      var aa = a.status === "活动中" ? 0 : 1;
      var bb = b.status === "活动中" ? 0 : 1;
      if (aa !== bb) return aa - bb;
      return new Date(b.start_time) - new Date(a.start_time);
    });
    var rows = list.map(function (e) {
      var m = meterById(e.meter_id);
      var meta = EVT_META[e.event_type] || { icon: "info", cls: "badge-neutral" };
      var dur;
      if (e.status === "活动中") {
        var min = Math.max(1, Math.round((Date.now() - new Date(e.start_time)) / 60000));
        dur = min < 60 ? min + " 分钟" : Math.floor(min / 60) + " 小时 " + (min % 60) + " 分";
      } else if (e.end_time) {
        var d2 = Math.round((new Date(e.end_time) - new Date(e.start_time)) / 60000);
        dur = d2 < 60 ? d2 + " 分钟" : Math.floor(d2 / 60) + " 小时 " + (d2 % 60) + " 分";
      } else dur = "—";
      var st = e.status === "活动中"
        ? '<span class="badge badge-alarm">' + icon("activity", 12) + "活动中</span>"
        : '<span class="badge badge-neutral">' + icon("check-circle", 12) + esc(e.status) + "</span>";
      var act = e.status === "活动中"
        ? '<button type="button" class="btn btn-primary btn-sm" data-act="handle" data-eid="' + esc(e.event_id) + '">' + icon("check-circle", 13) + "确认处理</button>" +
          '<button type="button" class="btn btn-ghost btn-sm" data-act="ignore" data-eid="' + esc(e.event_id) + '">忽略</button>'
        : '<span class="muted">已归档</span>';
      return (
        "<tr" + (e.status === "活动中" ? ' class="evt-active"' : "") + ">" +
        '<td><span class="badge ' + LVL_CLS[e.level] + '">' + esc(e.level) + "</span></td>" +
        '<td class="mono">' + esc(fmtDT(e.start_time)) + "</td>" +
        '<td><a class="meter-link" href="meter-detail.html?id=' + encodeURIComponent(e.meter_id) + '#status">' + esc(e.meter_id) + "</a><span class='sub-line'>" + esc(m.meter_name) + "</span></td>" +
        '<td><span class="badge ' + meta.cls + '">' + icon(meta.icon, 12) + esc(e.event_type) + "</span></td>" +
        '<td class="mono">' + esc(dur) + "</td>" +
        "<td>" + st + "</td>" +
        '<td><div class="cell-actions">' + act + "</div></td></tr>"
      );
    }).join("");
    return (
      '<div class="card"><div class="section-head"><h3>' + icon("octagon-alert", 15) + "告警事件流</h3>" +
      '<span class="muted">活动中置顶 · 按时间倒序</span></div>' +
      '<div class="table-wrap"><table class="table">' +
      "<thead><tr><th>等级</th><th>发生时间</th><th>表计</th><th>事件类型</th><th>持续时间</th><th>状态</th><th>操作</th></tr></thead>" +
      "<tbody>" + (rows || '<tr><td colspan="7" class="muted">暂无告警事件</td></tr>') + "</tbody></table></div></div>"
    );
  }

  function fmtDT(iso) {
    var d = new Date(iso);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function render() {
    var content = $("#page-content");
    var lv = APP.state.level;
    var lineLabel = lv === "line" ? LINE[APP.state.line].line_name : "线网";
    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">运行状态监控</h1>' +
      '<span class="level-badge ' + (lv === "network" ? "network" : "line") + '">' + icon("activity", 13) + "实时监控 · " + esc(lineLabel) + "</span></div>" +
      kpiHtml() +
      '<div class="status-layout">' + listHtml() + curveHtml() + "</div>" +
      evtHtml();
    bind();
    requestAnimationFrame(draw);
  }

  /* ---------- 事件 ---------- */
  function selectMeter(id) {
    if (state.selected === id) return;
    state.selected = id;
    var wrap = $("#curve-wrap");
    if (wrap) { wrap.style.opacity = "0.15"; setTimeout(function () { wrap.style.opacity = ""; }, 180); }
    state.hover = -1;
    $$(".status-row").forEach(function (r) {
      r.classList.toggle("active", r.dataset.id === id);
      r.setAttribute("aria-selected", r.dataset.id === id ? "true" : "false");
    });
    var m = curMeter();
    var s = baseSeries(m);
    var v = s[s.length - 1][1];
    var cv = $("#cur-val");
    if (cv) cv.innerHTML = fmtVal(v) + '<small style="font-size:12px;font-weight:400;color:var(--color-muted-foreground)"> ' + unitFor(m) + "</small>";
    var cs = $(".curve-head .cur-sub");
    if (cs) cs.textContent = m.meter_id + " · " + m.meter_name + " · 采集周期 " + m.collect_interval + "s · 倍率 " + m.multiplier;
    draw();
  }

  function bind() {
    $$(".chip-toggle").forEach(function (b) {
      b.addEventListener("click", function () {
        state.filter = b.dataset.f;
        state.selected = null;
        render();
      });
    });

    var scroll = $("#status-scroll");
    if (scroll) {
      scroll.addEventListener("click", function (e) {
        var row = e.target.closest(".status-row");
        if (row) selectMeter(row.dataset.id);
      });
      scroll.addEventListener("keydown", function (e) {
        var rows = $$(".status-row");
        if (!rows.length) return;
        var idx = rows.findIndex(function (r) { return r.dataset.id === state.selected; });
        if (e.key === "ArrowDown") { e.preventDefault(); idx = idx < 0 ? 0 : Math.min(rows.length - 1, idx + 1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); idx = idx < 0 ? 0 : Math.max(0, idx - 1); }
        else if (e.key === "Enter") { if (idx >= 0) { selectMeter(rows[idx].dataset.id); return; } }
        else return;
        selectMeter(rows[idx].dataset.id);
        var row = rows[idx];
        if (row.scrollIntoView) row.scrollIntoView({ block: "nearest" });
      });
    }

    var pauseBtn = $("#btn-pause");
    if (pauseBtn) {
      pauseBtn.addEventListener("click", function () {
        state.paused = !state.paused;
        pauseBtn.innerHTML = icon(state.paused ? "play" : "pause", 13) + (state.paused ? "继续" : "暂停");
      });
    }
    var zin = $("#btn-zoom-in");
    if (zin) zin.addEventListener("click", function () { state.window = state.window === 192 ? 96 : 48; draw(); });
    var zout = $("#btn-zoom-out");
    if (zout) zout.addEventListener("click", function () { state.window = state.window === 48 ? 96 : 192; draw(); });
    var rst = $("#btn-reset");
    if (rst) {
      rst.addEventListener("click", function () {
        state.window = 192;
        state.paused = false;
        if (pauseBtn) pauseBtn.innerHTML = icon("pause", 13) + "暂停";
        draw();
      });
    }

    var canvas = $("#curve-canvas");
    var tip = $("#curve-tip");
    if (canvas && tip) {
      canvas.addEventListener("mousemove", function (e) {
        var rect = canvas.getBoundingClientRect();
        var m = curMeter();
        var s = baseSeries(m);
        var win = Math.min(state.window, s.length);
        var pts = s.slice(-win);
        var pad = { l: 46, r: 14 };
        var iw = rect.width - pad.l - pad.r;
        var x = e.clientX - rect.left;
        if (x < pad.l || x > pad.l + iw || pts.length < 2) { tip.style.display = "none"; state.hover = -1; draw(); return; }
        var idx = Math.round((x - pad.l) / iw * (pts.length - 1));
        idx = Math.max(0, Math.min(pts.length - 1, idx));
        state.hover = idx;
        var p = pts[idx];
        var th = thresholdFor(m);
        var over = p[1] > th;
        tip.style.display = "";
        tip.innerHTML = "<strong>" + esc(fmtDT(p[0])) + "</strong> · " + fmtVal(p[1]) + " " + unitFor(m) + (over ? '<br><span style="color:#DC2626">' + icon("alert-triangle", 12) + " 越限（阈值 " + fmtVal(th) + "）</span>" : "");
        var tx = x + 12, ty = e.clientY - rect.top - 10;
        if (tx > rect.width - 150) tx = x - 150;
        if (ty < 8) ty = 8;
        tip.style.left = tx + "px";
        tip.style.top = ty + "px";
        draw();
      });
      canvas.addEventListener("mouseleave", function () {
        state.hover = -1;
        tip.style.display = "none";
        draw();
      });
    }

    $$('[data-act="handle"], [data-act="ignore"]').forEach(function (b) {
      b.addEventListener("click", function () {
        var evt = M.statusEvents.find(function (e) { return e.event_id === b.dataset.eid; });
        if (!evt) return;
        if (b.dataset.act === "ignore") {
          evt.ignored = true;
          APP.toast("事件已忽略（演示）：" + evt.event_id, "warn");
          render();
          return;
        }
        var m = meterById(evt.meter_id);
        var inpId = "hnd-name-" + Date.now();
        var noteId = "hnd-note-" + Date.now();
        APP.modal({
          title: "处理记录 · " + evt.event_id,
          icon: "wrench",
          iconKind: "warn",
          body:
            '<div class="kv-grid" style="margin-bottom:10px">' +
            '<div class="kv-item"><span class="kv-k">表计</span><span class="kv-v">' + esc(evt.meter_id) + " " + esc(m.meter_name) + "</span></div>" +
            '<div class="kv-item"><span class="kv-k">事件</span><span class="kv-v">' + esc(evt.event_type) + "（" + esc(evt.level) + "）</span></div>" +
            '<div class="kv-item"><span class="kv-k">开始时间</span><span class="kv-v mono">' + esc(fmtDT(evt.start_time)) + "</span></div></div>" +
            '<div class="form-row"><label class="f-label req" for="' + inpId + '">处理人</label>' +
            '<input class="input" id="' + inpId + '" placeholder="如：张工 / 值班长" style="width:100%"></div>' +
            '<div class="form-row"><label class="f-label req" for="' + noteId + '">处理备注</label>' +
            '<textarea class="input" id="' + noteId + '" rows="3" placeholder="处理过程、原因与结果…" style="width:100%;resize:vertical"></textarea></div>',
          actions:
            '<button class="btn btn-ghost" data-act="cancel">取消</button>' +
            '<button class="btn btn-primary" data-act="ok">' + icon("check-circle", 14) + "提交处理记录</button>",
          onReady: function (api) {
            api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
            api.el.querySelector('[data-act="ok"]').addEventListener("click", function () {
              var name = api.el.querySelector("#" + inpId).value.trim();
              var note = api.el.querySelector("#" + noteId).value.trim();
              if (!name || !note) { APP.toast("请填写处理人与处理备注", "warn"); return; }
              evt.status = "已处理";
              evt.end_time = new Date().toISOString();
              evt.handle_by = name;
              evt.handle_note = note;
              api.close();
              APP.toast("事件已处理并归档：" + evt.event_id, "success");
              render();
            });
          },
        });
      });
    });
  }

  /* ---------- 启动 ---------- */
  var preset = APP.qs("meter");
  var lvlRows = listRows();
  var presetOk = preset && lvlRows.some(function (r) { return r.m.meter_id === preset; });
  state.selected = presetOk ? preset : (lvlRows[0] ? lvlRows[0].m.meter_id : null);

  APP.renderShell({ active: "status", title: "运行状态监控" });
  render();
  state.timer = setInterval(tick, 2000);
  document.addEventListener("app:levelchange", function () {
    var rows = listRows();
    state.selected = rows[0] ? rows[0].m.meter_id : null;
    render();
  });
  window.addEventListener("resize", draw);
})();
