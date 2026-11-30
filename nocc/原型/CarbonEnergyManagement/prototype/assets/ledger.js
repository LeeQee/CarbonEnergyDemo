/* 页面：表计管理 · 台账列表（meter-ledger.html） */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var TODAY = new Date("2026-11-27T00:00:00+08:00");

  var SYS = {};
  M.systems.forEach(function (s) { SYS[s.system_code] = s.system_name; });
  var LOC = {};
  M.locations.forEach(function (l) { LOC[l.location_id] = l; });
  var LINE = {};
  M.lines.forEach(function (l) { LINE[l.line_id] = l; });

  var TYPE_ICONS = {
    "智能电表": "zap", "水表": "droplets", "燃气表": "flame",
    "冷热量表": "thermometer", "环境传感器": "radio", "光伏表计": "sun",
  };
  var TYPE_UNITS = { "水表": "m³", "燃气表": "m³", "冷热量表": "GJ" };

  var state = {
    filters: { location: "", system: "", type: "", status: "", q: "", abnormal: false },
    page: 1,
    pageSize: 20,
    selected: {},
  };

  function scopeMeters() {
    var list = M.meters.slice();
    if (APP.state.level === "line") list = list.filter(function (m) { return m.line_id === APP.state.line; });
    return list;
  }
  function filteredMeters() {
    var f = state.filters;
    return scopeMeters().filter(function (m) {
      if (f.location && m.location_id !== f.location) return false;
      if (f.system && m.system_code !== f.system) return false;
      if (f.type && m.meter_type !== f.type) return false;
      if (f.status && m.status !== f.status) return false;
      if (f.q) {
        var q = f.q.toLowerCase();
        if (m.meter_id.toLowerCase().indexOf(q) < 0 && m.meter_name.toLowerCase().indexOf(q) < 0) return false;
      }
      if (f.abnormal && m.online_status !== "离线" && m.quality_status !== "可疑") return false;
      return true;
    });
  }
  function unitOf(m) {
    if (m.system_code === "PQ") return "";
    return TYPE_UNITS[m.meter_type] || "kWh";
  }
  function fmtDuration(min) {
    if (min < 60) return min + " 分钟";
    if (min < 1440) return Math.floor(min / 60) + " 小时 " + (min % 60) + " 分";
    return Math.floor(min / 1440) + " 天 " + Math.floor((min % 1440) / 60) + " 小时";
  }
  function verifyInfo(m) {
    var next = new Date(m.next_verify_date + "T00:00:00+08:00");
    var d = Math.round((next - TODAY) / 86400000);
    if (d < 0) return { cls: "alarm", icon: "octagon-alert", label: "已超期 " + -d + " 天" };
    if (d <= 30) return { cls: "warning", icon: "alert-triangle", label: d + " 天后到期" };
    if (d <= 90) return { cls: "normal", icon: "shield-check", label: "有效 · " + d + " 天后到期" };
    return { cls: "normal", icon: "shield-check", label: "有效" };
  }
  function badge(cls, iconName, text, tip) {
    return '<span class="badge badge-' + cls + '"' + (tip ? ' title="' + esc(tip) + '"' : "") + ">" + icon(iconName, 13) + esc(text) + "</span>";
  }
  function statusBadge(m) {
    if (m.status === "停用") return badge("maintenance", "wrench", "停用");
    if (m.status === "故障") return badge("alarm", "octagon-alert", "故障");
    if (m.status === "报废") return badge("offline", "unplug", "报废");
    if (m.online_status === "离线") return badge("offline", "unplug", "离线", "离线时长 " + fmtDuration(m.offline_duration));
    return badge("normal", "wifi", "在线");
  }
  function qualityBadge(m) {
    if (m.quality_status === "可疑") {
      var types = (m.active_quality_types || []).join("、");
      return badge("alarm", "octagon-alert", "可疑", "异常类型：" + types);
    }
    return badge("normal", "check-circle", "正常");
  }

  /* ---------- 渲染 ---------- */
  function renderPage() {
    var content = $("#page-content");
    if (!content) return;
    var lv = APP.state.level;
    var lineLabel = lv === "line" ? LINE[APP.state.line].line_name : "全线路";

    var head =
      '<div class="page-head">' +
      '<h1 class="page-title">表计台账</h1>' +
      '<span class="level-badge ' + (lv === "network" ? "network" : "line") + '">' +
      icon(lv === "network" ? "database" : "layout-grid", 13) + (lv === "network" ? "线网级 · 全线路" : "线路级 · " + lineLabel) +
      "</span>" +
      '<div class="actions">' +
      '<a class="btn btn-primary" href="meter-form.html?mode=new">' + icon("plus", 14) + "新增表计</a>" +
      '<button class="btn btn-secondary" id="btn-export">' + icon("download", 14) + "导出" + "</button>" +
      "</div></div>";

    content.innerHTML = head + kpiHtml(lineLabel) + filterHtml() + crumbsHtml() + toolbarHtml() + tableHtml() + paginationHtml();
    bindEvents();
  }

  function kpiHtml(lineLabel) {
    var list = filteredMeters();
    var scopedLocs = new Set(list.map(function (m) { return m.location_id; })).size;
    var total = list.length;
    var online = list.filter(function (m) { return m.online_status === "在线" && m.status === "运行"; }).length;
    var offline = list.filter(function (m) { return m.online_status === "离线"; }).length;
    var abnormal = list.filter(function (m) { return m.quality_status === "可疑"; }).length;
    var due = list.filter(function (m) { return verifyInfo(m).cls !== "normal" || m.next_verify_date <= addDays(90); }).length;
    var rate = total ? (online / total) * 100 : 0;

    function addDays(n) { var d = new Date(TODAY); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
    var pct = rate.toFixed(1);
    var circ = 106.8;
    var ok = rate >= 99.9;
    var okTxt = ok ? "达标" : "未达标";
    var f = state.filters;
    var hasFilter = !!(f.location || f.system || f.type || f.status || f.q || f.abnormal);
    var totalLabel = hasFilter ? "筛选结果" : "表计总数";

    return (
      '<div class="kpi-grid">' +
      '<div class="kpi"><span class="kpi-label">' + icon("gauge", 13) + totalLabel + '</span><div class="kpi-body"><span class="kpi-value mono">' + total + '</span></div><span class="kpi-sub">' + lineLabel + " · " + scopedLocs + " 个场站</span></div>" +
      '<div class="kpi normal"><span class="kpi-label">' + icon("wifi", 13) + '在线率</span><div class="kpi-body"><span class="kpi-value mono">' + pct + '<small>%</small></span>' +
      '<svg class="donut" width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle class="track" cx="20" cy="20" r="17" fill="none" stroke-width="5"/><circle class="val" cx="20" cy="20" r="17" fill="none" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + (circ * rate / 100).toFixed(1) + " " + circ.toFixed(1) + '"/></svg></div>' +
      '<span class="kpi-sub">红线 99.9% · ' + (ok ? '<span class="txt-ok">' : '<span class="txt-danger">') + okTxt + "</span></span></div>" +
      '<div class="kpi offline"><span class="kpi-label">' + icon("unplug", 13) + '离线表计</span><div class="kpi-body"><span class="kpi-value mono">' + offline + '<small>块</small></span></div><span class="kpi-sub">自动报警已推送</span></div>' +
      '<div class="kpi ' + (abnormal ? "danger" : "") + '"><span class="kpi-label">' + icon("octagon-alert", 13) + '数据质量异常</span><div class="kpi-body"><span class="kpi-value mono">' + abnormal + '<small>块</small></span></div><span class="kpi-sub">突变 / 负值 / 空值 / 满码</span></div>' +
      '<div class="kpi ' + (due ? "warning" : "") + '"><span class="kpi-label">' + icon("shield-check", 13) + '检定到期（90 天内）</span><div class="kpi-body"><span class="kpi-value mono">' + due + '<small>块</small></span></div><span class="kpi-sub">含已超期表计</span></div>' +
      "</div>"
    );
  }

  function filterHtml() {
    var f = state.filters;
    var locOpts = "";
    var locList = M.locations.slice();
    if (APP.state.level === "line") locList = locList.filter(function (l) { return l.line_id === APP.state.line; });
    var curLine = "";
    locList.forEach(function (l) {
      if (l.line_id !== curLine) {
        if (curLine) locOpts += "</optgroup>";
        locOpts += '<optgroup label="' + esc(LINE[l.line_id].line_name) + '">';
        curLine = l.line_id;
      }
      locOpts += '<option value="' + l.location_id + '"' + (f.location === l.location_id ? " selected" : "") + ">" + esc(l.location_name) + "（" + esc(l.location_type) + "）</option>";
    });
    if (curLine) locOpts += "</optgroup>";

    var types = [];
    M.meters.forEach(function (m) { if (types.indexOf(m.meter_type) < 0) types.push(m.meter_type); });
    var statuses = ["运行", "停用", "故障", "报废"];

    return (
      '<div class="card">' +
      '<div class="filter-bar">' +
      '<select class="select" id="f-location" aria-label="场站筛选"><option value="">全部场站</option>' + locOpts + "</select>" +
      '<select class="select" id="f-system" aria-label="系统环节筛选"><option value="">全部系统环节</option>' +
      M.systems.map(function (s) { return '<option value="' + s.system_code + '"' + (f.system === s.system_code ? " selected" : "") + ">" + esc(s.system_name) + "</option>"; }).join("") + "</select>" +
      '<select class="select" id="f-type" aria-label="表计类型筛选"><option value="">全部类型</option>' +
      types.map(function (t) { return '<option value="' + t + '"' + (f.type === t ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("") + "</select>" +
      '<select class="select" id="f-status" aria-label="表计状态筛选"><option value="">全部状态</option>' +
      statuses.map(function (s) { return '<option value="' + s + '"' + (f.status === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select>" +
      '<span class="search-wrap">' + icon("search", 14) + '<input class="input" id="f-q" type="search" placeholder="搜索编号 / 名称" value="' + esc(f.q) + '" aria-label="搜索"></span>' +
      '<button class="chip-toggle' + (f.abnormal ? " on" : "") + '" id="f-abnormal">' + icon("octagon-alert", 14) + "仅看异常</button>" +
      '<button class="btn btn-ghost btn-sm" id="f-reset">' + icon("refresh-cw", 13) + "重置</button>" +
      "</div></div>"
    );
  }

  function crumbsHtml() {
    var f = state.filters;
    var parts = [{ key: "root", label: "线网" }];
    if (APP.state.level === "line") parts.push({ key: "line", label: LINE[APP.state.line].line_name });
    if (f.location) parts.push({ key: "location", label: LOC[f.location].location_name });
    if (f.system) parts.push({ key: "system", label: SYS[f.system] });
    return (
      '<div class="crumbs" role="navigation" aria-label="层级钻取路径">' +
      parts.map(function (p, i) {
        var isLast = i === parts.length - 1;
        var sep = i > 0 ? '<span class="sep">' + icon("chevron-right", 14) + "</span>" : "";
        return sep + '<button class="crumb' + (isLast ? " current" : "") + '" data-crumb="' + p.key + '"' + (isLast ? " disabled" : "") + ">" + esc(p.label) + "</button>";
      }).join("") +
      '<span class="hint">线网—线路—车站—系统—回路—设备 六级穿透 · 点击节点回退层级</span>' +
      "</div>"
    );
  }

  function toolbarHtml() {
    var n = Object.keys(state.selected).length;
    if (!n) return "";
    return (
      '<div class="table-toolbar"><span class="sel-info">已选 <strong>' + n + '</strong> 块表计</span>' +
      '<button class="btn btn-primary btn-sm" id="batch-read">' + icon("lock", 13) + "批量召测</button>" +
      '<button class="btn btn-secondary btn-sm" id="batch-export">' + icon("download", 13) + "导出所选</button>" +
      '<button class="btn btn-ghost btn-sm" id="batch-clear">取消选择</button></div>'
    );
  }

  function tableHtml() {
    var list = filteredMeters();
    var totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    var start = (state.page - 1) * state.pageSize;
    var rows = list.slice(start, start + state.pageSize);

    var head =
      "<thead><tr>" +
      '<th style="width:32px"><input type="checkbox" id="check-all" aria-label="全选本页"></th>' +
      "<th>表计编号</th><th>名称</th><th>类型</th><th>线路</th><th>场站</th><th>系统环节</th><th>回路 · 设备</th><th>协议</th><th>采集周期</th><th>在线状态</th><th>数据质量</th><th>检定状态</th><th style='width:110px'>操作</th>" +
      "</tr></thead>";

    var body;
    if (!rows.length) {
      body = '<tbody><tr><td colspan="14"><div class="empty-state">' + icon("search", 22) + "<p>无匹配表计，请调整筛选条件</p></div></td></tr></tbody>";
    } else {
      body = "<tbody>" + rows.map(rowHtml).join("") + "</tbody>";
    }
    return '<div class="table-wrap"><table class="table" aria-label="表计台账列表">' + head + body + "</table></div>";
  }

  function rowHtml(m) {
    var loc = LOC[m.location_id];
    var v = verifyInfo(m);
    var isSel = state.selected[m.meter_id] ? " selected" : "";
    var typeIcon = TYPE_ICONS[m.meter_type] || "zap";
    var period = m.collect_interval + "s";
    return (
      '<tr data-id="' + esc(m.meter_id) + '" class="' + isSel + '">' +
      '<td><input type="checkbox" class="row-check" data-id="' + esc(m.meter_id) + '"' + (isSel ? " checked" : "") + ' aria-label="选择 ' + esc(m.meter_id) + '"></td>' +
      '<td><a class="meter-link" href="meter-detail.html?id=' + encodeURIComponent(m.meter_id) + '">' + esc(m.meter_id) + "</a></td>" +
      '<td class="ellipsis" title="' + esc(m.meter_name) + '">' + esc(m.meter_name) + "</td>" +
      '<td><span class="badge badge-neutral">' + icon(typeIcon, 13) + esc(m.meter_type) + "</span></td>" +
      "<td>" + esc(LINE[m.line_id].line_name) + "</td>" +
      "<td>" + esc(loc.location_name) + '<span class="sub-line">' + esc(loc.location_type) + "</span></td>" +
      '<td class="ellipsis" title="' + esc(SYS[m.system_code]) + '">' + esc(SYS[m.system_code]) + "</td>" +
      "<td>" + esc(m.circuit_id.split("-").slice(-2).join("-")) + '<span class="sub-line">' + esc(m.device_name) + "</span></td>" +
      "<td>" + esc(m.protocol) + "</td>" +
      '<td class="num">' + period + '<span class="sub-line" title="差异化配置：' + esc(m.collect_profile) + '">' + esc(m.collect_profile.replace("模板-", "")) + "</span></td>" +
      "<td>" + statusBadge(m) + "</td>" +
      "<td>" + qualityBadge(m) + "</td>" +
      "<td>" + badge(v.cls, v.icon, v.label) + "</td>" +
      '<td><div class="cell-actions">' +
      '<button class="icon-btn" data-act="view" data-id="' + esc(m.meter_id) + '" title="查看详情">' + icon("eye", 15) + "</button>" +
      '<button class="icon-btn" data-act="edit" data-id="' + esc(m.meter_id) + '" title="编辑">' + icon("pencil", 15) + "</button>" +
      '<button class="icon-btn" data-act="read" data-id="' + esc(m.meter_id) + '" title="远程抄表">' + icon("refresh-cw", 15) + "</button>" +
      "</div></td></tr>"
    );
  }

  function paginationHtml() {
    var list = filteredMeters();
    var totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
    var html = '<span class="pg-info">共 ' + list.length + " 条 · 第 " + state.page + " / " + totalPages + " 页</span>";
    html += '<button class="pg-btn" data-pg="prev"' + (state.page <= 1 ? " disabled" : "") + ">" + icon("chevron-left", 14) + "</button>";
    for (var i = 1; i <= totalPages; i++) {
      if (totalPages > 7 && i > 2 && i < totalPages - 1 && Math.abs(i - state.page) > 1) {
        if (i === 3) html += '<span style="padding:0 4px;color:var(--color-muted-foreground)">…</span>';
        continue;
      }
      html += '<button class="pg-btn' + (i === state.page ? " active" : "") + '" data-pg="' + i + '">' + i + "</button>";
    }
    html += '<button class="pg-btn" data-pg="next"' + (state.page >= totalPages ? " disabled" : "") + ">" + icon("chevron-right", 14) + "</button>";
    return '<div class="pagination">' + html + "</div>";
  }

  /* ---------- 事件 ---------- */
  function bindEvents() {
    $("#btn-export").addEventListener("click", function () {
      APP.toast("已导出当前筛选结果 " + filteredMeters().length + " 条（演示）", "success");
    });
    $("#f-location").addEventListener("change", function (e) { state.filters.location = e.target.value; state.page = 1; renderPage(); });
    $("#f-system").addEventListener("change", function (e) { state.filters.system = e.target.value; state.page = 1; renderPage(); });
    $("#f-type").addEventListener("change", function (e) { state.filters.type = e.target.value; state.page = 1; renderPage(); });
    $("#f-status").addEventListener("change", function (e) { state.filters.status = e.target.value; state.page = 1; renderPage(); });
    var q = $("#f-q");
    var qTimer;
    q.addEventListener("input", function () {
      clearTimeout(qTimer);
      qTimer = setTimeout(function () { state.filters.q = q.value.trim(); state.page = 1; renderPage(); }, 250);
    });
    $("#f-abnormal").addEventListener("click", function () { state.filters.abnormal = !state.filters.abnormal; state.page = 1; renderPage(); });
    $("#f-reset").addEventListener("click", function () {
      state.filters = { location: "", system: "", type: "", status: "", q: "", abnormal: false };
      state.page = 1; state.selected = {};
      renderPage();
    });

    document.querySelectorAll(".crumb[data-crumb]").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.dataset.crumb;
        if (k === "root") state.filters = { location: "", system: "", type: "", status: "", q: "", abnormal: false };
        else if (k === "line") { state.filters.location = ""; state.filters.system = ""; }
        else if (k === "location") state.filters.system = "";
        state.page = 1;
        renderPage();
      });
    });

    var checkAll = $("#check-all");
    checkAll.addEventListener("change", function () {
      var rows = filteredMeters().slice((state.page - 1) * state.pageSize, state.page * state.pageSize);
      rows.forEach(function (m) {
        if (checkAll.checked) state.selected[m.meter_id] = true;
        else delete state.selected[m.meter_id];
      });
      renderPage();
    });

    var wrap = document.querySelector(".table-wrap");
    if (wrap) {
      wrap.addEventListener("change", function (e) {
        var cb = e.target.closest(".row-check");
        if (!cb) return;
        if (cb.checked) state.selected[cb.dataset.id] = true;
        else delete state.selected[cb.dataset.id];
        renderPage();
      });
      wrap.addEventListener("click", function (e) {
        var btn = e.target.closest("button[data-act]");
        if (btn) {
          e.stopPropagation();
          var id = btn.dataset.id;
          if (btn.dataset.act === "view") location.href = "meter-detail.html?id=" + encodeURIComponent(id);
          else if (btn.dataset.act === "edit") location.href = "meter-form.html?mode=edit&id=" + encodeURIComponent(id);
          else if (btn.dataset.act === "read") openReadModal(id);
          return;
        }
        if (e.target.closest("a, input, label")) return;
        var tr = e.target.closest("tr[data-id]");
        if (tr) location.href = "meter-detail.html?id=" + encodeURIComponent(tr.dataset.id);
      });
    }

    var toolbar = document.querySelector(".table-toolbar");
    if (toolbar) {
      toolbar.querySelector("#batch-read").addEventListener("click", function () {
        var n = Object.keys(state.selected).length;
        APP.authModal(
          { desc: "即将对 " + n + " 块表计执行批量召测，该操作需授权。", okMsg: "批量召测审批已提交（" + n + " 块表计，演示）" },
          function () { state.selected = {}; renderPage(); }
        );
      });
      toolbar.querySelector("#batch-export").addEventListener("click", function () {
        APP.toast("已导出所选 " + Object.keys(state.selected).length + " 条（演示）", "success");
      });
      toolbar.querySelector("#batch-clear").addEventListener("click", function () {
        state.selected = {}; renderPage();
      });
    }

    document.querySelectorAll(".pg-btn[data-pg]").forEach(function (b) {
      b.addEventListener("click", function () {
        var v = b.dataset.pg;
        var totalPages = Math.max(1, Math.ceil(filteredMeters().length / state.pageSize));
        if (v === "prev" && state.page > 1) state.page--;
        else if (v === "next" && state.page < totalPages) state.page++;
        else if (v !== "prev" && v !== "next") state.page = +v;
        renderPage();
      });
    });
  }

  /* ---------- 远程抄表弹窗 ---------- */
  function openReadModal(id) {
    var m = M.meters.find(function (x) { return x.meter_id === id; });
    if (!m) return;
    var lastVals = M.readingsDaily[id] || [];
    var last = null;
    for (var i = lastVals.length - 1; i >= 0; i--) { if (lastVals[i] != null) { last = lastVals[i]; break; } }
    var unit = unitOf(m);
    var unitText = unit ? " " + unit : "";

    APP.modal({
      title: "远程抄表",
      icon: "refresh-cw",
      iconKind: "lock",
      body:
        '<dl class="kv-list">' +
        "<dt>表计编号</dt><dd class='mono'>" + esc(m.meter_id) + "</dd>" +
        "<dt>表计名称</dt><dd>" + esc(m.meter_name) + "</dd>" +
        "<dt>通信协议</dt><dd>" + esc(m.protocol) + " · 地址 " + esc(m.meter_addr) + "</dd>" +
        "<dt>最近读数</dt><dd class='mono'>" + (last == null ? "无有效数据" : last.toLocaleString() + unitText) + "</dd>" +
        "</dl>" +
        '<div class="form-row" style="margin-top:12px"><label class="f-label">抄表项</label>' +
        '<label style="margin-right:16px;font-size:13px"><input type="radio" name="read-item" value="当前读数" checked> 当前读数</label>' +
        '<label style="font-size:13px"><input type="radio" name="read-item" value="冻结数据"> 冻结数据（' + esc(m.freeze_interval) + "）</label></div>" +
        '<div id="read-result" style="display:none;margin-top:8px;padding:10px 12px;background:#F0FDF9;border:1px solid var(--color-border);border-radius:8px;font-size:13px"></div>',
      actions:
        '<button class="btn btn-ghost" data-act="cancel">关闭</button>' +
        '<button class="btn btn-primary" data-act="go">' + icon("refresh-cw", 13) + "执行抄表</button>",
      onReady: function (api) {
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="go"]').addEventListener("click", function () {
          var item = api.el.querySelector('input[name="read-item"]:checked').value;
          var box = api.el.querySelector("#read-result");
          var v = last == null ? "—" : (last + (item === "当前读数" ? 0 : 0.4)).toFixed(1);
          box.style.display = "block";
          box.innerHTML =
            '<strong>' + esc(item) + "结果</strong><br>" +
            '<span class="mono" style="font-size:16px;font-weight:600">' + esc(v) + esc(unitText) + "</span><br>" +
            '<span style="color:var(--color-muted-foreground)">采集时间 ' + esc("2026-11-26 09:15:00") + " · 采集周期 " + m.collect_interval + "s · 链路正常</span>";
          APP.toast("抄表成功：" + m.meter_id + " " + v + unitText, "success");
        });
      },
    });
  }

  /* ---------- 启动 ---------- */
  APP.renderShell({ active: "ledger", title: "台账列表" });
  renderPage();
  document.addEventListener("app:levelchange", renderPage);
})();
