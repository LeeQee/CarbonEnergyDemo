/* xxx地铁能源管理平台 · 原型外壳（侧栏 + 顶栏 + 层级切换 + 弹窗 + Toast） */
(function () {
  "use strict";

  var LS_LEVEL = "sm-level";
  var LS_LINE = "sm-line";

  var state = {
    level: localStorage.getItem(LS_LEVEL) || "network",
    line: localStorage.getItem(LS_LINE) || "01",
  };

  /* 信息架构：按需求文档 §3 八大模块分组；levels 仅在该层级显示；未开发模块项标 soon（规划中） */
  var NAV_TREE = [
    {
      key: "meter", group: "表计管理", icon: "gauge",
      items: [
        { key: "ledger", label: "台账列表", icon: "layout-grid", href: "meter-ledger.html" },
        { key: "status", label: "运行状态监控", icon: "activity", href: "meter-status.html" },
        { key: "quality", label: "数据质量看板", icon: "gauge", href: "meter-quality.html" },
        { key: "task", label: "采集任务管理", icon: "list-checks", href: "meter-task.html" },
        { key: "verify", label: "检定与轮换管理", icon: "shield-check", href: "meter-verify.html" },
      ],
    },
    {
      key: "monitor", group: "能源监控", icon: "activity",
      items: [
        { key: "net-overview", label: "线网能耗总览", icon: "layout-dashboard", levels: ["network"], href: "net-overview.html" },
        { key: "line-overview", label: "线路能耗管理", icon: "chart-line", levels: ["line"], href: "line-energy.html" },
        { key: "sys-energy", label: "分系统能耗", icon: "pie-chart", levels: ["line"], href: "sys-energy.html" },
        { key: "realtime-load", label: "实时负荷监控", icon: "activity", levels: ["line"], href: "realtime-load.html" },
        { key: "energy-cockpit", label: "能源驾驶舱", icon: "monitor", levels: ["network"], href: "energy-cockpit.html" },
        { key: "loss-analysis", label: "损耗可视化", icon: "git-branch", levels: ["network"], href: "loss-analysis.html" },
        { key: "carbon-metrics", label: "碳指标展示", icon: "leaf", levels: ["network"], href: "carbon-metrics.html" },
      ],
    },
    {
      key: "report", group: "能源报告", icon: "file-text",
      items: [
        { key: "report-center", label: "报告中心", icon: "file-text", levels: ["network"], href: "report-center.html" },
        { key: "anomaly-report", label: "能耗异常分析报告", icon: "alert-triangle", levels: ["network"], href: "anomaly-report.html" },
        { key: "carbon-report", label: "碳排放报告", icon: "leaf", levels: ["network"], href: "carbon-report.html" },
        { key: "saving-verify", label: "节能效果验证报告", icon: "badge-check", levels: ["network"], href: "saving-verify.html" },
      ],
    },
    {
      key: "model", group: "关联建模分析", icon: "sparkles",
      items: [
        { key: "forecast", label: "负荷预测与建议", icon: "sparkles", levels: ["network"], children: [
          { key: "monitor-load", label: "负荷预测监测", href: "bigdata.html" },
          { key: "peak-events", label: "越限预警与削峰处置", href: "bigdata.html?page=events" },
          { key: "peak-plans", label: "削峰规则与作业计划", href: "bigdata.html?page=plans" },
          { key: "forecast-models", label: "预测效果与模型管理", href: "bigdata.html?page=models" }
        ] },
        { key: "diagnosis", label: "用能异常诊断", icon: "stethoscope", levels: ["network"], href: "diagnosis.html" },
        { key: "strategy", label: "节能策略执行", icon: "target", levels: ["line"], href: "strategy.html" },
        { key: "saving-effect", label: "节能评估与成效", icon: "trending-down", levels: ["network"], href: "saving-effect.html" },
        { key: "device-health", label: "设备健康预测", icon: "heart-pulse", levels: ["network"], href: "device-health.html" },
        { key: "coupling", label: "客流环控耦合分析", icon: "users", levels: ["line"], href: "coupling.html" },
        { key: "power-quality", label: "供电损耗与电能质量关联", icon: "zap", levels: ["network"], href: "power-quality.html" },
        { key: "ops-coupling", label: "用能与运营指标耦合", icon: "activity", levels: ["network"], href: "ops-coupling.html" },
      ],
    },
    {
      key: "perf", group: "性能管理", icon: "bar-chart-3",
      items: [
        { key: "baseline-quota", label: "能耗基准与定额", icon: "calculator", levels: ["network"], href: "baseline-quota.html" },
        { key: "benchmark", label: "跨线路能效对标", icon: "bar-chart-3", levels: ["network"], href: "benchmark.html" },
      ],
    },
    {
      key: "fault", group: "故障管理", icon: "bell",
      items: [
        { key: "alarm-center", label: "预警中心", icon: "bell", levels: ["network"], href: "alarm-center.html" },
        { key: "fault-closure", label: "故障处置闭环", icon: "wrench", levels: ["network"], href: "fault-closure.html" },
      ],
    },
    {
      key: "config", group: "配置管理", icon: "settings",
      items: [
        { key: "config-ops", label: "智能运维配置", icon: "settings", levels: ["network"], href: "config-ops.html" },
        { key: "config-metric", label: "指标与参数版本化", icon: "calculator", levels: ["network"], href: "config-metric.html" },
        { key: "config-carbon", label: "碳排放因子参数化", icon: "leaf", levels: ["network"], href: "config-carbon.html" },
        { key: "config-baseline", label: "基准模型条件适配", icon: "bar-chart-3", levels: ["network"], href: "config-baseline.html" },
      ],
    },
    {
      key: "interface", group: "接口管理", icon: "server",
      items: [
        { key: "interface-monitor", label: "接口状态监控", icon: "server", levels: ["network"], href: "interface-monitor.html" },
        { key: "theme-topics", label: "主题库子域", icon: "layers", levels: ["network"], href: "theme-topics.html" },
      ],
    },
  ];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function lineName(id) {
    var lines = (window.MOCK && window.MOCK.lines) || [];
    for (var i = 0; i < lines.length; i++) if (lines[i].line_id === id) return lines[i].line_name;
    return id;
  }

  function navOpenState() {
    try { return JSON.parse(localStorage.getItem("sm-nav-open") || "{}"); } catch (e) { return {}; }
  }

  function groupOf(active) {
    for (var i = 0; i < NAV_TREE.length; i++) {
      var g = NAV_TREE[i];
      if (g.leaf && g.key === active) return g.group;
      var items = g.items || [];
      for (var j = 0; j < items.length; j++) if (items[j].key === active || (items[j].children || []).some(function (c) { return c.key === active; })) return g.group;
    }
    return "";
  }

  function renderShell(opts) {
    opts = opts || {};
    var shell = document.getElementById("shell");
    if (!shell) return;

    var crumbs = ["线网"];
    if (state.level === "line") crumbs.push(lineName(state.line));
    var grp = groupOf(opts.active);
    if (grp) crumbs.push(grp);
    NAV_TREE.forEach(function (group) {
      (group.items || []).forEach(function (item) {
        if ((item.children || []).some(function (child) { return child.key === opts.active; })) crumbs.push(item.label);
      });
    });
    if (opts.title && opts.title !== grp) crumbs.push(opts.title);

    var crumbHtml = crumbs
      .filter(Boolean)
      .map(function (c, i, arr) {
        var sep = i > 0 ? '<span class="sep">' + icon("chevron-right", 14) + "</span>" : "";
        var cls = i === arr.length - 1 ? "crumb current" : "crumb";
        var hide = i === 1 && state.level === "line" ? " hide-m" : "";
        return sep + '<span class="' + cls + " " + hide + '">' + esc(c) + "</span>";
      })
      .join("");

    var navHtml = NAV_TREE.map(function (g) {
      if (g.leaf) {
        if (g.levels && g.levels.indexOf(state.level) === -1) return "";
        return (
          '<a class="nav-item nav-leaf' + (g.soon ? " soon" : "") + '" href="' + (g.href || "#") + '"' +
          (g.soon ? ' data-soon="1" data-label="' + esc(g.group) + '"' : "") + ">" +
          icon(g.icon, 16) + '<span class="nav-label">' + esc(g.group) + "</span>" +
          (g.soon ? '<span class="nav-soon">规划</span>' : "") +
          "</a>"
        );
      }
      var items = (g.items || []).filter(function (it) {
        return !it.levels || it.levels.indexOf(state.level) !== -1;
      });
      if (!items.length) return "";
      var openMap = navOpenState();
      var open = Object.prototype.hasOwnProperty.call(openMap, g.key)
        ? openMap[g.key]
        : items.some(function (it) { return it.key === opts.active; });
      if (items.some(function (it) { return (it.children || []).some(function (c) { return c.key === opts.active; }); })) open = true;
      var allSoon = items.every(function (it) { return it.soon; });
      var children = items
        .map(function (it) {
          if (it.children) {
            var selected = it.children.some(function (c) { return c.key === opts.active; });
            var links = it.children.map(function (c) {
              var current = c.key === opts.active;
              return '<a class="nav-item' + (current ? ' active' : '') + '" href="' + esc(c.href) + '"' + (current ? ' aria-current="page"' : '') + '>' + esc(c.label) + '</a>';
            }).join("");
            return '<details class="forecast-nav"' + (selected ? ' open' : '') + '><summary class="nav-item">' + icon(it.icon,16) + esc(it.label) + '</summary>' + links + '</details>';
          }
          var active = it.key === opts.active ? " active" : "";
          var count = opts.badges && opts.badges[it.key] ? '<span class="badge-count">' + opts.badges[it.key] + "</span>" : "";
          return (
            '<a class="nav-item' + active + (it.soon ? " soon" : "") + '" href="' + (it.soon ? "#" : it.href) + '"' +
            (it.soon ? ' data-soon="1" data-label="' + esc(it.label) + '"' : "") + ">" +
            icon(it.icon, 16) + '<span class="nav-label">' + esc(it.label) + "</span>" +
            (it.soon ? '<span class="nav-soon">规划</span>' : "") + count +
            "</a>"
          );
        })
        .join("");
      return (
        '<div class="nav-group' + (open ? " open" : "") + '" data-key="' + g.key + '">' +
        '<button class="nav-group-title" type="button" aria-expanded="' + (open ? "true" : "false") + '">' +
        icon(g.icon, 16) + '<span class="nav-label">' + esc(g.group) + "</span>" +
        (allSoon ? '<span class="nav-soon">规划</span>' : "") +
        '<span class="nav-chevron">' + icon("chevron-down", 14) + "</span>" +
        "</button>" +
        '<div class="nav-sub"><div class="nav-sub-inner">' + children + "</div></div>" +
        "</div>"
      );
    }).join("");

    var lines = (window.MOCK && window.MOCK.lines) || [];
    var lineOpts = lines
      .map(function (l) {
        return '<option value="' + l.line_id + '"' + (l.line_id === state.line ? " selected" : "") + ">" + esc(l.line_name) + "</option>";
      })
      .join("");

    shell.innerHTML =
      '<div class="app">' +
      '<aside class="sidebar" id="sidebar">' +
      '<div class="brand"><span class="logo">' + icon("gauge", 18) + '</span><span class="brand-text">xxx地铁能源管理平台<small>线网能源管理系统 · 二期原型</small></span></div>' +
      '<nav class="nav">' + navHtml + "</nav>" +
      '<div class="sidebar-footer"><span class="user-avatar">' + icon("user", 15) + '</span><span class="user-meta">运维管理员 · 王工</span></div>' +
      "</aside>" +
      '<div class="main">' +
      '<header class="topbar">' +
      '<button class="icon-btn" id="sidebar-toggle" title="收起/展开侧栏">' + icon("panel-left", 16) + "</button>" +
      '<div class="crumbs-top">' + crumbHtml + "</div>" +
      '<div class="topbar-right">' +
      '<span class="live-pill" title="NOCC 数据湖实时接入 · 刷新周期 ≤5s"><span class="live-dot"></span>NOCC 实时感知</span>' +
      '<select class="select" id="line-select" title="选择线路"' + (state.level === "network" ? ' style="display:none"' : "") + ">" + lineOpts + "</select>" +
      '<div class="segmented" role="group" aria-label="层级切换">' +
      '<button data-level="network" class="' + (state.level === "network" ? "active" : "") + '">线网级</button>' +
      '<button data-level="line" class="' + (state.level === "line" ? "active" : "") + '">线路级</button>' +
      "</div>" +
      '<a class="btn btn-primary btn-sm portal-link" href="../index.html" aria-label="返回门户" title="返回门户">' + icon("undo-2", 14) + '<span>返回门户</span></a>' +
      "</div>" +
      "</header>" +
      '<main class="content" id="page-content"></main>' +
      "</div></div>";

    shell.querySelectorAll(".segmented button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.level = btn.dataset.level;
        localStorage.setItem(LS_LEVEL, state.level);
        renderShell(opts);
        document.dispatchEvent(new CustomEvent("app:levelchange", { detail: state }));
      });
    });

    var lineSel = document.getElementById("line-select");
    if (lineSel) {
      lineSel.addEventListener("change", function () {
        state.line = lineSel.value;
        localStorage.setItem(LS_LINE, state.line);
        renderShell(opts);
        document.dispatchEvent(new CustomEvent("app:levelchange", { detail: state }));
      });
    }

    var toggle = document.getElementById("sidebar-toggle");
    if (toggle) {
      toggle.addEventListener("click", function () {
        document.getElementById("sidebar").classList.toggle("collapsed");
        setTimeout(function () {
          if (window.EUI && window.EUI.resizeAll) window.EUI.resizeAll();
          window.dispatchEvent(new Event("resize"));
        }, 230);
      });
    }

    shell.querySelectorAll(".nav-group-title").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var group = btn.closest(".nav-group");
        var open = group.classList.toggle("open");
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        var openMap = navOpenState();
        openMap[group.dataset.key] = open;
        localStorage.setItem("sm-nav-open", JSON.stringify(openMap));
      });
    });

    shell.querySelectorAll('.nav-item[data-soon="1"]').forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        toast("「" + (a.dataset.label || "") + "」将在对应模块批次开发", "warn", "info");
      });
    });

    applyCompactNav();
  }

  /* 窄屏（≤1024px）强制收起侧栏为图标态，与手动收起共用 nav-compact 样式 */
  function applyCompactNav() {
    if (!window.matchMedia) return;
    var sidebarEl = document.getElementById("sidebar");
    if (!sidebarEl) return;
    if (window.matchMedia("(max-width: 1024px)").matches) sidebarEl.classList.add("nav-compact");
    else sidebarEl.classList.remove("nav-compact");
  }
  if (window.matchMedia) {
    var mqCompact = window.matchMedia("(max-width: 1024px)");
    if (mqCompact.addEventListener) mqCompact.addEventListener("change", applyCompactNav);
    else if (mqCompact.addListener) mqCompact.addListener(applyCompactNav);
  }

  /* ---------- Toast ---------- */
  function toast(msg, type, iconName) {
    var root = document.getElementById("toast-root");
    if (!root) return;
    var el = document.createElement("div");
    el.className = "toast " + (type || "success");
    el.innerHTML = icon(iconName || (type === "warn" ? "alert-triangle" : "check-circle"), 16) + "<span>" + esc(msg) + "</span>";
    root.appendChild(el);
    setTimeout(function () {
      el.style.opacity = "0";
      el.style.transition = "opacity 200ms ease";
      setTimeout(function () { el.remove(); }, 220);
    }, 3200);
  }

  /* ---------- 弹窗 ---------- */
  function modal(cfg) {
    var root = document.getElementById("modal-root");
    if (!root) return { close: function () {} };
    var overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    var iconKind = cfg.iconKind || "lock";
    var mIcon = cfg.icon ? '<div class="m-icon ' + iconKind + '">' + icon(cfg.icon, 18) + "</div>" : "";
    overlay.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(cfg.title || "对话框") + '">' +
      '<div class="modal-head">' + mIcon + '<h3 class="modal-title">' + esc(cfg.title || "") + "</h3>" +
      '<button class="modal-close" aria-label="关闭">' + icon("x", 16) + "</button></div>" +
      '<div class="modal-body">' + (cfg.body || "") + "</div>" +
      '<div class="modal-foot">' + (cfg.actions || "") + "</div>" +
      "</div>";

    function close() { overlay.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }

    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
    overlay.querySelector(".modal-close").addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    root.appendChild(overlay);

    var api = { close: close, el: overlay };
    if (cfg.onReady) cfg.onReady(api);
    return api;
  }

  /* 权限校验弹窗（演示） */
  function authModal(opts, onApproved) {
    opts = opts || {};
    var inputId = "auth-input-" + Date.now();
    modal({
      title: opts.title || "权限校验",
      icon: "lock",
      iconKind: "lock",
      body:
        '<p>' + esc(opts.desc || "该操作涉及计量数据变更，需授权后执行。") + "</p>" +
        '<div class="form-row"><label class="f-label" for="' + inputId + '">审批口令（演示：任意输入）</label>' +
        '<input class="input" id="' + inputId + '" type="password" placeholder="请输入审批口令" style="width:100%"></div>' +
        '<p class="help">操作将记录至审计日志，可追溯（等保三级要求）。</p>',
      actions:
        '<button class="btn btn-ghost" data-act="cancel">取消</button>' +
        '<button class="btn btn-primary" data-act="ok">提交审批</button>',
      onReady: function (api) {
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="ok"]').addEventListener("click", function () {
          var v = api.el.querySelector("#" + inputId).value;
          if (!v) {
            toast("请输入审批口令", "warn");
            return;
          }
          api.close();
          toast(opts.okMsg || "审批已提交，操作待授权执行（演示）", "success");
          if (onApproved) onApproved();
        });
      },
    });
  }

  /* ---------- 通用工具 ---------- */
  function qs(name) {
    return new URLSearchParams(location.search).get(name);
  }
  function positionChartTip(tip, x, y) {
    var gap = 8;
    var parent = tip.offsetParent;
    var bounds = parent.getBoundingClientRect();
    var originX = bounds.left + parent.clientLeft;
    var originY = bounds.top + parent.clientTop;
    var viewport = document.documentElement;
    var topbar = document.querySelector(".topbar");
    var minY = Math.max(0, topbar ? topbar.getBoundingClientRect().bottom : 0, originY) + gap;
    var maxY = Math.min(viewport.clientHeight, originY + parent.clientHeight) - tip.offsetHeight - gap;
    var maxX = Math.min(viewport.clientWidth, originX + parent.clientWidth) - tip.offsetWidth - gap;
    var left = x + gap <= maxX ? x + gap : x - tip.offsetWidth - gap;
    var top = y - tip.offsetHeight - gap >= minY ? y - tip.offsetHeight - gap : y + gap;
    tip.style.left = (Math.max(originX + gap, Math.min(left, maxX)) - originX) + "px";
    tip.style.top = (Math.max(minY, Math.min(top, maxY)) - originY) + "px";
  }
  function maps() {
    var LINE = {}, LOC = {}, SYS = {};
    var M = window.MOCK || {};
    (M.lines || []).forEach(function (l) { LINE[l.line_id] = l; });
    (M.locations || []).forEach(function (l) { LOC[l.location_id] = l; });
    (M.systems || []).forEach(function (s) { SYS[s.system_code] = s; });
    return { LINE: LINE, LOC: LOC, SYS: SYS };
  }
  function verifyInfo(m, today) {
    today = today || new Date();
    var next = new Date(m.next_verify_date + "T00:00:00+08:00");
    var d = Math.round((next - today) / 86400000);
    if (d < 0) return { cls: "alarm", icon: "octagon-alert", label: "已超期 " + -d + " 天", days: d };
    if (d <= 30) return { cls: "warning", icon: "alert-triangle", label: d + " 天后到期", days: d };
    if (d <= 90) return { cls: "normal", icon: "shield-check", label: "有效 · " + d + " 天后到期", days: d };
    return { cls: "normal", icon: "shield-check", label: "有效", days: d };
  }

  /* ---------- 右侧抽屉 ---------- */
  function drawer(cfg) {
    var root = document.getElementById("modal-root");
    if (!root) return { close: function () {} };
    var overlay = document.createElement("div");
    overlay.className = "drawer-overlay";
    overlay.innerHTML =
      '<aside class="drawer" role="dialog" aria-modal="true" aria-label="' + esc(cfg.title || "面板") + '">' +
      '<div class="drawer-head"><h3 class="drawer-title">' + (cfg.icon ? icon(cfg.icon, 16) : "") + esc(cfg.title || "") + "</h3>" +
      '<button class="modal-close" aria-label="关闭">' + icon("x", 16) + "</button></div>" +
      '<div class="drawer-body">' + (cfg.body || "") + "</div>" +
      '<div class="drawer-foot">' + (cfg.actions || "") + "</div>" +
      "</aside>";
    function close() { overlay.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
    overlay.querySelector(".modal-close").addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    root.appendChild(overlay);
    var api = { close: close, el: overlay };
    if (cfg.onReady) cfg.onReady(api);
    return api;
  }

  /* ---------- 确认弹窗 ---------- */
  function confirmBox(cfg) {
    return modal({
      title: cfg.title || "确认操作",
      icon: cfg.icon || "info",
      iconKind: cfg.danger ? "warn" : "lock",
      body: cfg.body || "",
      actions:
        '<button class="btn btn-ghost" data-act="cancel">取消</button>' +
        '<button class="btn ' + (cfg.danger ? "btn-danger" : "btn-primary") + '" data-act="ok">' + esc(cfg.okText || "确认") + "</button>",
      onReady: function (api) {
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="ok"]').addEventListener("click", function () {
          api.close();
          if (cfg.onOk) cfg.onOk();
        });
      },
    });
  }

  window.APP = {
    state: state,
    esc: esc,
    icon: icon,
    lineName: lineName,
    renderShell: renderShell,
    toast: toast,
    modal: modal,
    authModal: authModal,
    qs: qs,
    positionChartTip: positionChartTip,
    maps: maps,
    verifyInfo: verifyInfo,
    drawer: drawer,
    confirmBox: confirmBox,
  };
})();
