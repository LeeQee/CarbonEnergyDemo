# AGENTS.md — 本项目开发约束（任何模型 / Agent 接手必读）

xxx地铁能源管理平台 · 二期投标原型（纯静态 HTML+JS）。在本目录做任何原型开发前，必须先读：

1. `.qoder/skills/metro-energy-prototype/SKILL.md` — 铁律 + 口径红线 + 高频坑
2. `开发交接说明.md` — 文件地图 / HTML·JS 模板 / APP·EUI API / 数据契约 / 菜单接线 / 验证清单

## 铁律速览（不可违反）

- **图表用 ECharts**（CDN echarts@5.5.0）、**三维用 three.js**（0.149.0，离线回退 2.5D）；禁止手撸复杂图表。
- **数据只增不改**：`prototype/data/energy.js` 仅末尾追加（`mulberry32` 确定性随机、口径自洽）；`prototype/data/mock.js` 只读。
- **模块化 6 步**：需求确认 → 数据模型 → 页面规范 → 模拟数据 → 原型 → 验证；一次一个模块，每步与用户确认。
- **每页必过验证**：`node --check` + 浏览器控制台零 error/warn + 正文无 `NaN`/`undefined`。
- **交付完整**：点到的页面全部真实可用，不留半成品占位；仅未开发模块可标 `soon`。
- **口径红线**：强度/归一化指标（碳强度/线损率/COP/IPLV/单位能耗等）必须带 `E.tip` 悬浮提示；验收指标口径与标书一致（负荷预测≥92%、异常诊断≥85%/误报≤10%、碳核算≤3%、完整率≥99.5%、大屏刷新≤5s）。

## 关键文件

- 需求：`需求文档-线网能源管理功能.md`（§3 八大模块、§5 验收）
- 路线图：`后续模块并行开发任务.md`
- 设计系统：`design-system/shenzhen-metro-energy/`
- 共享库：`prototype/assets/energy-ui.js`（EUI）、`app.js`（NAV_TREE/APP）、`data/energy.js`
