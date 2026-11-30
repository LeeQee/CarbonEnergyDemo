# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Shenzhen Metro Energy
**Generated:** 2026-11-27 14:50:22
**Category:** Sustainable Energy / Climate Tech
**Token files:** `tokens.json` (W3C Design Tokens Community Group JSON).
Token files are master-level only; `--page` overrides do not emit tokens.
**Design Dials:** Variance 4/10 (Balanced / Modern) | Motion 3/10 (Subtle) | Density 8/10 (Dense / Dashboard)

---

## Global Rules

### Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#059669` | `--color-primary` |
| On Primary | `#000000` | `--color-on-primary` |
| Secondary | `#10B981` | `--color-secondary` |
| On Secondary | `#0F172A` | `--color-on-secondary` |
| Accent/CTA | `#059669` | `--color-accent` |
| On Accent/CTA | `#000000` | `--color-on-accent` |
| Background | `#ECFDF5` | `--color-background` |
| Foreground | `#064E3B` | `--color-foreground` |
| Card | `#FFFFFF` | `--color-card` |
| Card Foreground | `#064E3B` | `--color-card-foreground` |
| Muted | `#E8F1F3` | `--color-muted` |
| Muted Foreground | `#475569` | `--color-muted-foreground` |
| Border | `#A7F3D0` | `--color-border` |
| Destructive | `#DC2626` | `--color-destructive` |
| On Destructive | `#FFFFFF` | `--color-on-destructive` |
| Ring | `#059669` | `--color-ring` |

