# 深圳地铁能源管理

本仓库包含原型、34 个本地模拟验证子系统，以及从 Demo 进入生产开发的实施计划。产品经理可先按[门户说明](metro-portal/README.md)启动本地门户，从对应菜单看演示、跟练并下载源码。

## 开发交接入口

| 我现在要做什么 | 从哪里开始 |
|---|---|
| 确认需求、技术选型、服务边界和首个 API | [需求与架构](docs/engineering/需求与架构.md) |
| 领取开发任务、查看依赖、登记 PR | [生产开发任务表](docs/engineering/开发计划.md) |
| 查实体关系、字段、约束和迁移 | [数据库设计](docs/engineering/数据库设计.md) · [MySQL 5.7 初始 DDL](db/mysql57/V001__energy_core.sql) |
| 跑测试、核对业务指标、提交 Git 或提 PR | [验收与 PR 规程](docs/engineering/验收与PR.md) |
| 委托 AI 实现或审查本项目任务 | [仓库技能 metro-energy-delivery](.agents/skills/metro-energy-delivery/SKILL.md) |

例如，把仓库交给开发者后，可以说“按开发计划领取 F01，建工程底座并提交本地验收记录”；在支持仓库技能的 Codex 会话中可使用 `$metro-energy-delivery`。其他工具或人工开发者可直接打开同一份 SKILL.md。

历史 Demo 验收、生产功能开发和现场验收分别留证。原型是 Git 子模块，首次检出时运行 `git submodule update --init --recursive`。[模拟业务验收说明](metro-portal/子系统验收说明.md)
