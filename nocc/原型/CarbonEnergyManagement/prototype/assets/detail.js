/* 页面：表计管理 · 表计详情（meter-detail.html） */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var mp = APP.maps();
  var LINE = mp.LINE, LOC = mp.LOC, SYS = mp.SYS;
  var TODAY = new Date("2026-11-27T00:00:00+08:00");
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var meterId = APP.qs("id") || "01DJY-HV-001";
  var meter = M.meters.find(function (m) { return m.meter_id === meterId; });
  if (!meter) meter = M.meters[0];
  var loc = LOC[meter.location_id];
  var circuit = (M.circuits || []).find(function (c) { return c.circuit_id === meter.circuit_id; }) || { voltage_level: "AC400V", circuit_name: meter.circuit_id };

  var TAB_DEFS = [
    { key: "base", label: "基础信息" },
    { key: "location", label: "位置层级" },
    { key: "comm", label: "通信参数" },
    { key: "measure", label: "测量参数" },
    { key: "collect", label: "采集参数" },
    { key: "status", label: "运行状态" },
    { key: "quality", label: "数据质量" },
    { key: "verify", label: "检定履历" },
    { key: "archive", label: "电子档案" },
  ];
  var curTab = (location.hash || "").replace("#", "") || "base";
  if (!TAB_DEFS.some(function (t) { return t.key === curTab; })) curTab = "base";

  function fmtDT(s) {
    if (!s) return "—";
    return String(s).replace("T", " ").slice(0, 16);
  }
  function kv(k, v) {
    return '<div class="kv-item"><span class="k">' + esc(k) + '</span><span class="v">' + v + "</span></div>";
  }
  function dkv(k, v) {
    return "<dt>" + esc(k) + "</dt><dd>" + v + "</dd>";
  }
  function badge(cls, iconName, text, tip) {
    return '<span class="badge badge-' + cls + '"' + (tip ? ' title="' + esc(tip) + '"' : "") + ">" + icon(iconName, 13) + esc(text) + "</span>";
  }
  function statusBadge() {
    if (meter.status === "停用") return badge("maintenance", "wrench", "停用");
    if (meter.status === "故障") return badge("alarm", "octagon-alert", "故障");
    if (meter.status === "报废") return badge("offline", "unplug", "报废");
    return badge("normal", "check-circle", "运行");
  }
  function qualityBadge() {
    if (meter.quality_status === "可疑") {
      return badge("alarm", "octagon-alert", "数据质量可疑", "异常类型：" + (meter.active_quality_types || []).join("、"));
    }
    return badge("normal", "check-circle", "数据质量正常");
  }
  function verifyBadge() {
    var v = APP.verifyInfo(meter, TODAY);
    return badge(v.cls, v.icon, v.label);
  }

  /* ---------- 头部 ---------- */
  function renderHead() {
    var online = meter.online_status === "在线" ? badge("normal", "wifi", "在线") : badge("offline", "unplug", "离线");
    return (
      '<div class="card detail-head">' +
      '<div style="min-width:0">' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="d-title">' + esc(meter.meter_name) + '</span><span class="d-id">' + esc(meter.meter_id) + "</span></div>" +
      '<div class="d-badges" style="margin-top:8px">' + statusBadge() + online + qualityBadge() + verifyBadge() + "</div>" +
      "</div>" +
      '<div class="actions">' +
      '<a class="btn btn-secondary" href="meter-form.html?mode=edit&id=' + encodeURIComponent(meter.meter_id) + '">' + icon("pencil", 14) + "编辑</a>" +
      '<button class="btn btn-secondary" id="act-read">' + icon("refresh-cw", 14) + "远程抄表</button>" +
      '<button class="btn btn-secondary" id="act-config">' + icon("settings", 14) + "远程配置</button>" +
      '<button class="btn btn-danger" id="act-stop">' + icon("power", 14) + "停用表计</button>" +
      "</div></div>"
    );
  }

  /* ---------- Tab 内容 ---------- */
  function panelBase() {
    return (
      '<h3 class="sec-title">基础信息</h3>' +
      '<div class="kv-grid">' +
      kv("表计编号", '<span class="mono">' + esc(meter.meter_id) + "</span>") +
      kv("表计名称", meter.meter_name) +
      kv("资产编号", '<span class="mono">' + esc(meter.asset_no) + "</span>") +
      kv("表计类型", meter.meter_type) +
      kv("品牌", meter.brand) +
      kv("型号", meter.model) +
      kv("计量系统环节", SYS[meter.system_code] ? SYS[meter.system_code].system_name : meter.system_code) +
      kv("设备名称", meter.device_name) +
      kv("安装日期", meter.install_date) +
      kv("投运日期", meter.commission_date) +
      kv("台账状态", meter.status) +
      kv("检定周期", meter.verify_cycle + " 年") +
      "</div>"
    );
  }

  function panelLocation() {
    var nodes = [
      { icon: "database", label: "线网", sub: "xxx地铁线网" },
      { icon: "layout-grid", label: "线路", sub: LINE[meter.line_id] ? LINE[meter.line_id].line_name : meter.line_id },
      { icon: "map-pin", label: loc.location_type, sub: loc.location_name },
      { icon: "layers", label: "系统环节", sub: SYS[meter.system_code] ? SYS[meter.system_code].system_name : meter.system_code },
      { icon: "git-branch", label: "回路", sub: (circuit.circuit_name || meter.circuit_id) },
      { icon: "server", label: "设备", sub: meter.device_name },
    ];
    var path = nodes
      .map(function (n, i) {
        var arrow = i > 0 ? '<span class="arrow">' + icon("chevron-right", 14) + "</span>" : "";
        return arrow + '<span class="node">' + icon(n.icon, 14) + "<span>" + esc(n.label) + "<small>" + esc(n.sub) + "</small></span></span>";
      })
      .join("");
    return (
      '<h3 class="sec-title">位置层级（线网—线路—车站—系统—回路—设备）</h3>' +
      '<div class="six-path">' + path + "</div>" +
      '<div class="kv-grid">' +
      kv("场站名称", loc.location_name) +
      kv("场站类型", loc.location_type) +
      kv("站型", loc.station_type || "—") +
      kv("埋深", loc.depth ? loc.depth + " m" : "—") +
      kv("屏蔽门形式", loc.platform_door || "—") +
      kv("回路电压等级", circuit.voltage_level) +
      kv("安装位置描述", meter.install_desc) +
      kv("所属线路", LINE[meter.line_id] ? LINE[meter.line_id].line_name : meter.line_id) +
      "</div>"
    );
  }

  function panelComm() {
    var addrLabel = "表地址";
    var addrHint = "";
    if (meter.protocol === "DL/T645") addrHint = "DL/T645 表计地址为 12 位十进制，不足前补 0";
    else if (meter.protocol === "BACnet") { addrLabel = "设备实例号"; addrHint = "BACnet 设备实例号全网唯一"; }
    else if (meter.protocol === "Modbus-RTU") { addrLabel = "从站地址"; addrHint = "Modbus 从站地址范围 1-247"; }
    return (
      '<div class="param-cards">' +
      '<div class="param-card" style="grid-column:span 2"><h4>' + icon("radio", 14) + "通信参数</h4>" +
      '<div class="kv" style="grid-template-columns:100px 1fr">' +
      dkv("通信协议", meter.protocol) +
      dkv(addrLabel, '<span class="mono">' + esc(meter.meter_addr) + "</span>") +
      dkv("端口类型", meter.port_type) +
      dkv("波特率", meter.baud + " bps") +
      dkv("数据位", meter.data_bits) +
      dkv("校验方式", meter.parity) +
      "</div>" +
      (addrHint ? '<p class="help" style="margin-top:8px">' + esc(addrHint) + "</p>" : "") +
      "</div>" +
      "</div>"
    );
  }

  function panelMeasure() {
    var ratioText = meter.ct_ratio + " × " + (meter.pt_ratio === "直连" ? "1（直连）" : meter.pt_ratio);
    return (
      '<div class="multiplier-box">' +
      '<span class="mul-value mono">' + meter.multiplier + "</span>" +
      '<span class="mul-formula">倍率 = CT 变比 × PT 变比 = ' + esc(ratioText) + "<br>实际值 = 读数 × 倍率（电能计量核心参数，修改需权限管控）</span>" +
      "</div>" +
      '<div class="param-cards">' +
      '<div class="param-card"><h4>' + icon("zap", 14) + "电压 / 电流</h4><div class='kv'>" +
      dkv("电压量程", meter.vol_range) + dkv("电流量程", meter.cur_range) + "</div></div>" +
      '<div class="param-card"><h4>' + icon("git-branch", 14) + "变比参数</h4><div class='kv'>" +
      dkv("CT 变比", '<span class="mono">' + esc(meter.ct_ratio) + "</span>") +
      dkv("PT 变比", '<span class="mono">' + esc(meter.pt_ratio) + "</span>") +
      dkv("脉冲常数", '<span class="mono">' + meter.pulse_const + "</span>") +
      "</div></div>" +
      "</div>"
    );
  }

  function panelCollect() {
    return (
      '<div class="param-cards">' +
      '<div class="param-card"><h4>' + icon("clock", 14) + "采集周期</h4>" +
      '<div class="kv"><dt>采集周期</dt><dd class="mono">' + meter.collect_interval + " s" + (meter.collect_interval > 10 ? " <span style='color:var(--energy-status-alarm)'>超 10s 红线</span>" : " ≤10s 达标") + "</dd></div>" +
      '<p class="help" style="margin-top:8px">标书红线：采集周期不得大于 10 秒</p></div>' +
      '<div class="param-card"><h4>' + icon("history", 14) + "冻结与上送</h4><div class='kv'>" +
      dkv("冻结周期", meter.freeze_interval) +
      dkv("上送策略", meter.upload_policy) +
      "</div></div>" +
      '<div class="param-card"><h4>' + icon("calendar", 14) + "费率与模板</h4><div class='kv'>" +
      dkv("费率时段", (meter.tariff || []).join(" / ")) +
      dkv("配置模板", meter.collect_profile) +
      "</div></div>" +
      "</div>"
    );
  }

  function panelStatus() {
    var events = (M.statusEvents || []).filter(function (e) { return e.meter_id === meter.meter_id; });
    var cut = new Date(TODAY.getTime() - 7 * 86400000);
    var recent = events.filter(function (e) { return new Date(e.start_time) >= cut; });
    var clsMap = { "离线": "offline", "紧急": "alarm", "重要": "warning", "一般": "" };
    var clsOf = function (e) { return e.event_type === "离线" ? "offline" : clsMap[e.level] || ""; };
    var tl = recent.length
      ? '<div class="timeline">' +
        recent
          .slice()
          .reverse()
          .map(function (e) {
            return (
              '<div class="tl-item ' + clsOf(e) + '">' +
              '<div class="tl-time">' + fmtDT(e.start_time) + "</div>" +
              '<div class="tl-title">' + esc(e.event_type) + " · " + esc(e.level) + "</div>" +
              '<div class="tl-sub">状态：' + esc(e.status) + (e.end_time ? " · 恢复时间 " + fmtDT(e.end_time) : "") + "</div>" +
              "</div>"
            );
          })
          .join("") +
        "</div>"
      : '<div class="empty-state">' + icon("check-circle", 22) + "<p>近 7 天无工况异常事件</p></div>";

    return (
      '<div class="kv-grid" style="margin-bottom:16px">' +
      kv("在线状态", meter.online_status === "在线" ? "在线（最近心跳 " + fmtDT(meter.last_heartbeat) + "）" : "离线") +
      kv("最近心跳", fmtDT(meter.last_heartbeat)) +
      kv("离线时长", meter.offline_duration ? Math.floor(meter.offline_duration / 60) + " 小时 " + (meter.offline_duration % 60) + " 分" : "0") +
      kv("电量状态", meter.power_status) +
      kv("故障分级", meter.fault_grade || "无") +
      kv("运行状态", meter.status) +
      "</div>" +
      '<h3 class="sec-title">近 7 天状态事件</h3>' + tl
    );
  }

  function panelQuality() {
    var events = (M.qualityEvents || []).filter(function (e) { return e.meter_id === meter.meter_id; });
    var TYPE_CLS = { "突变": "warning", "负值": "alarm", "空值": "offline", "满码": "alarm" };
    var TYPE_ICON = { "突变": "zap", "负值": "trending-down", "空值": "circle-off", "满码": "gauge" };
    var daily = (M.readingsDaily || {})[meter.meter_id] || [];
    var bars = daily.slice(-30).map(function (v, i) {
      var h = v == null ? 6 : 18 + ((i * 37) % 40) / 40 * 30;
      return '<span style="height:' + h + '%"' + (v == null ? ' class="low"' : "") + ' title="' + (i + 1) + " 天前" + (v == null ? "（空值）" : " " + v.toLocaleString()) + '"></span>';
    }).join("");

    var rows = events.length
      ? '<table class="table"><thead><tr><th>时间</th><th>异常类型</th><th>异常描述</th><th>标记状态</th><th>处理人</th></tr></thead><tbody>' +
        events
          .slice()
          .reverse()
          .map(function (e) {
            var markCls = e.mark_status === "待确认" ? "warning" : e.mark_status === "已确认" ? "normal" : "neutral";
            return (
              "<tr>" +
              '<td class="mono">' + fmtDT(e.start_time) + "</td>" +
              "<td>" + badge(TYPE_CLS[e.event_type] || "neutral", TYPE_ICON[e.event_type] || "info", e.event_type) + "</td>" +
              '<td style="white-space:normal;max-width:420px">' + esc(e.description) + "</td>" +
              "<td>" + badge(markCls, markCls === "warning" ? "alert-triangle" : "check-circle", e.mark_status) + "</td>" +
              "<td>" + esc(e.handle_by || "—") + "</td>" +
              "</tr>"
            );
          })
          .join("") +
        "</tbody></table>"
      : '<div class="empty-state">' + icon("check-circle", 22) + "<p>该表计无数据质量异常事件</p></div>";

    return (
      '<div class="two-col">' +
      '<div><h3 class="sec-title">近 30 天读数分布（含空值标记）</h3><div class="mini-trend">' + bars + "</div></div>" +
      '<div><h3 class="sec-title">质量指标</h3><div class="kv-grid" style="grid-template-columns:1fr">' +
      kv("采集完整率", meter.integrity_rate + "%（红线 99.5%）") +
      kv("采集及时率", meter.timely_rate + "%") +
      "</div></div>" +
      "</div>" +
      '<h3 class="sec-title" style="margin-top:16px">质量异常事件（' + events.length + "）</h3>" + rows
    );
  }

  function panelVerify() {
    var list = (M.verifications || []).filter(function (v) { return v.meter_id === meter.meter_id; }).slice().reverse();
    if (!list.length) return '<div class="empty-state">' + icon("shield-check", 22) + "<p>暂无检定记录</p></div>";
    return (
      '<div class="timeline">' +
      list
        .map(function (v) {
          var cls = v.result === "合格" ? "" : "warning";
          return (
            '<div class="tl-item ' + cls + '">' +
            '<div class="tl-time">' + esc(v.verify_date) + "</div>" +
            '<div class="tl-title">' + esc(v.org) + " · " + badge(v.result === "合格" ? "normal" : "warning", v.result === "合格" ? "shield-check" : "alert-triangle", v.result) + "</div>" +
            '<div class="tl-sub">证书号 ' + esc(v.cert_no) + " · 有效期至 " + esc(v.valid_until) + (v.remark ? " · " + esc(v.remark) : "") + "</div>" +
            "</div>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function panelArchive() {
    var list = (M.archives || []).filter(function (a) { return a.meter_id === meter.meter_id; });
    var certs = list.filter(function (a) { return a.file_type === "检定校准证书"; });
    var missingBar = "";
    if (certs.length < 2) {
      missingBar =
        '<div class="notice-bar" style="margin-bottom:12px">' + icon("alert-triangle", 15) +
        "检定证书档案不满足「近两个连续周期」完整要求（当前 " + certs.length + " 份）——请联系计量中心补齐" +
        "</div>";
    }
    var TYPE_ICON = { "使用说明书": "file-text", "出厂合格证": "badge-check", "变更记录": "history", "检定校准证书": "shield-check", "维修记录": "wrench" };
    var cards = list
      .map(function (a) {
        return (
          '<div class="archive-card" data-aid="' + esc(a.archive_id) + '">' +
          '<div class="f-icon">' + icon(TYPE_ICON[a.file_type] || "file-text", 17) + "</div>" +
          "<div><div class='f-name'>" + esc(a.file_name) + "</div>" +
          '<div class="f-meta">' + esc(a.file_type) + (a.cert_period ? " · " + esc(a.cert_period) + " 周期" : "") + " · 上传 " + esc(a.upload_date) + "</div></div>" +
          "</div>"
        );
      })
      .join("");
    return missingBar + '<div class="archive-grid">' + (cards || '<div class="empty-state">暂无档案文件</div>') + "</div>";
  }

  /* ---------- 渲染 ---------- */
  var PANELS = {
    base: panelBase, location: panelLocation, comm: panelComm, measure: panelMeasure,
    collect: panelCollect, status: panelStatus, quality: panelQuality, verify: panelVerify, archive: panelArchive,
  };

  function renderTabs() {
    var qEvents = (M.qualityEvents || []).filter(function (e) { return e.meter_id === meter.meter_id && e.mark_status === "待确认"; }).length;
    var tabs = TAB_DEFS.map(function (t) {
      var count = t.key === "quality" && qEvents ? '<span class="tab-count">' + qEvents + "</span>" : "";
      return '<button class="tab-btn' + (t.key === curTab ? " active" : "") + '" data-tab="' + t.key + '">' + esc(t.label) + count + "</button>";
    }).join("");
    return '<div class="tabs" role="tablist">' + tabs + "</div>";
  }

  function render() {
    var content = $("#page-content");
    content.innerHTML =
      renderHead() + renderTabs() + '<div class="tab-panel" id="tab-panel"></div>';
    $("#tab-panel").innerHTML = PANELS[curTab]();
    bind();
  }

  function switchTab(key) {
    curTab = key;
    location.hash = key;
    render();
  }

  /* ---------- 远程抄表 ---------- */
  function openReadModal() {
    var lastVals = (M.readingsDaily || {})[meter.meter_id] || [];
    var last = null;
    for (var i = lastVals.length - 1; i >= 0; i--) { if (lastVals[i] != null) { last = lastVals[i]; break; } }
    var unit = meter.system_code === "PQ" ? "" : { "水表": "m³", "燃气表": "m³", "冷热量表": "GJ" }[meter.meter_type] || "kWh";
    APP.modal({
      title: "远程抄表",
      icon: "refresh-cw",
      iconKind: "lock",
      body:
        '<dl class="kv-list">' +
        "<dt>表计编号</dt><dd class='mono'>" + esc(meter.meter_id) + "</dd>" +
        "<dt>表计名称</dt><dd>" + esc(meter.meter_name) + "</dd>" +
        "<dt>通信协议</dt><dd>" + esc(meter.protocol) + " · 地址 " + esc(meter.meter_addr) + "</dd>" +
        "<dt>最近读数</dt><dd class='mono'>" + (last == null ? "无有效数据" : last.toLocaleString() + " " + unit) + "</dd>" +
        "</dl>" +
        '<div class="form-row" style="margin-top:12px"><label class="f-label">抄表项</label>' +
        '<label style="margin-right:16px;font-size:13px"><input type="radio" name="read-item" value="当前读数" checked> 当前读数</label>' +
        '<label style="font-size:13px"><input type="radio" name="read-item" value="冻结数据"> 冻结数据（' + esc(meter.freeze_interval) + "）</label></div>" +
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
            "<strong>" + esc(item) + "结果</strong><br>" +
            '<span class="mono" style="font-size:16px;font-weight:600">' + esc(v) + " " + esc(unit) + "</span><br>" +
            '<span style="color:var(--color-muted-foreground)">采集时间 2026-11-26 09:15:00 · 采集周期 ' + meter.collect_interval + "s · 链路正常</span>";
          APP.toast("抄表成功：" + meter.meter_id + " " + v + " " + unit, "success");
        });
      },
    });
  }

  /* ---------- 事件 ---------- */
  function bind() {
    document.querySelectorAll(".tab-btn").forEach(function (b) {
      b.addEventListener("click", function () { switchTab(b.dataset.tab); });
    });
    var read = $("#act-read");
    if (read) read.addEventListener("click", openReadModal);
    var cfg = $("#act-config");
    if (cfg) {
      cfg.addEventListener("click", function () {
        location.href = "meter-task.html?meter=" + encodeURIComponent(meter.meter_id) + "#config";
      });
    }
    var stop = $("#act-stop");
    if (stop) {
      stop.addEventListener("click", function () {
        APP.authModal(
          { title: "停用表计", desc: "即将停用表计 " + meter.meter_id + "（" + meter.meter_name + "），停用后不再纳入采集任务。", okMsg: "停用审批已提交（演示）" },
          function () {
            APP.toast("表计 " + meter.meter_id + " 停用审批已提交，生效后状态将变更为「停用」", "success");
          }
        );
      });
    }
    document.querySelectorAll(".archive-card").forEach(function (c) {
      c.addEventListener("click", function () {
        var a = (M.archives || []).find(function (x) { return x.archive_id === c.dataset.aid; });
        if (!a) return;
        APP.modal({
          title: "档案预览（演示）",
          icon: "file-text",
          iconKind: "lock",
          body:
            '<dl class="kv-list">' +
            "<dt>文件名称</dt><dd>" + esc(a.file_name) + "</dd>" +
            "<dt>档案类型</dt><dd>" + esc(a.file_type) + "</dd>" +
            "<dt>上传日期</dt><dd>" + esc(a.upload_date) + "</dd>" +
            (a.cert_period ? "<dt>证书周期</dt><dd>" + esc(a.cert_period) + "</dd>" : "") +
            "</dl>" +
            '<p class="help" style="margin-top:10px">原型阶段不打开真实文件，正式系统对接档案存储服务。</p>',
          actions: '<button class="btn btn-ghost" data-act="c">关闭</button>',
          onReady: function (api) { api.el.querySelector('[data-act="c"]').addEventListener("click", api.close); },
        });
      });
    });
  }

  /* ---------- 启动 ---------- */
  APP.renderShell({ active: "ledger", title: "表计详情" });
  render();
  document.addEventListener("app:levelchange", render);
})();