**Color Notes:** Nature green + solar gold [Accent adjusted from #FBBF24]

### 能源语义色（Energy Semantic Colors）

**状态色**（必须「颜色 + 图标 + 文字」三者并用，禁止只靠颜色传达状态）：

| 状态 | Hex | CSS Variable | 图标（Lucide） | 用途 |
|------|-----|--------------|----------------|------|
| 正常 | `#059669` | `--energy-status-normal` | `check-circle` | 设备运行正常、能耗达标 |
| 预警 | `#F59E0B` | `--energy-status-warning` | `alert-triangle` | 能耗超限、需关注 |
| 告警 | `#DC2626` | `--energy-status-alarm` | `octagon-alert` | 故障、超限停机 |
| 维护 | `#64748B` | `--energy-status-maintenance` | `wrench` | 检修、计划维护 |
| 离线 | `#94A3B8` | `--energy-status-offline` | `unplug` | 采集中断、无数据 |

**层级色**（线网/线路/站点用同一绿色色阶加深区分，同时用页面标题 + 徽章文字「线网」「线路」双编码）：

| 层级 | Hex | CSS Variable |
|------|-----|--------------|
| 线网级 | `#064E3B` | `--energy-level-network` |
| 线路级 | `#059669` | `--energy-level-line` |
| 站点级 | `#10B981` | `--energy-level-station` |

**图表分类色**（多系列必须叠加线型/标记区分，不能只靠色相）：`#059669` → `#0EA5E9` → `#F59E0B` → `#8B5CF6` → `#F97316` → `#14B8A6` → `#64748B`（对应 `--energy-chart-series-1..7`）

### Typography

- **Heading Font:** Noto Sans SC（600/700，回退 HarmonyOS Sans SC / PingFang SC / 微软雅黑）
- **Body Font:** Noto Sans SC（400/500，正文 ≥12px，行高 1.5）
- **Data Font:** JetBrains Mono / Roboto Mono（仅用于数值、仪表读数、能耗数据；正文数字可用 `font-variant-numeric: tabular-nums` 对齐）
- **Mood:** dashboard, data, analytics, technical, precise
- **中文排版：** 标题字重 600-700；正文 14px/1.6；表格 12-13px；数值一律右对齐 + tabular-nums
- **Google Fonts:** [Noto Sans SC + JetBrains Mono](https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&family=JetBrains+Mono:wght@400;600&display=swap)（内网部署请使用本地字体文件，避免外网依赖）

**CSS Import:**
```css
@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&family=JetBrains+Mono:wght@400;600&display=swap');
```

### Spacing Variables

*Density: 8/10 — Dense / Dashboard*

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `2px` / `0.125rem` | Tight gaps |
| `--space-sm` | `4px` / `0.25rem` | Icon gaps, inline spacing |
| `--space-md` | `8px` / `0.5rem` | Standard padding |
| `--space-lg` | `12px` / `0.75rem` | Section padding |
| `--space-xl` | `16px` / `1rem` | Large gaps |
| `--space-2xl` | `24px` / `1.5rem` | Section margins |
| `--space-3xl` | `32px` / `2rem` | Hero padding |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |
| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |
| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |
| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |

---

## Component Specs

### Buttons

```css
/* Primary Button */
.btn-primary {
  background: #059669;
  color: #000000;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}

.btn-primary:hover {
  opacity: 0.9;
  transform: translateY(-1px);
}

/* Secondary Button */
.btn-secondary {
  background: transparent;
  color: #064E3B;
  border: 2px solid #059669;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}
```

### Cards

```css
.card {
  background: #ECFDF5;
  border-radius: 12px;
  padding: 24px;
  box-shadow: var(--shadow-md);
  transition: all 200ms ease;
  cursor: pointer;
}

.card:hover {
  box-shadow: var(--shadow-lg);
  transform: translateY(-2px);
}
```

### Inputs

```css
.input {
  padding: 12px 16px;
  border: 1px solid #E2E8F0;
  border-radius: 8px;
  font-size: 16px;
  transition: border-color 200ms ease;
}

.input:focus {
  border-color: #059669;
  outline: none;
  box-shadow: 0 0 0 3px #05966920;
}
```

### Modals

```css
.modal-overlay {
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.modal {
  background: white;
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--shadow-xl);
  max-width: 500px;
  width: 90%;
}
```

---

## Style Guidelines

**Style:** Organic Biophilic

**Keywords:** Nature, organic shapes, green, sustainable, rounded, flowing, wellness, earthy, natural textures

**Best For:** Wellness apps, sustainability brands, eco products, health apps, meditation, organic food brands

**Key Effects:** Rounded corners with a **dense-dashboard radius scale**（覆盖原生的 16-24px 大圆角，管理端一律收紧）：卡片 8px、面板/弹窗 12px、按钮/输入框 6px、徽章 999px（胶囊）；自然阴影、SVG 图标

### Dashboard Pattern

**Pattern Name:** Data-Dense Dashboard + Real-Time Monitoring（源自「Status Page / Incident Management」产品模式检索）

- **信息架构（分层下钻）：** 线网级总览 → 线路级管理 → 站点/设备级明细，三级钻取；顶部「线网 / 线路」切换 + 左侧功能导航 + 面包屑，任何页面可直达（深链接）。
- **实时感知：** 实时负荷曲线（流式面积图，支持暂停/缩放）、KPI 卡片（当前值 + 趋势 + 环比）、告警中心（预警/告警分级列表）。
- **数据驱动：** 能耗趋势、分类构成、节能成效对比，全部配数据表格兜底（图表 a11y 回退：可见表格 + 趋势摘要）。
- **状态表达：** 状态徽章 = 颜色 + 图标 + 文字；告警不能只靠红色。
- **响应式：** 表格用 `overflow-x-auto` 容器横向滚动，或降级为卡片列表；移动端禁用横向页面滚动。
- **动效：** Subtle（300-400ms 入场、状态变化 150-300ms 过渡），尊重 `prefers-reduced-motion`。

---

## Motion

**Scroll Reveal** (Subtle) — Trigger: scroll (viewport enter) | Duration: 300-400ms | Easing: `power1.out`

```js
gsap.from(el, { opacity: 0, y: 12, duration: 0.35, ease: 'power1.out', scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none reverse' } });
```

**Framework notes:** Requires the ScrollTrigger plugin registered once via gsap.registerPlugin(ScrollTrigger); Use matchMedia('(prefers-reduced-motion: reduce)') to skip non-essential motion and render the final state immediately

- ✅ Keep the y offset small (8-16px) so it reads as a fade, not a slide
- ❌ Don't reveal below-the-fold content needed for SEO/crawlers as invisible-by-default without a no-JS fallback
- ⚡ toggleActions 'play none none reverse' avoids re-triggering on every scroll direction change

---

## Anti-Patterns (Do NOT Use)

- ❌ Greenwashing
- ❌ No real data

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile
