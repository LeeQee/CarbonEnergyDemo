"""生成离线学习报告和负荷曲线。"""

from html import escape

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
from matplotlib import font_manager

FONT_CHOICES = ("Microsoft YaHei", "Noto Sans CJK SC", "SimHei", "PingFang SC")
available = {font.name for font in font_manager.fontManager.ttflist}
chart_font = next((font for font in FONT_CHOICES if font in available), None)
if chart_font:
    plt.rcParams["font.family"] = chart_font
plt.rcParams["axes.unicode_minus"] = False


def curve(rows, limit, directory, *, scenario=False):
    def label(chinese, english):
        return chinese if chart_font else english

    fig, ax = plt.subplots(figsize=(11.5, 4.3), layout="constrained")
    x = rows.target_at
    ax.fill_between(x, rows.low_kw, rows.high_kw, color="#0b806a", alpha=0.16,
                    label=label("名义 90% 预测区间", "Nominal 90% interval"))
    ax.plot(x, rows.predicted_kw, color="#087765", linewidth=2.2, label="LightGBM")
    ax.plot(x, rows.baseline_kw, color="#52637a", linestyle="--", linewidth=1.3,
            label=label("上周同期基线", "Last-week baseline"))
    if not scenario:
        ax.plot(x, rows.actual_kw, color="#2669b5", linewidth=1.3, label=label("回放实测（合成）", "Synthetic actual"))
    ax.axhline(limit, color="#b14925", linestyle=":", linewidth=1.5, label=label("预警阈值", "Warning threshold"))
    ax.set(title=label("虚拟地铁 DEMO-01：未来 24 小时负荷", "DEMO-01: next 24 hours"),
           ylabel="kW", xlabel=label("15 分钟区间的结束时间（北京时间）", "Interval end, UTC+8"))
    ax.xaxis.set_major_locator(mdates.HourLocator(interval=3))
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%m-%d %H:%M"))
    ax.grid(axis="y", color="#dde5ea")
    ax.legend(loc="upper right", ncol=2, frameon=False)
    fig.savefig(directory / "curve.png", dpi=155)
    plt.close(fig)


def html_report(path, title, intro, *, table=None, notes=(), chart=False, downloads=()):
    def esc(text):
        return escape(str(text), quote=True)

    body = ""
    if chart:
        body += '<figure><img src="curve.png" alt="未来 24 小时预测曲线和阈值"></figure>'
    if table is not None:
        body += table.to_html(index=False, border=0, na_rep="—")
    body += "".join(f"<p>{esc(note)}</p>" for note in notes)
    if downloads:
        body += '<div class="links">' + " · ".join(f'<a href="{esc(link)}">{esc(label)}</a>' for label, link in downloads) + "</div>"
    path.write_text(f"""<!doctype html><html lang="zh-CN"><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>{esc(title)}</title>
<style>body{{font:16px/1.65 system-ui,'Microsoft YaHei',sans-serif;color:#162c34;background:#f4f8f7;margin:0}}
main{{max-width:1120px;margin:35px auto;padding:0 22px}}h1{{line-height:1.2}}.tag{{font-size:14px;color:#086757}}
table{{border-collapse:collapse;background:white;width:100%;margin:24px 0}}th,td{{text-align:right;padding:9px 12px;border-bottom:1px solid #dce6e5;font-variant-numeric:tabular-nums}}
th:first-child,td:first-child{{text-align:left}}th{{background:#e3f0ec}}figure{{margin:16px 0}}img{{max-width:100%}}a{{color:#075f53}}.links{{padding:14px 0}}</style>
<main><p class="tag">地铁负荷预测教学 Demo · 合成数据</p><h1>{esc(title)}</h1><p>{esc(intro)}</p>{body}</main></html>""", encoding="utf-8")
