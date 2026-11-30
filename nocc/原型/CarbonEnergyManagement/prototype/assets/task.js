/* 页面：表计管理 · 采集任务管理（meter-task.html）
   依据 pages/meter-management.md 页面 6 规格 */
(function () {
  "use strict";

  var M = window.MOCK;
  var esc = APP.esc;
  var mp = APP.maps();
  var LINE = mp.LINE, LOC = mp.LOC, SYS = mp.SYS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var TYPE_META = {
    "定时自动": { icon: "clock", cls: "badge-normal" },
    "手动即时": { icon: "zap", cls: "badge-warning" },
    "批量召测": { icon: "list-checks", cls: "badge-violet" },
    "远程配置": { icon: "settings", cls: "badge-neutral" },
  };
  var RESULT_META = {
    "成功": { icon: "check-circle", cls: "badge-normal" },
    "部分失败": { icon: "alert-triangle", cls: "badge-warning" },
    "失败": { icon: "octagon-alert", cls: "badge-alarm" },
  };

  var state = { expanded: null, batchTimer: null };

  function scopeTasks() {
    var list = M.tasks.slice();
    if (APP.state.level === "line") {
      var ln = LINE[APP.state.line].line_name;
      list = list.filter(function (t) { return t.scope.indexOf(ln) >= 0 || t.scope === "全线路"; });
    }
    return list;
  }

  /* ---------- 确定性历史 ---------- */
  function histFor(t) {
    var seed = 3;
    for (var i = 0; i < t.task_id.length; i++) seed = (seed * 31 + t.task_id.charCodeAt(i)) >>> 0;
    var rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    var out = [];
    var t0 = new Date("2026-11-26T23:04:00+08:00").getTime();
    for (var j = 0; j < 10; j++) {
      var ok = rnd();
      var res = ok > 0.88 ? "失败" : ok > 0.78 ? "部分失败" : "成功";
      var total = t.stats.success + t.stats.fail + t.stats.timeout;
      var fail = res === "失败" ? 1 + Math.floor(rnd() * 3) : res === "部分失败" ? 1 + Math.floor(rnd() * 2) : 0;
      var timeout = res !== "成功" && rnd() > 0.6 ? 1 : 0;
      out.push({
        time: new Date(t0 - j * 15 * 60000).toISOString(),
        result: res,
        success: total - fail - timeout,
        fail: fail,
        timeout: timeout,
        cost: Math.round((8 + rnd() * 40) * 10) / 10,
        detail: res === "成功" ? "" : "01DJY-HV-006 无响应 · 03CZ-PL-008 超时未返回（演示）",
      });
    }
    return out;
  }

  /* ---------- 工具栏 ---------- */
  function toolbarHtml() {
    return (
      '<div class="card"><div class="list-filter" style="border-bottom:none">' +
      '<button type="button" class="btn btn-primary btn-sm" data-act="new-task">' + icon("plus", 14) + "新建定时任务</button>" +
      '<button type="button" class="btn btn-secondary btn-sm" data-act="manual">' + icon("zap", 14) + "手动即时抄表</button>" +
      '<button type="button" class="btn btn-secondary btn-sm" data-act="batch">' + icon("lock", 13) + icon("list-checks", 14) + "批量召测</button>" +
      '<button type="button" class="btn btn-secondary btn-sm" data-act="remote">' + icon("lock", 13) + icon("settings", 14) + "远程配置</button>" +
      '<span class="muted" style="margin-left:auto">批量召测 / 远程配置为高权限操作，需权限校验（等保三级）</span>' +
      "</div></div>"
    );
  }

  /* ---------- 任务表格 ---------- */
  function tableHtml() {
    var rows = scopeTasks().map(function (t) {
      var tm = TYPE_META[t.task_type] || TYPE_META["定时自动"];
      var rm = RESULT_META[t.last_result] || RESULT_META["成功"];
      var off = t.task_status === "停用";
      var stBadge = t.task_status === "停用"
        ? '<span class="badge badge-offline">停用</span>'
        : t.task_status === "执行中"
          ? '<span class="badge badge-normal">' + icon("activity", 12) + "执行中</span>"
          : t.task_status === "待执行"
            ? '<span class="badge badge-neutral">' + icon("clock", 12) + "待执行</span>"
            : '<span class="badge badge-normal">启用</span>';
      var histRow = state.expanded === t.task_id ? historyRowHtml(t) : "";
      return (
        '<tr class="' + (off ? "task-off" : "") + '">' +
        '<td class="mono">' + esc(t.task_id) + "</td>" +
        '<td><span class="task-name">' + esc(t.task_name) + "</span>" +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="hist" data-id="' + esc(t.task_id) + '">' + icon("history", 13) + "历史</button></td>" +
        '<td><span class="badge ' + tm.cls + '">' + icon(tm.icon, 12) + esc(t.task_type) + "</span></td>" +
        '<td class="ellipsis" title="' + esc(t.scope) + '">' + esc(t.scope) + "</td>" +
        '<td class="mono">' + esc(t.period || "—") + "</td>" +
        '<td class="mono">' + esc(t.last_run === "—" ? "—" : fmtDT(t.last_run)) + "</td>" +
        '<td><span class="badge ' + rm.cls + '">' + icon(rm.icon, 12) + esc(t.last_result) + "</span>" +
        '<span class="sub-line mono">成功 ' + t.stats.success + " / 失败 " + t.stats.fail + " / 超时 " + t.stats.timeout + "</span></td>" +
        '<td class="mono">' + esc(t.next_run === "—" ? "—" : fmtDT(t.next_run)) + "</td>" +
        "<td>" + stBadge + "</td>" +
        '<td><div class="cell-actions">' +
        '<label class="switch" title="启停"><input type="checkbox" data-act="toggle" data-id="' + esc(t.task_id) + '"' + (off ? "" : " checked") + "><span class='track'></span></label>" +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="run" data-id="' + esc(t.task_id) + '">' + icon("play", 13) + "立即执行</button>" +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="edit" data-id="' + esc(t.task_id) + '">' + icon("pencil", 13) + "</button>" +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="del" data-id="' + esc(t.task_id) + '">' + icon("x", 13) + "</button>" +
        "</div></td></tr>" + histRow
      );
    }).join("");
    return (
      '<div class="card"><div class="section-head"><h3>' + icon("list-checks", 15) + "采集任务</h3>" +
      '<span class="muted">' + scopeTasks().length + " 个任务 · 点击「历史」查看最近 10 次执行</span></div>" +
      '<div class="table-wrap"><table class="table">' +
      "<thead><tr><th>任务编号</th><th>名称</th><th>类型</th><th>作用范围</th><th>周期</th><th>上次执行</th><th>上次结果</th><th>下次执行</th><th>状态</th><th>操作</th></tr></thead>" +
      "<tbody>" + rows + "</tbody></table></div></div>"
    );
  }

  function historyRowHtml(t) {
    var hists = histFor(t);
    var rows = hists.map(function (h) {
      var rm = RESULT_META[h.result];
      return (
        "<tr>" +
        '<td class="mono">' + esc(fmtDT(h.time)) + "</td>" +
        '<td><span class="badge ' + rm.cls + '">' + icon(rm.icon, 12) + esc(h.result) + "</span></td>" +
        '<td class="num">' + h.success + "</td>" +
        '<td class="num">' + h.fail + "</td>" +
        '<td class="num">' + h.timeout + "</td>" +
        '<td class="num">' + h.cost + " s</td>" +
        '<td class="muted">' + (h.detail ? esc(h.detail) : "—") + "</td></tr>"
      );
    }).join("");
    return (
      '<tr class="hist-row"><td colspan="10"><div class="history-panel"><h4>' + icon("history", 14) + esc(t.task_id) + " · 最近 10 次执行历史</h4>" +
      '<table class="history-table"><thead><tr><th>时间</th><th>结果</th><th class="num">成功</th><th class="num">失败</th><th class="num">超时</th><th class="num">耗时</th><th>失败明细</th></tr></thead>' +
      "<tbody>" + rows + "</tbody></table></div></td></tr>"
    );
  }

  function fmtDT(iso) {
    var d = new Date(iso);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  /* ---------- 抽屉：新建/编辑定时任务 ---------- */
  function taskFormDrawer(task) {
    var isEdit = !!task;
    var inp = function (id, label, val, ph, type) {
      return '<div class="form-row"><label class="f-label req" for="' + id + '">' + esc(label) + "</label>" +
        '<input class="input" id="' + id + '" type="' + (type || "text") + '" value="' + esc(val) + '" placeholder="' + esc(ph || "") + '" style="width:100%"></div>';
    };
    var sel = function (id, label, opts, val) {
      return '<div class="form-row"><label class="f-label req" for="' + id + '">' + esc(label) + "</label>" +
        '<select class="select" id="' + id + '" style="width:100%">' + opts.map(function (o) {
          return '<option value="' + esc(o) + '"' + (o === val ? " selected" : "") + ">" + esc(o) + "</option>";
        }).join("") + "</select></div>";
    };
    var lines = M.lines.map(function (l) { return l.line_name + "全线路"; });
    var body =
      inp("tk-name", "任务名称", isEdit ? task.task_name : "", "如：1号线全线路 15min 周期抄表") +
      sel("tk-scope", "作用范围", lines.concat(["全线路"]), isEdit ? task.scope : lines[0]) +
      sel("tk-period", "采集周期", ["15min", "30min", "1h", "日"], isEdit ? task.period : "15min") +
      inp("tk-start", "开始时间（每日）", isEdit ? task.next_run.slice(0, 16) : "00:05", "00:05", "time") +
      '<p class="help">定时任务按周期自动下发召测指令；采集周期 ≤10s 为标书红线，冻结/上送由采集参数模板决定。</p>';
    APP.drawer({
      title: (isEdit ? "编辑任务 · " : "新建定时任务"),
      icon: "clock",
      body: body,
      actions:
        '<button class="btn btn-ghost" data-act="cancel">取消</button>' +
        '<button class="btn btn-primary" data-act="ok">' + icon("save", 14) + (isEdit ? "保存修改" : "创建任务") + "</button>",
      onReady: function (api) {
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="ok"]').addEventListener("click", function () {
          var name = api.el.querySelector("#tk-name").value.trim();
          if (!name) { APP.toast("请填写任务名称", "warn"); return; }
          if (isEdit) {
            task.task_name = name;
            task.scope = api.el.querySelector("#tk-scope").value;
            task.period = api.el.querySelector("#tk-period").value;
            APP.toast("任务已更新：" + task.task_id, "success");
          } else {
            var id = "T-A-" + String(M.tasks.length + 1).padStart(4, "0");
            M.tasks.push({
              task_id: id, task_type: "定时自动", task_name: name,
              scope: api.el.querySelector("#tk-scope").value, period: api.el.querySelector("#tk-period").value,
              last_run: "—", last_result: "成功", next_run: "2026-11-27T" + api.el.querySelector("#tk-start").value + ":00+08:00",
              task_status: "启用", stats: { success: 0, fail: 0, timeout: 0 }, config_snapshot: null,
            });
            APP.toast("定时任务已创建：" + id, "success");
          }
          api.close();
          render();
        });
      },
    });
  }

  /* ---------- 抽屉：手动即时抄表 ---------- */
  function manualDrawer() {
    var ids = [];
    var rows = scopeMeters().map(function (m) {
      return (
        '<label class="meter-pick"><input type="checkbox" data-mid="' + esc(m.meter_id) + '">' +
        '<span class="mono">' + esc(m.meter_id) + "</span> " + esc(m.meter_name) + "</label>"
      );
    }).join("");
    APP.drawer({
      title: "手动即时抄表",
      icon: "zap",
      body:
        '<div class="form-row"><label class="f-label" for="mk-q">搜索表计</label>' +
        '<input class="input" id="mk-q" placeholder="编号 / 名称关键字" style="width:100%"></div>' +
        '<div class="meter-pick-list" id="mk-list">' + rows + "</div>" +
        '<div class="form-row"><label class="f-label">抄表项</label><div class="chips">' +
        '<button type="button" class="chip on" data-item="cur">当前读数</button>' +
        '<button type="button" class="chip" data-item="freeze">冻结数据（15min）</button>' +
        '<button type="button" class="chip" data-item="day">日冻结</button></div></div>' +
        '<div class="kv-grid" id="mk-result" style="display:none"></div>',
      actions:
        '<button class="btn btn-ghost" data-act="cancel">取消</button>' +
        '<button class="btn btn-primary" data-act="ok">' + icon("send", 14) + "执行抄表</button>",
      onReady: function (api) {
        var item = "cur";
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
        api.el.querySelector("#mk-q").addEventListener("input", function () {
          var q = this.value.toLowerCase();
          $$(".meter-pick", api.el).forEach(function (lb) {
            lb.style.display = lb.textContent.toLowerCase().indexOf(q) >= 0 ? "" : "none";
          });
        });
        $$(".chip", api.el).forEach(function (c) {
          c.addEventListener("click", function () {
            $$(".chip", api.el).forEach(function (x) { x.classList.remove("on"); });
            c.classList.add("on");
            item = c.dataset.item;
          });
        });
        api.el.querySelector('[data-act="ok"]').addEventListener("click", function () {
          var picked = $$(".meter-pick input:checked", api.el).map(function (i) { return i.dataset.mid; });
          if (!picked.length) { APP.toast("请至少勾选一块表计", "warn"); return; }
          var seed = 5;
          var rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
          var res = $("#mk-result", api.el);
          res.style.display = "";
          res.innerHTML = picked.slice(0, 8).map(function (mid) {
            var m = meterById(mid);
            var v = Math.round((300 + rnd() * 40000) * 10) / 10;
            return (
              '<div class="kv-item"><span class="kv-k mono">' + esc(mid) + "</span>" +
              '<span class="kv-v">' + icon("check-circle", 13) + " 读数 <strong class='mono'>" + v + " kWh</strong> · 倍率 " + m.multiplier + " · 抄表成功</span></div>"
            );
          }).join("") + (picked.length > 8 ? '<div class="kv-item"><span class="kv-k"></span><span class="kv-v muted">…其余 ' + (picked.length - 8) + " 块略</span></div>" : "");
          APP.toast("即时抄表完成：" + picked.length + " 块表计读数已回填", "success");
          M.tasks.push({
            task_id: "T-M-" + String(Date.now()).slice(-4), task_type: "手动即时", task_name: "手动即时抄表（" + picked.length + " 块）",
            scope: "手动指定", period: "即时", last_run: new Date().toISOString(), last_result: "成功",
            next_run: "—", task_status: "启用", stats: { success: picked.length, fail: 0, timeout: 0 }, config_snapshot: null,
          });
        });
      },
    });
  }

  /* ---------- 抽屉：批量召测 ---------- */
  function batchDrawer() {
    var count = scopeMeters().length;
    APP.drawer({
      title: "批量召测",
      icon: "list-checks",
      body:
        '<div class="form-row"><label class="f-label" for="bk-line">线路</label>' +
        '<select class="select" id="bk-line" style="width:100%"><option value="">全部线路</option>' +
        M.lines.map(function (l) { return '<option value="' + l.line_id + '">' + esc(l.line_name) + "</option>"; }).join("") + "</select></div>" +
        '<div class="form-row"><label class="f-label" for="bk-loc">场站</label>' +
        '<select class="select" id="bk-loc" style="width:100%"><option value="">全部场站</option>' +
        M.locations.map(function (l) { return '<option value="' + l.location_id + '">' + esc(l.location_name) + "</option>"; }).join("") + "</select></div>" +
        '<div class="form-row"><label class="f-label" for="bk-sys">系统环节</label>' +
        '<select class="select" id="bk-sys" style="width:100%"><option value="">全部系统</option>' +
        M.systems.map(function (s) { return '<option value="' + s.system_code + '">' + esc(s.system_name) + "</option>"; }).join("") + "</select></div>" +
        '<p class="help" id="bk-preview">将召测 <strong>' + count + "</strong> 块表计（当前范围）</p>" +
        '<div class="batch-result" id="bk-result" style="display:none">' +
        '<div class="progress"><div class="bar" id="bk-bar" style="width:0%"></div></div>' +
        '<div class="kv-grid" id="bk-stats"></div></div>',
      actions:
        '<button class="btn btn-ghost" data-act="cancel">取消</button>' +
        '<button class="btn btn-primary" data-act="ok">' + icon("play", 14) + "开始召测</button>",
      onReady: function (api) {
        var preview = $("#bk-preview", api.el);
        var upd = function () {
          var line = $("#bk-line", api.el).value, loc = $("#bk-loc", api.el).value, sys = $("#bk-sys", api.el).value;
          var n = scopeMeters().filter(function (m) {
            return (!line || m.line_id === line) && (!loc || m.location_id === loc) && (!sys || m.system_code === sys);
          }).length;
          preview.innerHTML = "将召测 <strong>" + n + "</strong> 块表计（当前范围）";
        };
        ["bk-line", "bk-loc", "bk-sys"].forEach(function (id) {
          $("#" + id, api.el).addEventListener("change", upd);
        });
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", function () {
          if (state.batchTimer) { clearInterval(state.batchTimer); state.batchTimer = null; }
          api.close();
        });
        api.el.querySelector('[data-act="ok"]').addEventListener("click", function () {
          var line = $("#bk-line", api.el).value, loc = $("#bk-loc", api.el).value, sys = $("#bk-sys", api.el).value;
          var list = scopeMeters().filter(function (m) {
            return (!line || m.line_id === line) && (!loc || m.location_id === loc) && (!sys || m.system_code === sys);
          });
          if (!list.length) { APP.toast("所选范围无表计", "warn"); return; }
          var res = $("#bk-result", api.el);
          res.style.display = "";
          var okBtn = api.el.querySelector('[data-act="ok"]');
          okBtn.disabled = true;
          var pct = 0, done = 0, okN = 0, failN = 0, toN = 0;
          var bar = $("#bk-bar", api.el), stats = $("#bk-stats", api.el);
          state.batchTimer = setInterval(function () {
            pct = Math.min(100, pct + 8 + Math.random() * 10);
            done = Math.round(pct / 100 * list.length);
            okN = Math.max(0, done - (pct > 60 && Math.random() > 0.5 ? 1 : 0) - (pct > 85 && Math.random() > 0.7 ? 1 : 0));
            failN = done - okN - toN;
            if (pct >= 100) toN = Math.random() > 0.5 ? 1 : 0;
            bar.style.width = pct + "%";
            stats.innerHTML =
              '<div class="kv-item"><span class="kv-k">成功</span><span class="kv-v txt-ok">' + okN + "</span></div>" +
              '<div class="kv-item"><span class="kv-k">失败</span><span class="kv-v txt-danger">' + failN + "</span></div>" +
              '<div class="kv-item"><span class="kv-k">超时</span><span class="kv-v txt-danger">' + toN + "</span></div>" +
              '<div class="kv-item"><span class="kv-k">进度</span><span class="kv-v mono">' + Math.round(pct) + "%</span></div>";
            if (pct >= 100) {
              clearInterval(state.batchTimer);
              state.batchTimer = null;
              okBtn.disabled = false;
              M.tasks.push({
                task_id: "T-B-" + String(Date.now()).slice(-4), task_type: "批量召测", task_name: "批量召测（" + list.length + " 块）",
                scope: "手动指定范围", period: "即时", last_run: new Date().toISOString(),
                last_result: failN + toN > 0 ? "部分失败" : "成功", next_run: "—", task_status: "启用",
                stats: { success: okN, fail: failN, timeout: toN }, config_snapshot: null,
              });
              APP.toast("批量召测完成：成功 " + okN + " / 失败 " + failN + " / 超时 " + toN, failN + toN > 0 ? "warn" : "success");
            }
          }, 280);
        });
      },
    });
  }

  /* ---------- 抽屉：远程配置 ---------- */
  function remoteDrawer(presetMeter) {
    var meters = scopeMeters();
    var cur = { mid: presetMeter || (meters[0] && meters[0].meter_id), data: {} };
    var body =
      '<div class="form-row"><label class="f-label req" for="rc-meter">目标表计</label>' +
      '<select class="select" id="rc-meter" style="width:100%">' +
      meters.map(function (m) { return '<option value="' + m.meter_id + '"' + (m.meter_id === cur.mid ? " selected" : "") + ">" + esc(m.meter_id) + " · " + esc(m.meter_name) + "</option>"; }).join("") + "</select></div>" +
      '<div class="form-row"><label class="f-label" for="rc-baud">波特率</label>' +
      '<select class="select" id="rc-baud" style="width:100%">' + ["1200", "2400", "4800", "9600", "19200", "38400"].map(function (b) { return "<option>" + b + "</option>"; }).join("") + "</select></div>" +
      '<div class="form-row"><label class="f-label" for="rc-parity">校验方式</label>' +
      '<select class="select" id="rc-parity" style="width:100%">' + ["无", "奇", "偶"].map(function (b) { return "<option>" + b + "</option>"; }).join("") + "</select></div>" +
      '<div class="form-row"><label class="f-label" for="rc-freeze">冻结周期</label>' +
      '<select class="select" id="rc-freeze" style="width:100%">' + ["15分钟", "1小时", "日"].map(function (b) { return "<option>" + b + "</option>"; }).join("") + "</select></div>" +
      '<div class="form-row"><label class="f-label">费率时段</label><div class="tariff-chips" id="rc-tariff">' +
      ["尖", "峰", "平", "谷"].map(function (t) { return '<button type="button" class="tariff-chip on" data-t="' + t + '">' + t + "</button>"; }).join("") + "</div></div>" +
      '<div class="diff-wrap" id="rc-diff" style="display:none"><h4>' + icon("arrow-left-right", 14) + "修改前后对比（差异高亮）</h4>" +
      '<table class="diff-table"><thead><tr><th>配置项</th><th>修改前</th><th>修改后</th></tr></thead><tbody id="rc-diff-body"></tbody></table></div>' +
      '<div class="history-panel" id="rc-snaps" style="margin-top:10px"><h4>' + icon("history", 14) + "配置快照记录</h4>" +
      '<p class="muted">暂无快照，提交成功后生成（可追溯）</p></div>';
    APP.drawer({
      title: "远程配置",
      icon: "settings",
      body: body,
      actions:
        '<button class="btn btn-ghost" data-act="cancel">取消</button>' +
        '<button class="btn btn-primary" data-act="ok">' + icon("send", 14) + "提交变更</button>",
      onReady: function (api) {
        var m = meterById(cur.mid);
        var tariff = (m.tariff || []).slice();
        var sync = function () {
          cur.mid = $("#rc-meter", api.el).value;
          m = meterById(cur.mid);
          tariff = (m.tariff || []).slice();
          $("#rc-baud", api.el).value = String(m.baud);
          $("#rc-parity", api.el).value = m.parity;
          $("#rc-freeze", api.el).value = m.freeze_interval;
          $$(".tariff-chip", api.el).forEach(function (c) {
            c.classList.toggle("on", tariff.indexOf(c.dataset.t) >= 0);
          });
          $("#rc-diff", api.el).style.display = "none";
        };
        sync();
        $("#rc-meter", api.el).addEventListener("change", sync);
        $$(".tariff-chip", api.el).forEach(function (c) {
          c.addEventListener("click", function () {
            c.classList.toggle("on");
            tariff = $$(".tariff-chip.on", api.el).map(function (x) { return x.dataset.t; });
            showDiff();
          });
        });
        ["rc-baud", "rc-parity", "rc-freeze"].forEach(function (id) {
          $("#" + id, api.el).addEventListener("change", showDiff);
        });
        function showDiff() {
          var m2 = meterById(cur.mid);
          var rows = [
            ["波特率", String(m2.baud), $("#rc-baud", api.el).value],
            ["校验方式", m2.parity, $("#rc-parity", api.el).value],
            ["冻结周期", m2.freeze_interval, $("#rc-freeze", api.el).value],
            ["费率时段", (m2.tariff || []).join("/"), tariff.join("/")],
          ];
          $("#rc-diff", api.el).style.display = "";
          $("#rc-diff-body", api.el).innerHTML = rows.map(function (r) {
            var ch = String(r[1]) !== String(r[2]);
            return '<tr><td>' + esc(r[0]) + '</td><td class="mono">' + esc(r[1]) + '</td><td class="mono' + (ch ? " changed" : "") + '">' + esc(r[2]) + "</td></tr>";
          }).join("");
        }
        api.el.querySelector('[data-act="cancel"]').addEventListener("click", api.close);
        api.el.querySelector('[data-act="ok"]').addEventListener("click", function () {
          var m2 = meterById(cur.mid);
          var baud = $("#rc-baud", api.el).value;
          var parity = $("#rc-parity", api.el).value;
          var freeze = $("#rc-freeze", api.el).value;
          var changed = String(m2.baud) !== baud || m2.parity !== parity || m2.freeze_interval !== freeze || (m2.tariff || []).join(",") !== tariff.join(",");
          if (!changed) { APP.toast("未检测到配置变更", "warn"); return; }
          var snapshot = { before: { baud: m2.baud, parity: m2.parity, freeze: m2.freeze_interval, tariff: (m2.tariff || []).join("/") }, after: { baud: baud, parity: parity, freeze: freeze, tariff: tariff.join("/") }, time: new Date().toISOString() };
          APP.authModal({
            title: "权限校验 · 远程配置下发",
            desc: "远程配置将直接下发至表计 " + cur.mid + "，变更影响采集与计量，需授权后执行。",
            okMsg: "远程配置变更已下发",
          }, function () {
            m2.baud = +baud; m2.parity = parity; m2.freeze_interval = freeze; m2.tariff = tariff.slice();
            M.tasks.push({
              task_id: "T-C-" + String(Date.now()).slice(-4), task_type: "远程配置", task_name: "远程配置 · " + cur.mid,
              scope: cur.mid, period: "即时", last_run: new Date().toISOString(), last_result: "成功",
              next_run: "—", task_status: "启用", stats: { success: 1, fail: 0, timeout: 0 }, config_snapshot: snapshot,
            });
            var snaps = $("#rc-snaps", api.el);
            snaps.innerHTML = "<h4>" + icon("history", 14) + "配置快照记录</h4>" +
              '<div class="kv-grid"><div class="kv-item"><span class="kv-k mono">' + esc(fmtDT(snapshot.time)) + "</span>" +
              '<span class="kv-v">波特率 ' + esc(snapshot.before.baud) + " → " + esc(snapshot.after.baud) + " · 校验 " + esc(snapshot.after.parity) + " · 冻结 " + esc(snapshot.after.freeze) + " · 费率 " + esc(snapshot.after.tariff) + "</span></div></div>";
            APP.toast("变更已记录，可追溯", "success");
            render();
          });
        });
      },
    });
  }

  /* ---------- 渲染 ---------- */
  function scopeMeters() {
    var list = M.meters.slice();
    if (APP.state.level === "line") list = list.filter(function (m) { return m.line_id === APP.state.line; });
    return list;
  }
  function meterById(id) {
    for (var i = 0; i < M.meters.length; i++) if (M.meters[i].meter_id === id) return M.meters[i];
    return { meter_id: id, meter_name: id, baud: 9600, parity: "无", freeze_interval: "15分钟", tariff: [], multiplier: 1 };
  }

  function render() {
    var content = $("#page-content");
    var lv = APP.state.level;
    var lineLabel = lv === "line" ? LINE[APP.state.line].line_name : "线网";
    content.innerHTML =
      '<div class="page-head"><h1 class="page-title">采集任务管理</h1>' +
      '<span class="level-badge ' + (lv === "network" ? "network" : "line") + '">' + icon("list-checks", 13) + "任务调度 · " + esc(lineLabel) + "</span></div>" +
      toolbarHtml() + tableHtml();
    bind();
  }

  function bind() {
    $$('[data-act="new-task"]').forEach(function (b) {
      b.addEventListener("click", function () { taskFormDrawer(null); });
    });
    $$('[data-act="manual"]').forEach(function (b) {
      b.addEventListener("click", function () { manualDrawer(); });
    });
    $$('[data-act="batch"]').forEach(function (b) {
      b.addEventListener("click", function () {
        APP.authModal({ title: "权限校验 · 批量召测", desc: "批量召测将同时向多块表计下发召测指令，影响采集链路负载，需授权后执行。", okMsg: "批量召测审批已通过" }, function () { batchDrawer(); });
      });
    });
    $$('[data-act="remote"]').forEach(function (b) {
      b.addEventListener("click", function () {
        APP.authModal({ title: "权限校验 · 远程配置", desc: "远程配置涉及计量参数变更，需授权后执行。", okMsg: "远程配置授权通过" }, function () { remoteDrawer(null); });
      });
    });

    $$('[data-act="hist"]').forEach(function (b) {
      b.addEventListener("click", function () {
        state.expanded = state.expanded === b.dataset.id ? null : b.dataset.id;
        render();
      });
    });
    $$('[data-act="toggle"]').forEach(function (c) {
      c.addEventListener("change", function () {
        var t = M.tasks.find(function (x) { return x.task_id === c.dataset.id; });
        if (!t) return;
        t.task_status = c.checked ? "启用" : "停用";
        APP.toast("任务已" + (c.checked ? "启用" : "停用") + "：" + t.task_id, c.checked ? "success" : "warn");
        render();
      });
    });
    $$('[data-act="run"]').forEach(function (b) {
      b.addEventListener("click", function () {
        var t = M.tasks.find(function (x) { return x.task_id === b.dataset.id; });
        if (!t) return;
        if (t.task_status === "停用") { APP.toast("任务已停用，请先启用", "warn"); return; }
        t.last_run = new Date().toISOString();
        t.stats.success += t.stats.success || 1;
        APP.toast("任务已触发执行（演示）：" + t.task_id, "success");
        render();
      });
    });
    $$('[data-act="edit"]').forEach(function (b) {
      b.addEventListener("click", function () {
        var t = M.tasks.find(function (x) { return x.task_id === b.dataset.id; });
        if (t) taskFormDrawer(t);
      });
    });
    $$('[data-act="del"]').forEach(function (b) {
      b.addEventListener("click", function () {
        var t = M.tasks.find(function (x) { return x.task_id === b.dataset.id; });
        if (!t) return;
        APP.confirmBox({
          title: "删除任务",
          icon: "alert-triangle",
          body: "确认删除任务 <strong class='mono'>" + esc(t.task_id) + "</strong>（" + esc(t.task_name) + "）？删除后不可恢复。",
          okText: "确认删除",
          onOk: function () {
            M.tasks = M.tasks.filter(function (x) { return x.task_id !== t.task_id; });
            APP.toast("任务已删除：" + t.task_id, "warn");
            render();
          },
        });
      });
    });
  }

  /* ---------- 启动 ---------- */
  APP.renderShell({ active: "task", title: "采集任务管理" });
  render();
  document.addEventListener("app:levelchange", render);

  /* 深链接：详情页「远程配置」→ ?meter=ID#config */
  var presetMeter = APP.qs("meter");
  if (presetMeter && location.hash === "#config") {
    APP.authModal({ title: "权限校验 · 远程配置", desc: "远程配置涉及计量参数变更，需授权后执行。", okMsg: "远程配置授权通过" }, function () {
      remoteDrawer(presetMeter);
    });
  }
})();
