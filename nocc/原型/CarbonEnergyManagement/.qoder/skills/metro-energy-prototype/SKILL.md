---
name: metro-energy-prototype
description: 开发/续做xxx地铁能源管理平台二期投标原型（纯静态 HTML+JS，位于 D:\code\Test\深圳地铁5期原型）。当需要新建或修改 prototype 页面、assets 脚本、data/energy.js 模拟数据、左侧菜单接线，或按模块推进 M3–M8（能源报告/关联建模分析/性能管理/故障管理/配置管理/接口管理）时使用。强制：图表用 ECharts、三维用 three.js、数据只增不改、每页走 6 步流程并通过 node --check + 浏览器零报错验证。
---

# xxx地铁能源管理平台 · 二期原型开发规范

面向本项目（`D:\code\Test\深圳地铁5期原型`）的所有原型开发工作。**无论哪个模型接手，开工前必须先读本规范与《开发交接说明.md》。**

## 触发场景

- 续做 M3–M8 模块（能源报告 / 关联建模分析 / 性能管理 / 故障管理 / 配置管理 / 接口管理）。
- 新建/修改 `prototype/*.html`、`prototype/assets/*.js`、`prototype/data/energy.js`、左侧菜单（`app.js` 的 `NAV_TREE`）。
- 任何"开发原型页面"的请求。

## 任务进度（开工前必查，完成后必更）

- 完成/未完成模块的最新状态记录在 `references/task-progress.md`，这是唯一权威进度。
- **每次执行前**：读该文件，确认当前进行中模块与下一步。
- **每完成一个模块/里程碑**：立即更新该文件（状态 ✅ + 更新时间），并与项目根 `后续模块并行开发任务.md` §2 状态表保持一致。
- 当前基线：M1 表计管理 ✅、M2 能源监控 ✅；M3–M8 待开发。

## 铁律（不可违反）

1. **模块化 6 步流程**：需求确认 → 数据模型 → 页面规范 → 模拟数据 → 原型开发 → 验证。每步与用户确认后再进下一步，一次只做一个模块。
2. **图表用 ECharts**（CDN `echarts@5.5.0`），**三维用 three.js**（`0.149.0`，离线回退 2.5D SVG）。禁止手撸复杂图表（折线/堆叠/柱状/饼图环形/桑基/仪表/双轴全走 ECharts）；仅 KPI 内嵌迷你图可轻量 DOM 实现。
3. **数据只增不改**：`data/energy.js` 只能在末尾追加新表（用 `mulberry32(seed)` 确定性随机，合计/占比自洽可校验）；`data/mock.js` 只读。改动既有表会破坏已验证页面。
4. **动手前必读** `开发交接说明.md`（尤其 §6 数据契约、§11 高频坑、§12 验证清单）。
5. **每页必过验证**：`node --check` 语法通过 + 浏览器 `listConsoleMessages` 零 error/warn + 页面正文无 `NaN`/`undefined`。
6. **交付完整**：用户点到的页面必须全部真实可用；只有尚未开发的模块才可标 `soon`（"规划"），不留半成品占位。

## 口径红线（展示口径必须一致，来自标书 §5）

大屏刷新 ≤5s、钻取 ≤3s、采集周期最高 ≥1s（常规 5s–24h）；负荷预测准确率 ≥92%（分级分系统 ≥88%）；异常诊断准确率 ≥85%、误报率 ≤10%；节能量核算 ≤10%；碳核算 ≤3%；完整率 ≥99.5%（重要计量 ≥99.9%）；在线率红线 99.9%。

所有强度/归一化指标必须带 `E.tip(标题, 公式, 来源)` 悬浮提示：碳排放强度（双口径）、线损率、牵引网损耗率、冷源 COP、IPLV、环控能效、单位客运量/运营里程/建筑面积能耗、输配系数、冷却塔逼近度。

## 关键文件

| 文件 | 用途 |
|---|---|
| `需求文档-线网能源管理功能.md` | §3 八大模块口径、§5 验收指标 |
| `后续模块并行开发任务.md` | 模块范围、执行顺序、每模块 6 步路径 |
| `开发交接说明.md` | 文件地图 / HTML·JS 模板 / APP·EUI API / 数据契约 / 菜单接线 / 层级路由 / 高频坑 / 验证清单 |
| `design-system/shenzhen-metro-energy/` | MASTER.md、ARCHITECTURE.md、pages/*.md 页面规范 |
| `prototype/assets/energy-ui.js` | `EUI` 辅助库（E.chart/E.tip/E.fmt/E.domainColor/E.SERIES/E.disposeAll…） |
| `prototype/assets/app.js` | `NAV_TREE`（8 模块菜单）、`renderShell`、`APP.*` |
| `prototype/data/energy.js` | 能量域数据（只增不改） |

## 高频坑（已反复踩过，务必规避）

1. **引号拼接**：不要把 `style="..."`/`class="..."` 双引号属性写进双引号 JS 字符串。用单引号 JS 字符串配双引号属性，或 `"文本 <span style='color:red'>x</span>"`。写完必跑 `node --check`。
2. **ECharts 重渲染**：同页切换层级/指标/视角前先 `E.disposeAll()`，再 `render()`。
3. **`saving_rate` 在 `M.savingKpi`**，不在 `lineEnergyProfile`。
4. **线路级页面** init 前强制 `APP.state.level = "line"` + 写 `sm-level`；**线网级页面** `levelchange` 到 line 时跳 `line-energy.html`（线路页到 network 跳 `net-overview.html`）。
5. **脚本顺序固定**：`mock.js → energy.js → icons.js → app.js → echarts → energy-ui.js → 页面.js`。
6. **`renderShell` 会清空 `#page-content`**，`app:levelchange` 回调里要重新 `render()`。
7. 图标只用 `icons.js` 已注册名；缺的追加到 `ICONS`（Lucide 内联 SVG，禁 emoji）。

## 菜单接线（上线一个页面）

在 `app.js` 的 `NAV_TREE` 中找到对应条目，去掉 `soon: true`、填 `href`、（线路页加 `levels:["line"]`）。已预留 soon 条目的 key 见 `开发交接说明.md` §7。

## 验证清单（每页必过）

```bash
cd "D:/code/Test/深圳地铁5期原型/prototype"
node --check assets/<页面>.js
```

浏览器（in-app browser / node-repl）：打开页面 → 控制台零 error/warn → 正文无 `NaN`/`undefined` → KPI 卡数正确、ECharts canvas 存在、菜单 active 高亮正确、层级/线路切换不报错。

## 交付后

- 更新 `后续模块并行开发任务.md` 中该模块状态为完成。
- 向用户汇报：页面清单、关键口径落点、验证结果，等待确认后再进下一模块。
