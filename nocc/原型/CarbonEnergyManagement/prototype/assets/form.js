/* 页面：表计管理 · 新增/编辑表计（meter-form.html） */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var mp = APP.maps();
  var LINE = mp.LINE, LOC = mp.LOC, SYS = mp.SYS;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var mode = APP.qs("mode") === "edit" ? "edit" : "new";
  var meterId = APP.qs("id");
  var orig = null;
  if (mode === "edit") {
    orig = M.meters.find(function (m) { return m.meter_id === meterId; });
    if (!orig) { mode = "new"; orig = null; }
  }

  var data = orig ? {
    meter_name: orig.meter_name, meter_type: orig.meter_type, brand: orig.brand, model: orig.model,
    asset_no: orig.asset_no, install_date: orig.install_date, commission_date: orig.commission_date,
    status: orig.status, line_id: orig.line_id, location_id: orig.location_id, system_code: orig.system_code,
    circuit_id: orig.circuit_id, device_name: orig.device_name, install_desc: orig.install_desc,
    protocol: orig.protocol, meter_addr: orig.meter_addr, port_type: orig.port_type, baud: String(orig.baud),
    data_bits: String(orig.data_bits), parity: orig.parity, vol_range: orig.vol_range, cur_range: orig.cur_range,
    ct_ratio: orig.ct_ratio, pt_ratio: orig.pt_ratio, pulse_const: String(orig.pulse_const),
    collect_interval: String(orig.collect_interval), freeze_interval: orig.freeze_interval,
    upload_policy: orig.upload_policy, tariff: (orig.tariff || []).slice(), collect_profile: orig.collect_profile,
  } : {
    meter_name: "", meter_type: "智能电表", brand: "", model: "", asset_no: "",
    install_date: "2026-11-27", commission_date: "2026-11-27", status: "运行",
    line_id: APP.state.line, location_id: "", system_code: "HV", circuit_id: "", device_name: "", install_desc: "",
    protocol: "Modbus-RTU", meter_addr: "1", port_type: "RS485", baud: "9600", data_bits: "8", parity: "无",
    vol_range: "0-500V", cur_range: "0-5A", ct_ratio: "400/5", pt_ratio: "直连", pulse_const: "1600",
    collect_interval: "10", freeze_interval: "15分钟", upload_policy: "变化上送", tariff: ["尖", "峰", "平", "谷"], collect_profile: "模板-HV-标准",
  };

  var REQUIRED = {
    meter_name: 1, meter_type: 1, line_id: 1, location_id: 1, system_code: 1, circuit_id: 1, device_name: 1,
    protocol: 1, meter_addr: 1, ct_ratio: 1, collect_interval: 1,
  };
  var GROUPS = [
    { key: "base", label: "基础信息", icon: "info", req: ["meter_name", "meter_type"] },
    { key: "location", label: "位置信息", icon: "map-pin", req: ["line_id", "location_id", "system_code", "circuit_id", "device_name"] },
    { key: "comm", label: "通信参数", icon: "radio", req: ["protocol", "meter_addr"] },
    { key: "measure", label: "测量参数", icon: "gauge", req: ["ct_ratio"] },
    { key: "collect", label: "采集参数", icon: "clock", req: ["collect_interval"] },
    { key: "submit", label: "提交", icon: "save", req: [] },
  ];

  var TYPES = ["智能电表", "水表", "燃气表", "冷热量表", "环境传感器", "光伏表计"];
  var STATUSES = ["运行", "停用", "故障", "报废"];
  var PROTOCOLS = ["Modbus-RTU", "DL/T645", "BACnet", "OPC UA", "IEC 61850"];
  var TARIFFS = ["尖", "峰", "平", "谷"];
  var PROFILES = Array.from(new Set(M.meters.map(function (m) { return m.collect_profile; })));

  function parseRatio(s) {
    if (!s) return null;
    if (s === "直连") return 1;
    var parts = String(s).split("/");
    if (parts.length === 2 && +parts[0] > 0 && +parts[1] > 0) return +parts[0] / +parts[1];
    return null;
  }
  function multiplier() {
    var ct = parseRatio(data.ct_ratio);
    var pt = parseRatio(data.pt_ratio);
    if (ct == null || pt == null) return null;
    return ct * pt;
  }
  function autoMeterId() {
    if (!data.location_id || !data.system_code) return "—— 选择线路 / 场站 / 系统后自动生成 ——";
    var prefix = data.location_id + "-" + data.system_code + "-";
    var maxSeq = 0;
    M.meters.forEach(function (m) {
      if (m.meter_id.indexOf(prefix) === 0) {
        var n = parseInt(m.meter_id.slice(prefix.length), 10);
        if (n > maxSeq) maxSeq = n;
      }
    });
    return prefix + String(maxSeq + 1).padStart(3, "0");
  }

  /* ---------- 构建表单 HTML ---------- */
  function fld(name, label, inputHtml, full) {
    return (
      '<div class="' + (full ? "full" : "") + '"><label class="f-label' + (REQUIRED[name] ? " req" : "") + '" for="f-' + name + '">' + esc(label) +
      '<span class="changed-mark" id="mark-' + name + '" style="display:none">将修改</span></label>' +
      inputHtml +
      '<div class="err-slot" id="err-' + name + '"></div></div>'
    );
  }
  function selHtml(name, options, value, firstLabel) {
    return (
      '<select class="select" id="f-' + name + '" style="width:100%">' +
      (firstLabel !== undefined ? '<option value="">' + esc(firstLabel) + "</option>" : "") +
      options.map(function (o) {
        var v = typeof o === "string" ? o : o.value;
        var t = typeof o === "string" ? o : o.label;
        return '<option value="' + esc(v) + '"' + (v === value ? " selected" : "") + ">" + esc(t) + "</option>";
      }).join("") +
      "</select>"
    );
  }
  function txtHtml(name, value, opts) {
    opts = opts || {};
    return '<input class="input" id="f-' + name + '" type="' + (opts.type || "text") + '" value="' + esc(value) + '"' + (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : "") + ' style="width:100%">';
  }

  function locOptions() {
    var list = M.locations.filter(function (l) { return !data.line_id || l.line_id === data.line_id; });
    var html = "";
    var cur = "";
    list.forEach(function (l) {
      if (l.line_id !== cur) {
        if (cur) html += "</optgroup>";
        html += '<optgroup label="' + esc(LINE[l.line_id].line_name) + '">';
        cur = l.line_id;
      }
      html += '<option value="' + l.location_id + '"' + (l.location_id === data.location_id ? " selected" : "") + ">" + esc(l.location_name) + "（" + esc(l.location_type) + "）</option>";
    });
    if (cur) html += "</optgroup>";
    return html;
  }
  function circuitOptions() {
    var list = (M.circuits || []).filter(function (c) {
      return (!data.location_id || c.location_id === data.location_id) && (!data.system_code || c.system_code === data.system_code);
    });
    return list.map(function (c) {
      return { value: c.circuit_id, label: c.circuit_name + "（" + c.voltage_level + "）" };
    });
  }

  function formHtml() {
    var mul = multiplier();
    var addrLabel = data.protocol === "DL/T645" ? "表计地址（12 位）" : data.protocol === "BACnet" ? "设备实例号" : "从站地址";
    var addrHint = data.protocol === "DL/T645"
      ? "DL/T645 表计地址 12 位十进制，不足前补 0"
      : data.protocol === "BACnet" ? "BACnet 设备实例号全网唯一，由 BA 系统分配" : "Modbus-RTU 从站地址范围 1-247";
    var ratioWarn = mode === "edit" && (data.ct_ratio !== orig.ct_ratio || data.pt_ratio !== orig.pt_ratio)
      ? '<div class="notice-bar" style="margin-bottom:10px">' + icon("alert-triangle", 15) + "变比已修改，倍率随之变化，保存需二次确认并记录操作日志</div>"
      : "";

    return (
      /* 基础信息 */
      '<div class="form-card" id="g-base"><h3>' + icon("info", 16) + "基础信息</h3><div class='form-grid'>" +
      fld("meter_id", "表计编号（自动生成）", '<div class="code-preview" id="f-meter_id">' + esc(autoMeterId()) + "</div>") +
      fld("meter_name", "表计名称", txtHtml("meter_name", data.meter_name, { placeholder: "如：大剧院站冷水机组1#" })) +
      fld("meter_type", "表计类型", selHtml("meter_type", TYPES, data.meter_type)) +
      fld("brand", "品牌", txtHtml("brand", data.brand)) +
      fld("model", "型号", txtHtml("model", data.model)) +
      fld("asset_no", "资产编号", txtHtml("asset_no", data.asset_no)) +
      fld("install_date", "安装日期", txtHtml("install_date", data.install_date, { type: "date" })) +
      fld("commission_date", "投运日期", txtHtml("commission_date", data.commission_date, { type: "date" })) +
      fld("status", "台账状态", selHtml("status", STATUSES, data.status)) +
      "</div></div>" +

      /* 位置信息 */
      '<div class="form-card" id="g-location"><h3>' + icon("map-pin", 16) + "位置信息（五级级联）</h3><div class='form-grid'>" +
      fld("line_id", "线路", selHtml("line_id", M.lines.map(function (l) { return { value: l.line_id, label: l.line_name }; }), data.line_id)) +
      fld("location_id", "场站", '<select class="select" id="f-location_id" style="width:100%"><option value="">请选择场站</option>' + locOptions() + "</select>") +
      fld("system_code", "系统环节", selHtml("system_code", M.systems.map(function (s) { return { value: s.system_code, label: s.system_name }; }), data.system_code)) +
      fld("circuit_id", "回路", '<select class="select" id="f-circuit_id" style="width:100%"><option value="">请选择回路</option>' +
        circuitOptions().map(function (o) { return '<option value="' + esc(o.value) + '"' + (o.value === data.circuit_id ? " selected" : "") + ">" + esc(o.label) + "</option>"; }).join("") + "</select>") +
      fld("device_name", "设备名称", txtHtml("device_name", data.device_name, { placeholder: "如：冷水机组1#" })) +
      fld("install_desc", "安装位置描述", txtHtml("install_desc", data.install_desc, { placeholder: "如：环控电控室 A柜 1回路" })) +
      "</div></div>" +

      /* 通信参数 */
      '<div class="form-card" id="g-comm"><h3>' + icon("radio", 16) + "通信参数</h3><div class='form-grid'>" +
      fld("protocol", "通信协议", selHtml("protocol", PROTOCOLS, data.protocol)) +
      fld("meter_addr", addrLabel, txtHtml("meter_addr", data.meter_addr)) +
      fld("port_type", "端口类型", selHtml("port_type", ["RS485", "RS232", "以太网", "LoRa"], data.port_type)) +
      fld("baud", "波特率", selHtml("baud", ["1200", "2400", "4800", "9600", "19200", "38400"], data.baud)) +
      fld("data_bits", "数据位", selHtml("data_bits", ["7", "8"], data.data_bits)) +
      fld("parity", "校验方式", selHtml("parity", ["无", "奇", "偶"], data.parity)) +
      '<div class="full"><p class="help">' + esc(addrHint) + "</p></div>" +
      "</div></div>" +

      /* 测量参数 */
      '<div class="form-card" id="g-measure"><h3>' + icon("gauge", 16) + "测量参数（倍率自动计算）</h3>" + ratioWarn +
      '<div class="multiplier-box"><span class="mul-value mono" id="mul-value">' + (mul == null ? "—" : mul) + "</span>" +
      '<span class="mul-formula" id="mul-formula">倍率 = CT 变比 × PT 变比' + (mul != null ? " = " + esc(data.ct_ratio) + " × " + esc(data.pt_ratio === "直连" ? "1（直连）" : data.pt_ratio) + " = " + mul : "") + "<br>实际值 = 读数 × 倍率</span></div>" +
      "<div class='form-grid'>" +
      fld("vol_range", "电压量程", txtHtml("vol_range", data.vol_range)) +
      fld("cur_range", "电流量程", txtHtml("cur_range", data.cur_range)) +
      fld("ct_ratio", "CT 变比", txtHtml("ct_ratio", data.ct_ratio, { placeholder: "如 400/5" })) +
      fld("pt_ratio", "PT 变比", txtHtml("pt_ratio", data.pt_ratio, { placeholder: "直连 或 10000/100" })) +
      fld("pulse_const", "脉冲常数", txtHtml("pulse_const", data.pulse_const)) +
      "</div></div>" +

      /* 采集参数 */
      '<div class="form-card" id="g-collect"><h3>' + icon("clock", 16) + "采集参数</h3><div class='form-grid'>" +
      fld("collect_interval", "采集周期（秒，标书红线 ≤10s）", txtHtml("collect_interval", data.collect_interval, { type: "number" })) +
      fld("freeze_interval", "冻结周期", selHtml("freeze_interval", ["15分钟", "1小时", "日"], data.freeze_interval)) +
      fld("upload_policy", "上送策略", selHtml("upload_policy", ["变化上送", "定时上送"], data.upload_policy)) +
      fld("collect_profile", "配置模板", selHtml("collect_profile", PROFILES, data.collect_profile)) +
      '<div class="full"><label class="f-label">费率时段</label><div class="tariff-chips" id="tariff-chips">' +
      TARIFFS.map(function (t) { return '<button type="button" class="tariff-chip' + (data.tariff.indexOf(t) >= 0 ? " on" : "") + '" data-t="' + t + '">' + t + "</button>"; }).join("") +
      "</div></div>" +
      "</div></div>" +

      /* 提交 */
      '<div class="form-card" id="g-submit"><h3>' + icon("save", 16) + "提交</h3>" +
      '<p class="help" style="margin-bottom:12px">保存后进入表计详情页。涉及变比/倍率修改、远程参数变更的操作将触发权限校验并记录审计日志（等保三级要求）。</p>' +
      '<div class="form-foot">' +
      '<button class="btn btn-ghost" id="btn-cancel">取消</button>' +
      '<button class="btn btn-secondary" id="btn-save-more">' + icon("save", 14) + "保存并继续</button>" +
      '<button class="btn btn-primary" id="btn-save">' + icon("check-circle", 14) + "保存</button>" +
      "</div></div>"
    );
  }

  function anchorHtml() {
    return (
      '<div class="form-anchor">' +
      GROUPS.map(function (g) {
        return '<a href="#g-' + g.key + '" data-g="' + g.key + '">' + icon(g.icon, 14) + esc(g.label) + '<span class="dot" id="dot-' + g.key + '" style="display:none"></span></a>';
      }).join("") +
      "</div>"
    );
  }

  /* ---------- 校验与状态 ---------- */
  function setErr(name, msg) {
    var slot = $("#err-" + name);
    if (slot) slot.innerHTML = msg ? '<span class="error">' + esc(msg) + "</span>" : "";
    var input = $("#f-" + name);
    if (input) {
      if (msg) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
  }
  function validate() {
    var ok = true;
    if (!data.meter_name.trim()) { setErr("meter_name", "请输入表计名称"); ok = false; } else setErr("meter_name", "");
    if (!data.location_id) { setErr("location_id", "请选择场站"); ok = false; } else setErr("location_id", "");
    if (!data.circuit_id) { setErr("circuit_id", "请选择回路"); ok = false; } else setErr("circuit_id", "");
    if (!data.device_name.trim()) { setErr("device_name", "请输入设备名称"); ok = false; } else setErr("device_name", "");
    if (!data.meter_addr.trim()) { setErr("meter_addr", "请输入地址"); ok = false; } else setErr("meter_addr", "");
    if (parseRatio(data.ct_ratio) == null) { setErr("ct_ratio", "格式应为 400/5 形式"); ok = false; } else setErr("ct_ratio", "");
    var ci = parseInt(data.collect_interval, 10);
    if (!ci || ci <= 0) { setErr("collect_interval", "请输入采集周期"); ok = false; }
    else if (ci > 10) { setErr("collect_interval", "采集周期不得大于 10 秒（标书红线）"); ok = false; }
    else setErr("collect_interval", "");
    return ok;
  }
  function updateDots() {
    GROUPS.forEach(function (g) {
      if (g.key === "submit") return;
      var bad = g.req.some(function (n) {
        if (n === "meter_name" || n === "meter_addr" || n === "device_name") return !String(data[n] || "").trim();
        if (n === "ct_ratio") return parseRatio(data.ct_ratio) == null;
        if (n === "collect_interval") { var v = parseInt(data.collect_interval, 10); return !v || v <= 0 || v > 10; }
        return !data[n];
      });
      var dot = $("#dot-" + g.key);
      if (dot) dot.style.display = bad ? "" : "none";
    });
  }
  function updateMarks() {
    if (mode !== "edit") return;
    Object.keys(data).forEach(function (n) {
      var mark = $("#mark-" + n);
      if (!mark) return;
      var a = data[n], b = orig[n];
      if (Array.isArray(a)) { a = a.slice().sort().join(","); b = (b || []).slice().sort().join(","); }
      var changed = String(a) !== String(b);
      mark.style.display = changed ? "" : "none";
    });
  }

  /* ---------- 保存 ---------- */
  function doSave(stay) {
    if (!validate()) {
      APP.toast("存在未通过校验的字段，请检查标红项", "warn");
      var g = GROUPS.find(function (x) {
        return x.req.some(function (n) {
          var el = $("#err-" + n);
          return el && el.innerHTML;
        });
      });
      if (g) location.hash = "#g-" + g.key;
      return;
    }
    var ratioChanged = mode === "edit" && (data.ct_ratio !== orig.ct_ratio || data.pt_ratio !== orig.pt_ratio);
    var afterAuth = function () {
      var id = mode === "edit" ? orig.meter_id : autoMeterId();
      APP.toast((mode === "edit" ? "已保存，变更已记录版本" : "表计已建档") + "：" + id, "success");
      if (stay) {
        if (mode === "new") {
          orig = null;
          data.meter_name = ""; data.device_name = ""; data.install_desc = "";
        }
        render();
      } else {
        setTimeout(function () { location.href = "meter-detail.html?id=" + encodeURIComponent(id); }, 600);
      }
    };
    if (ratioChanged) {
      APP.confirmBox({
        title: "变比变更确认",
        icon: "alert-triangle",
        body: "CT/PT 变比已修改，倍率将由 <strong class='mono'>" + orig.multiplier + "</strong> 变更为 <strong class='mono'>" + multiplier() + "</strong>，将影响历史与后续计量数据的换算口径。是否确认变更？",
        okText: "确认变更",
        onOk: function () {
          APP.authModal({ title: "权限校验", desc: "变比/倍率修改涉及计量数据口径，需授权后执行（演示：任意输入）。", okMsg: "变比变更审批已提交" }, afterAuth);
        },
      });
    } else if (mode === "new") {
      APP.toast("台账校验通过，正在保存…", "success");
      setTimeout(afterAuth, 400);
    } else {
      afterAuth();
    }
  }

  /* ---------- 渲染与事件 ---------- */
  function render() {
    var content = $("#page-content");
    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">' + (mode === "edit" ? "编辑表计 · " + esc(orig.meter_id) : "新增表计") + "</h1>" +
      '<span class="level-badge ' + (APP.state.level === "network" ? "network" : "line") + '">' + icon("pencil", 13) + (mode === "edit" ? "编辑模式" : "建档模式") + "</span></div>" +
      '<div class="form-layout">' + anchorHtml() + '<div class="form-main">' + formHtml() + "</div></div>";
    bind();
    updateDots();
    updateMarks();
  }

  function syncFrom(name, el) {
    data[name] = el.value;
  }

  function bind() {
    GROUPS.forEach(function (g) {
      document.querySelectorAll('[href="#g-' + g.key + '"]').forEach(function (a) {
        a.addEventListener("click", function () {
          document.querySelectorAll(".form-anchor a").forEach(function (x) { x.classList.remove("active"); });
          a.classList.add("active");
        });
      });
    });

    var bindField = function (name, evt) {
      var el = $("#f-" + name);
      if (!el) return;
      el.addEventListener(evt || "input", function () {
        if (el.type === "checkbox") return;
        syncFrom(name, el);
        if (name === "meter_name" || name === "device_name" || name === "meter_addr") { setErr(name, ""); }
        if (name === "ct_ratio") { setErr(name, ""); refreshMul(); }
        if (name === "pt_ratio") refreshMul();
        if (name === "collect_interval") { setErr(name, ""); }
        if (name === "line_id") refreshCascades();
        if (name === "location_id") { data.location_id = el.value; data.circuit_id = ""; refreshCascades(); }
        if (name === "system_code") { data.system_code = el.value; data.circuit_id = ""; refreshCascades(); }
        if (name === "protocol") refreshProtocol();
        updateDots();
        updateMarks();
      });
    };
    ["meter_name", "brand", "model", "asset_no", "install_date", "commission_date", "device_name", "install_desc",
      "meter_addr", "vol_range", "cur_range", "ct_ratio", "pt_ratio", "pulse_const", "collect_interval"].forEach(function (n) { bindField(n); });
    ["meter_type", "status", "line_id", "location_id", "system_code", "circuit_id", "protocol", "port_type",
      "baud", "data_bits", "parity", "freeze_interval", "upload_policy", "collect_profile"].forEach(function (n) { bindField(n, "change"); });

    var chips = $("#tariff-chips");
    if (chips) {
      chips.addEventListener("click", function (e) {
        var b = e.target.closest(".tariff-chip");
        if (!b) return;
        var t = b.dataset.t;
        var i = data.tariff.indexOf(t);
        if (i >= 0) data.tariff.splice(i, 1); else data.tariff.push(t);
        b.classList.toggle("on");
        updateMarks();
      });
    }

    $("#btn-save").addEventListener("click", function () { doSave(false); });
    $("#btn-save-more").addEventListener("click", function () { doSave(true); });
    $("#btn-cancel").addEventListener("click", function () {
      APP.toast("草稿已保留（演示），可稍后继续编辑", "warn");
      setTimeout(function () { location.href = mode === "edit" ? "meter-detail.html?id=" + encodeURIComponent(orig.meter_id) : "meter-ledger.html"; }, 600);
    });

    window.addEventListener("scroll", function () {
      var best = "base";
      GROUPS.forEach(function (g) {
        var el = document.getElementById("g-" + g.key);
        if (el && el.getBoundingClientRect().top < 140) best = g.key;
      });
      document.querySelectorAll(".form-anchor a").forEach(function (a) {
        a.classList.toggle("active", a.dataset.g === best);
      });
    }, { passive: true });
  }

  function refreshCascades() {
    var locSel = $("#f-location_id");
    if (locSel) locSel.innerHTML = '<option value="">请选择场站</option>' + locOptions();
    var cirSel = $("#f-circuit_id");
    if (cirSel) {
      var opts = circuitOptions();
      cirSel.innerHTML = '<option value="">请选择回路</option>' + opts.map(function (o) {
        return '<option value="' + esc(o.value) + '"' + (o.value === data.circuit_id ? " selected" : "") + ">" + esc(o.label) + "</option>";
      }).join("");
    }
    var idPrev = $("#f-meter_id");
    if (idPrev) idPrev.textContent = autoMeterId();
  }
  function refreshMul() {
    var mul = multiplier();
    var box = $("#mul-value");
    if (box) box.textContent = mul == null ? "—" : mul;
    var f = $("#mul-formula");
    if (f) f.innerHTML = "倍率 = CT 变比 × PT 变比" + (mul != null ? " = " + esc(data.ct_ratio) + " × " + esc(data.pt_ratio === "直连" ? "1（直连）" : data.pt_ratio) + " = " + mul : "") + "<br>实际值 = 读数 × 倍率";
    var warn = document.querySelector("#g-measure .notice-bar");
    if (mode === "edit" && orig && (data.ct_ratio !== orig.ct_ratio || data.pt_ratio !== orig.pt_ratio)) {
      if (!warn) {
        var h = $("#g-measure h3");
        h.insertAdjacentHTML("afterend", '<div class="notice-bar" style="margin-bottom:10px">' + icon("alert-triangle", 15) + "变比已修改，倍率随之变化，保存需二次确认并记录操作日志</div>");
      }
    } else if (warn) warn.remove();
  }
  function refreshProtocol() {
    var label = $("#f-meter_addr").closest("div").querySelector(".f-label");
    var hint = document.querySelector("#g-comm .help");
    if (data.protocol === "DL/T645") { if (label) label.childNodes[0].nodeValue = "表计地址（12 位） "; if (hint) hint.textContent = "DL/T645 表计地址 12 位十进制，不足前补 0"; }
    else if (data.protocol === "BACnet") { if (label) label.childNodes[0].nodeValue = "设备实例号 "; if (hint) hint.textContent = "BACnet 设备实例号全网唯一，由 BA 系统分配"; }
    else { if (label) label.childNodes[0].nodeValue = "从站地址 "; if (hint) hint.textContent = "Modbus-RTU 从站地址范围 1-247"; }
  }

  /* ---------- 启动 ---------- */
  APP.renderShell({ active: "ledger", title: mode === "edit" ? "编辑表计" : "新增表计" });
  render();
  document.addEventListener("app:levelchange", render);
})();
