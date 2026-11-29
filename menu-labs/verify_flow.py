"""用真实浏览器验证解压包。运行 uv run --with playwright python verify_flow.py；本机需 Edge，也可设置 BROWSER_EXE。"""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from playwright.sync_api import sync_playwright


@contextmanager
def server(folder):
    process = subprocess.Popen([sys.executable, "-u", "-X", "utf8", "start.py"], cwd=folder,
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, encoding="utf-8")
    try:
        for line in process.stdout:
            match = re.search(r"http://127\.0\.0\.1:\d+/", line)
            if match:
                yield match[0]
                return
        raise RuntimeError("独立服务启动失败")
    finally:
        process.terminate()
        process.wait(timeout=10)


def exported(page, selector):
    with page.expect_download() as event:
        page.locator(selector).click()
    return json.loads(Path(event.value.path()).read_text(encoding="utf-8-sig"))


def menu_flow(page, folder):
    samples = json.loads((folder/"samples.json").read_text(encoding="utf-8"))
    good = next(i for i,s in enumerate(samples) if s["预期"]=="通过")
    bad = next(i for i,s in enumerate(samples) if s["预期"]!="通过")
    page.select_option("#scenario", str(bad))
    assert page.inner_text("#verdict")==samples[bad]["预期"]
    page.click("#practice")
    page.locator("#tests tr").first.wait_for()
    assert json.loads(page.input_value("#input"))==samples[bad]["输入"]
    assert page.is_disabled("#archive") and page.is_disabled("#retest")
    page.fill("#note","独立验收：核对原始数据和业务口径")
    page.click("#review")
    page.click("#retest")
    assert page.is_disabled("#archive")
    page.select_option("#fixture",str(good))
    page.click("#retest")
    assert page.is_enabled("#archive")
    page.fill("#input","{}")
    assert page.is_disabled("#archive")
    page.select_option("#fixture",str(good))
    page.click("#archive")
    page.reload()
    page.locator("#tests tr").first.wait_for()
    record=exported(page,"#export")
    assert record["archived"] and record["before"]["input"]==samples[bad]["输入"]
    assert record["note"]=="独立验收：核对原始数据和业务口径"
    assert len(record["attempts"])==2
    for attempt, index in zip(record["attempts"],[bad,good]):
        assert attempt["input"]==samples[index]["输入"]
        assert attempt["output"]["status"]==samples[index]["预期"]
        assert attempt["output"]["facts"]
    assert page.is_disabled("#archive") and page.is_disabled("#retest")
    return "异常或缺数 → 拒绝归档 → 通过样本复测 → 归档 → 刷新并读回下载证据"


def supply_flow(page):
    assert page.is_disabled("#close")
    page.fill("#note","独立验收：核对分区进出电量")
    page.click("#review")
    for scene in ["same","gap","normal"]:
        page.select_option("#next",scene)
        page.click("#retest")
        assert page.is_enabled("#close")== (scene=="normal")
    page.click("#close")
    page.reload()
    r=exported(page,"#evidence")
    assert r["closed"] and r["initial"]["status"]=="建议复核"
    assert [a["status"] for a in r["attempts"]]==["建议复核","计量待补","通过"]
    prev=r["initial"]["rows"][-1]["stamp"]
    for a in r["attempts"]:
        rows=a["rows"]
        assert rows[0]["stamp"]>prev
        prev=rows[-1]["stamp"]
        valid=[v for v in rows if v["feederB"] is not None]
        numerator=sum(v["incoming"]-v["feederA"]-v["feederB"] for v in valid)
        assert abs(100*numerator/sum(v["incoming"] for v in valid)-a["rate"])<1e-8
    return "异常与缺表分别拦截 → 后续日期恢复 → 归档导出 → 由表计重算线损率"


def ticket_flow(page, health):
    if health:
        page.select_option("#scenario","wear")
    button="#next" if health else "#advance"
    for note in ["核对模拟测点","第一次处置"]:
        page.fill("#note",note)
        page.click(button)
    page.select_option("#repair" if health else "#after","no" if health else "unchanged")
    page.click(button)
    page.fill("#note","再次处置并核对测点")
    page.click(button)
    page.select_option("#repair" if health else "#after","yes" if health else "restored")
    page.click(button)
    report=exported(page,"#exportTicket")
    assert report["state" if health else "status"]=="已关闭"
    log=report["log"]
    assert len(log)==5
    state="next" if health else "status"
    assert log[2][state]=="待处置" and log[4][state]=="已关闭"
    stamp="day" if health else "stamp"
    assert log[2]["measurements"][-1][stamp] < log[4]["measurements"][0][stamp]
    page.reload()
    if health:
        page.select_option("#scenario","wear")
    assert exported(page,"#exportTicket")==report
    return "核查 → 处置 → 失败返修 → 新测点复测 → 关闭 → 刷新导出工单"


def savings_flow(page):
    page.select_option("#scenario","missing")
    assert not page.is_visible("#accept")
    page.click("#fix")
    page.fill("#note","复核原始电表依据")
    page.click("#return")
    page.fill("#note","核对补证后的计量记录")
    page.click("#accept")
    report=exported(page,"#report")
    assert [entry["type"] for entry in report["history"]]==["补证","退回补证","核算已复核"]
    assert len(report["months"])==12 and report["totals"]
    page.reload()
    page.select_option("#scenario","missing")
    assert exported(page,"#report")==report
    return "缺表拦截 → 补证核算 → 退回与复核 → 刷新导出年度报告"


def browser_check(browser, folder):
    with server(folder) as url:
        context=browser.new_context()
        try:
            page=context.new_page()
            page.set_default_timeout(6000)
            errors=[]
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(url)
            if (folder/"samples.json").exists():
                detail=menu_flow(page,folder)
            elif page.locator("#scatter").count():
                detail=supply_flow(page)
            elif page.locator("#audit").count():
                detail=savings_flow(page)
            else:
                detail=ticket_flow(page, bool(page.locator("#train").count()))
            assert not errors, errors
            return detail
        finally:
            context.close()


def launch(runtime):
    path=os.environ.get("BROWSER_EXE")
    return runtime.chromium.launch(executable_path=path,channel=None if path else "msedge",headless=True)


if __name__=="__main__":
    with sync_playwright() as runtime:
        browser=launch(runtime)
        print("PASS",browser_check(browser,Path(__file__).resolve().parent))
        browser.close()
