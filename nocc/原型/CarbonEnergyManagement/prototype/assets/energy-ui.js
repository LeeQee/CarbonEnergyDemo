/* 模块 2 · 能源监控 共享 UI 辅助（Tip / 横条 / 环形 / 仪表 / 迷你图 / 流式曲线）
   供 7 个能源监控页面复用；依赖 window.ICONS/icon()、window.MOCK、window.APP */
(function () {
  "use strict";

  var SERIES = ["#059669", "#0EA5E9", "#F59E0B", "#8B5CF6", "#F97316", "#14B8A6", "#64748B"];
  var DOMAINS = {};
  var LINES = {};
  var STATIONS = {};
  function index() {
    (window.MOCK.energyDomains || []).forEach(function (d) { DOMAINS[d.code] = d; });
    (window.MOCK.lines || []).forEach(function (l) { LINES[l.line_id] = l; });
    (window.MOCK.stations || []).forEach(function (s) { STATIONS[s.station_id] = s; });
  }
  if (window.MOCK) index();

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function fmt(n, d) {
    if (n == null || isNaN(n)) return "—";
    return Number(n).toLocaleString("zh-CN", { minimumFractionDigits: 0, maximumFractionDigits: d == null ? 0 : d });
  }
  function kwh(n) {
    if (n == null || isNaN(n)) return "—";
    if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(2) + " 亿";
    if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(1) + " 万";
    return fmt(n);
  }
  function kw(n) { return kwh(n); }

  function domainColor(code) { var d = DOMAINS[code]; return d ? d.color : "#94A3B8"; }
  function domainName(code) { var d = DOMAINS[code]; return d ? d.name : code; }
  function lineName(id) { var l = LINES[id]; return l ? l.line_name : id; }
  function stationName(id) { var s = STATIONS[id]; return s ? s.name : id; }

  /* Tip：指标名后的小 info 图标，悬浮显示 定义/公式/来源 */
  function tip(title, formula, src, align) {
    var label = [title, formula, src].filter(Boolean).join("。 ");
    return (
      '<span class="tip" tabindex="0" role="note" aria-label="' + esc(label) + '"' +
      (align === "left" ? ' data-align="left"' : "") + '>' +
      '<svg class="icon tip-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>' +
      '<template>' +
      '<div class="tb-title">' + esc(title) + "</div>" +
      (formula ? '<div class="tb-formula">' + esc(formula) + "</div>" : "") +
      (src ? '<div class="tb-src">' + esc(src) + "</div>" : "") +
      "</template></span>"
    );
  }

  // 气泡挂在 body，避开卡片、表格与驾驶舱自己的裁切区域。
  var tipBubble = document.createElement("div");
  tipBubble.className = "tip-bubble";
  tipBubble.hidden = true;
  tipBubble.setAttribute("aria-hidden", "true");
  document.body.appendChild(tipBubble);

  var activeTip = null;
  var tipOpenedByKeyboard = false;
  var tipObserver = new MutationObserver(function () {
    if (activeTip && !activeTip.isConnected) hideTip();
  });

  function tipTrigger(node) {
    return node instanceof Element ? node.closest(".tip") : null;
  }

  function hideTip() {
    if (!activeTip) return;
    activeTip = null;
    tipBubble.hidden = true;
    tipObserver.disconnect();
  }

  function positionTip() {
    var gap = 8;
    var viewport = document.documentElement;
    var anchor = activeTip.getBoundingClientRect();
    var centerX = (anchor.left + anchor.right) / 2;
    var hit = document.elementFromPoint(centerX, (anchor.top + anchor.bottom) / 2);
    if (!activeTip.contains(hit)) {
      hideTip();
      return;
    }

    var size = tipBubble.getBoundingClientRect();
    var left = activeTip.dataset.align === "left" ? anchor.right - size.width : centerX - size.width / 2;
    var top = anchor.top - size.height - gap;
    if (top < gap && viewport.clientHeight - anchor.bottom > anchor.top) top = anchor.bottom + gap;
    tipBubble.style.left = Math.max(gap, Math.min(left, viewport.clientWidth - size.width - gap)) + "px";
    tipBubble.style.top = Math.max(gap, Math.min(top, viewport.clientHeight - size.height - gap)) + "px";
  }

  function showTip(trigger, fromKeyboard) {
    tipOpenedByKeyboard = fromKeyboard;
    if (trigger === activeTip) return;
    var content = trigger.querySelector("template");
    if (!content) return;
    activeTip = trigger;
    tipBubble.replaceChildren(content.content.cloneNode(true));
    tipBubble.hidden = false;
    tipObserver.observe(document.body, { childList: true, subtree: true });
    positionTip();
  }

  document.addEventListener("pointerover", function (event) {
    var trigger = tipTrigger(event.target);
    if (event.pointerType !== "touch" && trigger && trigger !== tipTrigger(event.relatedTarget)) showTip(trigger, false);
  });
  document.addEventListener("pointerout", function (event) {
    if (!activeTip || event.pointerType === "touch") return;
    if (activeTip.contains(event.target) && !activeTip.contains(event.relatedTarget)) hideTip();
  });
  document.addEventListener("focusin", function (event) {
    var trigger = tipTrigger(event.target);
    if (trigger && trigger.matches(":focus-visible")) showTip(trigger, true);
  });
  document.addEventListener("focusout", function (event) {
    if (activeTip === event.target) hideTip();
  });
  document.addEventListener("pointerdown", function (event) {
    if (activeTip && !activeTip.contains(event.target)) hideTip();
  }, true);
  document.addEventListener("click", function (event) {
    var trigger = tipTrigger(event.target);
    if (event.pointerType !== "touch" || !trigger) return;
    event.preventDefault();
    event.stopPropagation();
    if (trigger === activeTip) hideTip();
    else showTip(trigger, false);
  }, true);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") hideTip();
  });
  window.addEventListener("scroll", function () {
    if (!activeTip) return;
    if (tipOpenedByKeyboard) positionTip();
    else hideTip();
  }, true);
  window.addEventListener("resize", hideTip);
  window.addEventListener("blur", hideTip);

  function badge(cls, iconName, text, t) {
    return '<span class="badge badge-' + cls + '"' + (t ? ' title="' + esc(t) + '"' : "") + ">" + window.icon(iconName, 13) + esc(text) + "</span>";
  }

  /* 横向条形图：rows=[{label,value,color,sub}]，widths 按最大 value 归一 */
  function hbar(rows, opts) {
    opts = opts || {};
    var max = 0;
    rows.forEach(function (r) { if (r.value > max) max = r.value; });
    if (!max) max = 1;
    return (
      '<div class="hbar">' +
      rows.map(function (r) {
        var w = Math.max(2, (r.value / max) * 100);
        var val = opts.fmt ? opts.fmt(r.value) : fmt(r.value, r.decimals == null ? 0 : r.decimals);
        var label = (r.icon ? window.icon(r.icon, 12) + " " : "") + esc(r.label);
        return (
          '<div class="hb-row" title="' + esc(r.label) + "：" + esc(val) + '">' +
          '<span class="hb-label">' + label + "</span>" +
          '<span class="hb-track"><span class="hb-fill" style="width:' + w.toFixed(1) + '%;background:' + esc(r.color || "#059669") + '"></span></span>' +
          '<span class="hb-val">' + esc(val) + "</span>" +
          "</div>"
        );
      }).join("") +
      "</div>"
    );
  }

  /* 环形图 + 图例：items=[{label,value,color}] */
  function ring(items, opts) {
    opts = opts || {};
    var total = 0;
    items.forEach(function (i) { total += i.value; });
    var size = opts.size || 168, r = (size - 20) / 2, cx = size / 2, cy = size / 2;
    var C = 2 * Math.PI * r;
    var acc = 0, segs = "";
    items.forEach(function (i) {
      var frac = total ? i.value / total : 0;
      var dash = (frac * C).toFixed(2) + " " + C.toFixed(2);
      segs += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + esc(i.color) + '" stroke-width="16" stroke-dasharray="' + dash + '" stroke-dashoffset="' + (-acc * C).toFixed(2) + '"></circle>';
      acc += frac;
    });
    var center = opts.center;
    var svg =
      '<svg class="ring-svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + " " + size + '" role="img" aria-label="' + esc(opts.aria || "环形占比图") + '">' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#EEF6F1" stroke-width="16"></circle>' +
      segs +
      (center ? '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" font-size="22" font-weight="700" fill="#0F172A" font-family="JetBrains Mono, monospace">' + esc(center) + '</text>' +
        '<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" font-size="11" fill="#94A3B8">' + esc(opts.centerLabel || "") + "</text>" : "") +
      "</svg>";
    var legend =
      '<div class="ring-legend">' +
      items.map(function (i) {
        var pct = total ? (i.value / total * 100).toFixed(1) : "0.0";
        return '<div class="rl"><span class="sw" style="background:' + esc(i.color) + '"></span><span class="rl-name">' + esc(i.label) + '</span><span class="rl-val">' + fmt(i.value, 0) + " · " + pct + "%</span></div>";
      }).join("") +
      "</div>";
    return '<div class="ring-flex">' + svg + legend + "</div>";
  }

  /* 半圆仪表：frac 0~1，分段着色 */
  function gauge(frac, opts) {
    opts = opts || {};
    frac = Math.max(0, Math.min(1, frac));
    var w = opts.size || 168, h = (opts.size || 168) / 2 + 22;
    var cx = w / 2, cy = h - 8, r = w / 2 - 14;
    var a0 = Math.PI, a1 = 0; // 半圆从左到右
    var angle = a0 + (a1 - a0) * frac;
    function pt(ang) { return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)]; }
    function arc(from, to) {
      var p1 = pt(from), p2 = pt(to);
      var large = (to - from) > Math.PI ? 1 : 0;
      return "M" + p1[0].toFixed(1) + " " + p1[1].toFixed(1) + " A" + r + " " + r + " 0 " + large + " 1 " + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    }
    var color = opts.color || "#059669";
    var warn = opts.warnAt != null && frac >= opts.warnAt ? "#F59E0B" : null;
    var danger = opts.dangerAt != null && frac >= opts.dangerAt ? "#DC2626" : null;
    var stroke = danger || warn || color;
    var tipP = pt(angle);
    var svg =
      '<svg class="gauge-svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '">' +
      '<path d="' + arc(a0, a1) + '" fill="none" stroke="#E7F0EC" stroke-width="12" stroke-linecap="round"></path>' +
      '<path d="' + arc(a0, angle) + '" fill="none" stroke="' + stroke + '" stroke-width="12" stroke-linecap="round"></path>' +
      '<circle cx="' + tipP[0].toFixed(1) + '" cy="' + tipP[1].toFixed(1) + '" r="4.5" fill="' + stroke + '"></circle>' +
      "</svg>";
    return '<div class="gauge">' + svg +
      '<div class="gauge-val" style="color:' + stroke + '">' + esc(opts.value || "") + (opts.unit ? '<small>' + esc(opts.unit) + "</small>" : "") + "</div>" +
      (opts.label ? '<div class="gauge-label">' + esc(opts.label) + (opts.tip || "") + "</div>" : "") +
      "</div>";
  }

  /* 迷你柱状 sparkline */
  function spark(values, color) {
    var max = 1; values.forEach(function (v) { if (v > max) max = v; });
    return (
      '<div class="spark">' +
      values.map(function (v) {
        return '<span style="height:' + Math.max(6, (v / max) * 100).toFixed(0) + "%;background:" + (color || "rgba(5,150,105,0.45)") + '"></span>';
      }).join("") +
      "</div>"
    );
  }

  /* 峰平谷堆叠迷你图 */
  function stackedMini(shares, colors) {
    return (
      '<div class="stacked-mini" title="峰 ' + (shares[0] * 100).toFixed(0) + "% · 平 " + (shares[1] * 100).toFixed(0) + "% · 谷 " + (shares[2] * 100).toFixed(0) + '%">' +
      shares.map(function (s, i) {
        return '<span style="flex:' + s.toFixed(2) + ";background:" + (colors[i] || SERIES[i]) + '"></span>';
      }).join("") +
      "</div>"
    );
  }

  /* 流式曲线（Canvas，dpr 缩放；支持 多系列/阈值带/告警点/窗口缩放/暂停） */
  function Curve(canvas, opts) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.opts = opts || {};
    this.zoom = 1;           // 1=全量，>1 放大窗口
    this.paused = false;
    this.data = null;        // { series:[{name,color,dash}], values:[[..]], yMax, threshold, alerts:Set, labels:[] }
    this.hoverIdx = -1;
    this.onHover = null;
    var self = this;
    canvas.addEventListener("mousemove", function (e) { self._mousemove(e); });
    canvas.addEventListener("mouseleave", function () { self.hoverIdx = -1; self.render(); if (self.onHover) self.onHover(-1, null, null); });
  }
  Curve.prototype.setData = function (data) { this.data = data; this.render(); };
  Curve.prototype.zoomIn = function () { this.zoom = Math.min(8, this.zoom * 1.5); this.render(); };
  Curve.prototype.zoomOut = function () { this.zoom = Math.max(1, this.zoom / 1.5); this.render(); };
  Curve.prototype.reset = function () { this.zoom = 1; this.render(); };
  Curve.prototype.setPaused = function (p) { this.paused = p; this.render(); };
  Curve.prototype._mousemove = function (e) {
    if (!this.data) return;
    var rect = this.cv.getBoundingClientRect();
    var n = this._visibleCount();
    var start = this._startIdx();
    var px = (e.clientX - rect.left) / rect.width * n;
    var idx = Math.round(start + px);
    if (idx < 0 || idx >= this.data.values.length) return;
    this.hoverIdx = idx;
    this.render();
    if (this.onHover) {
      var rect2 = this.cv.getBoundingClientRect();
      var x = e.clientX - rect2.left, y = e.clientY - rect2.top;
      this.onHover(idx, x, y);
    }
  };
  Curve.prototype._startIdx = function () {
    if (!this.data) return 0;
    var n = this.data.values.length;
    var w = Math.max(8, Math.round(n / this.zoom));
    return Math.max(0, n - w);
  };
  Curve.prototype._visibleCount = function () {
    if (!this.data) return 0;
    return Math.max(8, Math.round(this.data.values.length / this.zoom));
  };
  Curve.prototype.render = function () {
    var d = this.data, ctx = this.ctx, cv = this.cv;
    if (!d) return;
    var dpr = window.devicePixelRatio || 1;
    var W = cv.clientWidth || cv.parentNode.clientWidth || 600;
    var H = cv.clientHeight || 280;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var padL = 46, padR = 12, padT = 12, padB = 22;
    var plotW = W - padL - padR, plotH = H - padT - padB;

    var n = this._visibleCount();
    var start = this._startIdx();
    var slice = d.values.slice(start, start + n);
    var yMax = d.yMax || (function () { var m = 1; slice.forEach(function (row) { row.forEach(function (v) { if (v > m) m = v; }); }); return m * 1.08; })();
    if (d.threshold && d.threshold > yMax) yMax = d.threshold * 1.08;
    function X(i) { return padL + (n <= 1 ? 0 : (i / (n - 1)) * plotW); }
    function Y(v) { return padT + (1 - v / yMax) * plotH; }

    // 网格 + Y 轴刻度
    ctx.strokeStyle = "#EAF4EF"; ctx.fillStyle = "#94A3B8"; ctx.font = "10px JetBrains Mono, monospace"; ctx.textAlign = "right"; ctx.lineWidth = 1;
    for (var g = 0; g <= 4; g++) {
      var gy = padT + (g / 4) * plotH;
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(W - padR, gy); ctx.stroke();
      ctx.fillText(fmt(yMax * (1 - g / 4), 0), padL - 5, gy + 3);
    }
    // 阈值带
    if (d.threshold != null) {
      var ty = Y(d.threshold);
      ctx.fillStyle = "#FFF3CD"; ctx.fillRect(padL, ty, plotW, padT + plotH - ty);
      ctx.strokeStyle = "#F59E0B"; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(padL, ty); ctx.lineTo(W - padR, ty); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#B45309"; ctx.textAlign = "left";
      ctx.fillText("越限阈值 " + kwh(d.threshold), W - padR - 90, ty - 4);
    }
    // 序列线
    var sLen = d.series.length;
    for (var s = 0; s < sLen; s++) {
      var sr = d.series[s];
      ctx.strokeStyle = sr.color; ctx.lineWidth = sr.dash ? 1.4 : 2;
      if (sr.dash) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (var i = 0; i < n; i++) {
        var v = slice[i][s];
        var x = X(i), y = Y(v);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
    // 告警点
    if (d.alerts) {
      ctx.fillStyle = "#DC2626";
      d.alerts.forEach(function (ai) {
        if (ai < start || ai >= start + n) return;
        var i = ai - start;
        var mx = 0; slice[i].forEach(function (v) { if (v > mx) mx = v; });
        ctx.beginPath(); ctx.arc(X(i), Y(mx), 3.5, 0, Math.PI * 2); ctx.fill();
      });
    }
    // 悬停参考线
    if (this.hoverIdx >= start && this.hoverIdx < start + n) {
      var hi = this.hoverIdx - start;
      ctx.strokeStyle = "#94A3B8"; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(X(hi), padT); ctx.lineTo(X(hi), padT + plotH); ctx.stroke(); ctx.setLineDash([]);
      for (var s2 = 0; s2 < sLen; s2++) {
        ctx.fillStyle = d.series[s2].color;
        ctx.beginPath(); ctx.arc(X(hi), Y(slice[hi][s2]), 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    // X 轴标签（首/中/尾）
    if (d.labels && d.labels.length) {
      ctx.fillStyle = "#94A3B8"; ctx.textAlign = "center";
      ctx.fillText(d.labels[start] || "", X(0), H - 6);
      ctx.fillText(d.labels[start + Math.floor(n / 2)] || "", X(Math.floor(n / 2)), H - 6);
      ctx.fillText(d.labels[Math.min(d.labels.length - 1, start + n - 1)] || "", X(n - 1), H - 6);
    }
    ctx.textAlign = "left";
  };

  var EUI = {
    SERIES: SERIES,
    _charts: [],
    esc: esc, fmt: fmt, kwh: kwh, kw: kw,
    domainColor: domainColor, domainName: domainName, lineName: lineName, stationName: stationName,
    tip: tip, badge: badge, hbar: hbar, ring: ring, gauge: gauge, spark: spark, stackedMini: stackedMini,
    Curve: Curve,
    /* ECharts 图表统一入口：复用 DOM 实例，notMerge 覆盖 + 科技感默认配置 + 自适应 ResizeObserver */
    chart: function (el, option) {
      if (!window.echarts || !el) return null;
      var inst = window.echarts.getInstanceByDom(el) || window.echarts.init(el);
      var opt = option || {};
      if (opt.animationDuration == null) opt.animationDuration = 650;
      if (opt.animationEasing == null) opt.animationEasing = "cubicOut";
      if (opt.tooltip && typeof opt.tooltip === "object" && !Array.isArray(opt.tooltip)) {
        if (!opt.tooltip.backgroundColor) opt.tooltip.backgroundColor = "rgba(7, 25, 31, 0.94)";
        if (!opt.tooltip.borderColor) opt.tooltip.borderColor = "rgba(52, 211, 153, 0.35)";
        if (!opt.tooltip.borderWidth) opt.tooltip.borderWidth = 1;
        if (!opt.tooltip.textStyle) opt.tooltip.textStyle = { color: "#ECFEFF", fontSize: 12 };
      }
      inst.setOption(opt, true);
      if (EUI._charts.indexOf(inst) < 0) EUI._charts.push(inst);
      if (window.ResizeObserver && !el._euiRo) {
        var ro = new ResizeObserver(function () {
          try { if (!inst.isDisposed()) inst.resize(); } catch (e) {}
        });
        ro.observe(el);
        el._euiRo = ro;
      }
      return inst;
    },
    resizeAll: function () {
      EUI._charts.forEach(function (c) { try { if (!c.isDisposed()) c.resize(); } catch (e) {} });
    },
    disposeAll: function () {
      EUI._charts.forEach(function (c) { try { c.dispose(); } catch (e) {} });
      EUI._charts = [];
    },
    /* 通用 tooltip / 轴线样式 */
    axis: function () {
      return {
        axisLine: { lineStyle: { color: "#E2E8F0" } },
        axisLabel: { color: "#64748B", fontFamily: "JetBrains Mono, monospace" },
        splitLine: { lineStyle: { color: "#EEF2F7" } },
      };
    },
  };
  window.EUI = EUI;
  window.addEventListener("resize", function () {
    EUI._charts.forEach(function (c) { try { c.resize(); } catch (e) {} });
  });
})();
