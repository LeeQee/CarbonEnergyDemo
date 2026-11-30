/* 页面：表计管理 · 数据质量看板（meter-quality.html）
   依据 pages/meter-management.md 页面 5 规格 */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var mp = APP.maps();
  var LINE = mp.LINE;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var TYPE_META = {
    "突变": { icon: "zap", cls: "badge-warning", color: "#F59E0B" },
    "负值": { icon: "trending-down", cls: "badge-violet", color: "#8B5CF6" },
    "空值": { icon: "unplug", cls: "badge-offline", color: "#64748B" },
    "满码": { icon: "gauge", cls: "badge-alarm", color: "#DC2626" },
  };
  var RED_LINE = 99.5;

  var state = { typeFilter: "", pendingOnly: false };

  /* ---------- 数据范围 ---------- */
  function scopeMeters() {
    var list = M.meters.slice();
    if (APP.state.level === "line") list = list.filter(function (m) { return m.line_id === APP.state.line; });
    return list;
  }
  function scopeEvents() {
    var ids = {};
    scopeMeters().forEach(function (m) { ids[m.meter_id] = 1; });
    return M.qualityEvents.filter(function (e) { return ids[e.meter_id]; });
  }
  function scopeKpi() {
    var list = M.qualityKpi.slice();
    if (APP.state.level === "line") list = list.filter(function (k) { return k.line_id === APP.state.line; });
    return list;
  }
  function kpiByDate() {
    var byDate = {};
    scopeKpi().forEach(function (k) {
      var d = byDate[k.date] || (byDate[k.date] = []);
      d.push(k);
    });
    return Object.keys(byDate).sort().map(function (date) {
      var arr = byDate[date];
      var integrity = arr.reduce(function (a, b) { return a + b.integrity; }, 0) / arr.length;
      var timely = arr.reduce(function (a, b) { return a + b.timely; }, 0) / arr.length;
      return { date: date, integrity: integrity, timely: timely };
    });
  }
  function latestDay() {
    var k = scopeKpi();
    if (!k.length) return null;
    var last = k[k.length - 1].date;
    var arr = k.filter(function (x) { return x.date === last; });
    return {
      date: last,
      integrity: arr.reduce(function (a, b) { return a + b.integrity; }, 0) / arr.length,
      timely: arr.reduce(function (a, b) { return a + b.timely; }, 0) / arr.length,
    };
  }

  /* ---------- KPI ---------- */
  function kpiHtml() {
    var ev = scopeEvents();
    var pending = ev.filter(function (e) { return e.mark_status === "待确认"; }).length;
    var sus = scopeMeters().filter(function (m) { return m.quality_status === "可疑"; }).length;
    var lv = APP.state.level;
    var lineLabel = lv === "line" ? LINE[APP.state.line].line_name : "线网";
    var cur = latestDay();
    var integ = cur ? cur.integrity : 0;
    var timely = cur ? cur.timely : 0;
    var cards = [
      { cls: integ >= RED_LINE ? "normal" : "danger", label: "采集完整率（" + lineLabel + "）", value: integ.toFixed(2) + "<small>%</small>", sub: (integ >= RED_LINE ? '<span class="txt-ok">达标（红线 ' + RED_LINE + '%）</span>' : '<span class="txt-danger">低于红线 ' + RED_LINE + '%</span>') + " · 最新 " + esc(cur.date), icon: "database" },
      { cls: timely >= RED_LINE ? "normal" : "danger", label: "采集及时率（" + lineLabel + "）", value: timely.toFixed(2) + "<small>%</small>", sub: (timely >= RED_LINE ? '<span class="txt-ok">达标（红线 ' + RED_LINE + '%）</span>' : '<span class="txt-danger">低于红线 ' + RED_LINE + '%</span>') + " · 上送时延 ≤ 10s", icon: "clock" },
      { cls: pending > 0 ? "danger" : "normal", label: "异常待确认", value: pending + "<small>条</small>", sub: "需人工确认 / 排除后闭环", icon: "alert-triangle" },
      { cls: sus > 0 ? "warning" : "normal", label: "可疑表计", value: sus + "<small>块</small>", sub: "连续 3 日数据异常，建议现场核查", icon: "octagon-alert" },
    ];
    return '<div class="kpi-grid k4">' + cards.map(function (c) {
      return (
        '<div class="kpi ' + c.cls + '"><div class="kpi-label">' + icon(c.icon, 14) + esc(c.label) + "</div>" +
        '<div class="kpi-body"><div class="kpi-value">' + c.value + '</div><div class="kpi-sub">' + c.sub + "</div></div></div>"
      );
    }).join("") + "</div>";
  }

  /* ---------- 30 天趋势（SVG） ---------- */
  function trendHtml() {
    var days = kpiByDate();
    var W = 720, H = 220, padL = 44, padR = 14, padT = 14, padB = 28;
    var iw = W - padL - padR, ih = H - padT - padB;
    var lo = 98.0, hi = 100.2;
    var X = function (i) { return padL + (days.length === 1 ? iw / 2 : i * iw / (days.length - 1)); };
    var Y = function (v) { return padT + (hi - v) * ih / (hi - lo); };
    var line = function (key, color) {
      return days.map(function (d, i) {
        return (i ? " L" : "M") + X(i).toFixed(1) + " " + Y(d[key]).toFixed(1);
      }).join("");
    };
    var redY = Y(RED_LINE);
    var grid = "";
    for (var gi = 0; gi <= 4; gi++) {
      var gv = 98 + gi * 0.55;
      var gy = Y(gv);
      grid += '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (padL + iw) + '" y2="' + gy.toFixed(1) + '" stroke="#EAF7F0"/>' +
        '<text x="' + (padL - 6) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end" class="axis">' + gv.toFixed(2) + "</text>";
    }
    var xLabels = "";
    var step = Math.ceil(days.length / 6);
    days.forEach(function (d, i) {
      if (i % step === 0 || i === days.length - 1) {
        xLabels += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" class="axis">' + esc(d.date.slice(5)) + "</text>";
      }
    });
    var hoverCols = days.map(function (d, i) {
      return '<rect x="' + (X(i) - iw / days.length / 2).toFixed(1) + '" y="' + padT + '" width="' + (iw / days.length).toFixed(1) + '" height="' + ih + '" fill="transparent" data-i="' + i + '" class="trend-hit"/>';
    }).join("");
    return (
      '<div class="card"><div class="section-head"><h3>' + icon("trending-up", 15) + "完整率 / 及时率趋势（近 30 天）</h3>" +
      '<span class="muted">' + esc(APP.state.level === "line" ? LINE[APP.state.line].line_name : "线网均值") + "</span></div>" +
      '<div class="trend-wrap">' +
      '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="近30天数据完整率与及时率趋势图" style="width:100%">' +
      grid +
      '<line x1="' + padL + '" y1="' + redY + '" x2="' + (padL + iw) + '" y2="' + redY + '" stroke="#DC2626" stroke-dasharray="6 5" stroke-width="1.2"/>' +
      '<text x="' + (padL + iw - 4) + '" y="' + (redY - 5) + '" text-anchor="end" class="axis red">标书红线 99.5%</text>' +
      '<path d="' + line("integrity", "#059669") + '" fill="none" stroke="#059669" stroke-width="2"/>' +
      '<path d="' + line("timely", "#0EA5E9") + '" fill="none" stroke="#0EA5E9" stroke-width="2"/>' +
      hoverCols + xLabels +
      "</svg>" +
      '<div class="trend-tip" id="trend-tip" style="display:none"></div>' +
      "</div>" +
      '<div class="curve-legend" style="padding:2px 14px 10px">' +
      '<span class="lg"><span class="sw" style="background:#059669"></span>采集完整率</span>' +
      '<span class="lg"><span class="sw" style="background:#0EA5E9"></span>采集及时率</span>' +
      '<span class="lg"><span class="sw" style="background:transparent;border-top:2px dashed #DC2626;height:0"></span>标书红线 ' + RED_LINE + "%</span></div></div>"
    );
  }

  function warnBarHtml() {
    var bars = [];
    var byLine = {};
    M.qualityKpi.forEach(function (k) {
      (byLine[k.line_id] = byLine[k.line_id] || []).push(k);
    });
    Object.keys(byLine).forEach(function (lid) {
      var arr = byLine[lid];
      var min = Math.min.apply(null, arr.map(function (k) { return k.integrity; }));
      if (min < RED_LINE) {
        bars.push('<a class="warn-link" href="#quality-table">' + esc(LINE[lid].line_name) + " 完整率最低 " + min.toFixed(2) + "%，低于 " + RED_LINE + "% 标书红线</a>");
      }
    });
    if (!bars.length) return "";
    return (
      '<div class="notice-bar" style="margin:0 0 12px">' + icon("alert-triangle", 15) +
      "以下线路存在低于红线的数据质量指标：" + bars.join("、") + "，建议核查采集链路与补采策略 → 点击查看明细" + "</div>"
    );
  }

  /* ---------- 环形图 ---------- */
  function donutSeg(ratio, start, color, type) {
    var r = 52, cx = 70, cy = 70;
    var a0 = start * Math.PI * 2 - Math.PI / 2;
    var a1 = (start + ratio) * Math.PI * 2 - Math.PI / 2;
    var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    var x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    var large = ratio > 0.5 ? 1 : 0;
    return (
      '<path d="M' + cx + " " + cy + " L" + x0.toFixed(2) + " " + y0.toFixed(2) +
      " A" + r + " " + r + " 0 " + large + " 1 " + x1.toFixed(2) + " " + y1.toFixed(2) + ' Z" fill="' + color +
      '" data-type="' + type + '" class="donut-seg' + (state.typeFilter === type ? "" : "") + '" style="cursor:pointer;opacity:' + (state.typeFilter && state.typeFilter !== type ? "0.35" : "1") + '"/>'
    );
  }
  function donutHtml() {
    var ev = scopeEvents();
    var types = ["突变", "负值", "空值", "满码"];
    var counts = {};
    types.forEach(function (t) { counts[t] = 0; });
    ev.forEach(function (e) { counts[e.event_type] = (counts[e.event_type] || 0) + 1; });
    var total = ev.length || 1;
    var segs = "";
    var acc = 0;
    types.forEach(function (t) {
      if (counts[t] > 0) {
        segs += donutSeg(counts[t] / total, acc, TYPE_META[t].color, t);
        acc += counts[t] / total;
      }
    });
    var legend = types.map(function (t) {
      var pct = Math.round(counts[t] / total * 100);
      return (
        '<div class="lg-row' + (state.typeFilter === t ? " on" : "") + '" data-type="' + t + '" role="button" tabindex="0">' +
        '<span class="sw" style="background:' + TYPE_META[t].color + '"></span>' +
        '<span>' + esc(t) + '</span><span class="cnt">' + counts[t] + " · " + pct + "%</span></div>"
      );
    }).join("");
    return (
      '<div class="card"><div class="section-head"><h3>' + icon("pie-chart", 15) + "异常类型分布</h3>" +
      '<span class="muted">共 ' + ev.length + " 条 · 点击扇区/图例过滤明细</span></div>" +
      '<div class="donut-layout">' +
      '<div class="donut-chart"><svg viewBox="0 0 140 140" style="width:150px;height:150px">' +
      '<circle cx="70" cy="70" r="52" fill="none" stroke="#F1F5F9" stroke-width="14"/>' + segs +
      '<text x="70" y="66" text-anchor="middle" class="donut-total">' + ev.length + "</text>" +
      '<text x="70" y="82" text-anchor="middle" class="donut-cap">异常总数</text></svg></div>' +
      '<div class="donut-legend">' + legend + "</div></div></div>"
    );
  }

  /* ---------- 明细表 ---------- */
  function tableHtml() {
    var ev = scopeEvents().slice();
    ev.sort(function (a, b) {
      var o = { "待确认": 0, "已确认": 1, "已排除": 2 };
      if (o[a.mark_status] !== o[b.mark_status]) return o[a.mark_status] - o[b.mark_status];
      return new Date(b.start_time) - new Date(a.start_time);
    });
    if (state.typeFilter) ev = ev.filter(function (e) { return e.event_type === state.typeFilter; });
    if (state.pendingOnly) ev = ev.filter(function (e) { return e.mark_status === "待确认"; });

    var chips = [
      { k: "", label: "全部" },
      { k: "突变", label: "突变" },
      { k: "负值", label: "负值" },
      { k: "空值", label: "空值" },
      { k: "满码", label: "满码" },
      { k: "__pending", label: "仅待确认" },
    ];
    var rows = ev.map(function (e) {
      var m = meterById(e.meter_id);
      var meta = TYPE_META[e.event_type] || TYPE_META["突变"];
      var mark = e.mark_status === "待确认"
        ? '<span class="badge badge-warning">' + icon("clock", 12) + "待确认</span>"
        : e.mark_status === "已确认"
          ? '<span class="badge badge-normal">' + icon("check-circle", 12) + "已确认</span>"
          : '<span class="badge badge-neutral">' + icon("circle-off", 12) + "已排除</span>";
      var act = e.mark_status === "待确认"
        ? '<button type="button" class="btn btn-primary btn-sm" data-act="confirm" data-eid="' + esc(e.event_id) + '">' + icon("check-circle", 13) + "确认</button>" +
          '<button type="button" class="btn btn-ghost btn-sm" data-act="exclude" data-eid="' + esc(e.event_id) + '">排除</button>'
        : '<span class="muted">已归档</span>';
      act += '<a class="btn btn-ghost btn-sm" href="meter-detail.html?id=' + encodeURIComponent(e.meter_id) + '#quality">查看表计</a>';
      var dur = durText(e.start_time, e.end_time);
      return (
        "<tr>" +
        '<td class="mono">' + esc(fmtDT(e.start_time)) + "</td>" +
        '<td><a class="meter-link" href="meter-detail.html?id=' + encodeURIComponent(e.meter_id) + '#quality">' + esc(e.meter_id) + "</a><span class='sub-line'>" + esc(m.meter_name) + "</span></td>" +
        '<td><span class="badge ' + meta.cls + '">' + icon(meta.icon, 12) + esc(e.event_type) + "</span></td>" +
        '<td class="ellipsis" title="' + esc(e.description) + '">' + esc(e.description) + "</td>" +
        '<td class="mono">' + esc(dur) + "</td>" +
        "<td>" + mark + "</td>" +
        '<td class="mono">' + (e.handle_by ? esc(e.handle_by) : "—") + "</td>" +
        '<td><div class="cell-actions">' + act + "</div></td></tr>"
      );
    }).join("");
    return (
      '<div class="card" id="quality-table"><div class="section-head"><h3>' + icon("list-checks", 15) + "异常明细</h3>" +
      '<span class="muted">' + ev.length + " 条 · 待确认优先</span></div>" +
      '<div class="list-filter">' + chips.map(function (c) {
        var on = c.k === "__pending" ? state.pendingOnly : (!state.pendingOnly && state.typeFilter === c.k);
        return '<button type="button" class="chip-toggle' + (on ? " on" : "") + '" data-k="' + c.k + '">' + esc(c.label) + "</button>";
      }).join("") + "</div>" +
      '<div class="table-wrap"><table class="table">' +
      "<thead><tr><th>时间</th><th>表计</th><th>异常类型</th><th>异常描述</th><th>持续</th><th>标记状态</th><th>处理人</th><th>操作</th></tr></thead>" +
      "<tbody>" + (rows || '<tr><td colspan="8" class="muted">暂无匹配的异常记录</td></tr>') + "</tbody></table></div></div>"
    );
  }

  function meterById(id) {
    for (var i = 0; i < M.meters.length; i++) if (M.meters[i].meter_id === id) return M.meters[i];
    return { meter_name: id };
  }
  function fmtDT(iso) {
    var d = new Date(iso);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function durText(start, end) {
    var a = new Date(start), b = end ? new Date(end) : new Date();
    var min = Math.max(1, Math.round((b - a) / 60000));
    return min < 60 ? min + " 分钟" : Math.floor(min / 60) + " 小时 " + (min % 60) + " 分";
  }

  function render() {
    var content = $("#page-content");
    var lv = APP.state.level;
    var lineLabel = lv === "line" ? LINE[APP.state.line].line_name : "线网";
    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">数据质量看板</h1>' +
      '<span class="level-badge ' + (lv === "network" ? "network" : "line") + '">' + icon("gauge", 13) + "标书红线 99.5% · " + esc(lineLabel) + "</span></div>" +
      kpiHtml() + warnBarHtml() +
      '<div class="two-col">' + trendHtml() + donutHtml() + "</div>" +
      tableHtml();
    bind();
  }

  /* ---------- 事件 ---------- */
  function bind() {
    var svg = $(".trend-wrap svg");
    var tip = $("#trend-tip");
    if (svg && tip) {
      var days = kpiByDate();
      $$(".trend-hit", svg).forEach(function (rect) {
        rect.addEventListener("mousemove", function () {
          var d = days[+rect.dataset.i];
          if (!d) return;
          tip.style.display = "";
          tip.innerHTML = "<strong>" + esc(d.date) + "</strong><br>完整率 " + d.integrity.toFixed(2) + "% · 及时率 " + d.timely.toFixed(2) + "%";
          var wrap = $(".trend-wrap");
          var r = rect.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
          tip.style.left = (r.left - wr.left + r.width / 2) + "px";
          tip.style.top = (r.top - wr.top - 8) + "px";
        });
        rect.addEventListener("mouseleave", function () { tip.style.display = "none"; });
      });
    }

    var setType = function (t) {
      if (t === "__pending") { state.pendingOnly = !state.pendingOnly; state.typeFilter = ""; }
      else if (state.typeFilter === t) { state.typeFilter = ""; }
      else { state.typeFilter = t; state.pendingOnly = false; }
      render();
    };
    $$(".donut-seg").forEach(function (seg) {
      seg.addEventListener("click", function () { setType(seg.dataset.type); });
    });
    $$(".donut-legend-item, .donut-legend .lg-row").forEach(function (it) {
      it.addEventListener("click", function () { setType(it.dataset.type); });
      it.addEventListener("keydown", function (e) { if (e.key === "Enter") setType(it.dataset.type); });
    });
    $$(".chip-toggle").forEach(function (b) {
      b.addEventListener("click", function () { setType(b.dataset.k); });
    });

    $$('[data-act="confirm"], [data-act="exclude"]').forEach(function (b) {
      b.addEventListener("click", function () {
        var e = M.qualityEvents.find(function (x) { return x.event_id === b.dataset.eid; });
        if (!e) return;
        var isConfirm = b.dataset.act === "confirm";
        var noteId = "q-note-" + Date.now();
        APP.modal({
          title: (isConfirm ? "确认异常 · " : "排除异常 · ") + e.event_id,
          icon: isConfirm ? "check-circle" : "circle-off",
          iconKind: isConfirm ? "ok" : "warn",
          body:
            '<div class="kv-grid" style="margin-bottom:10px">' +
            '<div class="kv-item"><span class="kv-k">表计</span><span class="kv-v">' + esc(e.meter_id) + "</span></div>" +
            '<div class="kv-item"><span class="kv-k">类型</span><span class="kv-v">' + esc(e.event_type) + "</span></div>" +
            '<div class="kv-item"><span class="kv-k">描述</span><span class="kv-v">' + esc(e.description) + "</span></div></div>" +
            (isConfirm
              ? '<p class="help">确认后该异常计入数据质量问题台账，可流转至工单系统（演示）。</p>'
              : '<p class="help">排除后标记为无效告警（如抄表窗口抖动、检修计划内断电），不计入质量统计。</p>') +
            '<div class="form-row"><label class="f-label" for="' + noteId + '">备注（可选）</label>' +
            '<textarea class="input" id="' + noteId + '" rows="2" placeholder="原因说明…" style="width:100%;resize:vertical"></textarea></div>',
          actions:
            '<button class="btn btn-ghost" data-act="cancel">取消</button>' +
            '<button class="btn ' + (isConfirm ? "btn-primary" : "btn-secondary") + '" data-act="ok">' + icon(isConfirm ? "check-circle" : "circle-off", 14) + (isConfirm ? "确认异常" : "确认排除") + "</button>",
          onReady: function (api) {
            api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
            api.el.querySelector('[data-act="ok"]').addEventListener("click", function () {
              e.mark_status = isConfirm ? "已确认" : "已排除";
              e.handle_by = "值班员（演示）";
              e.handle_time = new Date().toISOString();
              e.handle_note = api.el.querySelector("#" + noteId).value.trim();
              api.close();
              APP.toast((isConfirm ? "异常已确认" : "异常已排除") + "：" + e.event_id, isConfirm ? "success" : "warn");
              render();
            });
          },
        });
      });
    });
  }

  /* ---------- 启动 ---------- */
  APP.renderShell({ active: "quality", title: "数据质量看板" });
  render();
  document.addEventListener("app:levelchange", render);
})();
