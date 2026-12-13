import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
server=subprocess.Popen([sys.executable,"-m","http.server","8765","--bind","127.0.0.1"],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
base="http://127.0.0.1:8765/"
errors=[]; checks=[]
shots=root/"qa-screenshots"; shots.mkdir(exist_ok=True)
def check(label, cond):
    checks.append((label,bool(cond)))
    print(("PASS " if cond else "FAIL ")+label,flush=True)
try:
    time.sleep(1)
    with sync_playwright() as p:
        browser=p.chromium.launch()
        for viewport in [{"width":1440,"height":900},{"width":390,"height":844}]:
            page=browser.new_page(viewport=viewport)
            page.on("pageerror",lambda err: errors.append(str(err)))
            for f in sorted(root.glob("*.html")):
                res=page.goto(base+f.name,wait_until="domcontentloaded")
                page.wait_for_timeout(250)
                if f.name in ["index.html","monitoring.html","committee.html","knowledge-library.html","organizations.html"]:
                    page.screenshot(path=str(shots/f"{viewport['width']}-{f.stem}.png"))
                check(f"{viewport['width']} {f.name} HTTP",res and res.ok)
                check(f"{viewport['width']} {f.name} no horizontal overflow",page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"))
                footer=page.locator(".rights-footer.rf-v2")
                check(f"{viewport['width']} {f.name} footer 4 groups / 20 links",footer.locator(".rf-group").count()==4 and footer.locator(".rf-group a").count()==20)
                check(f"{viewport['width']} {f.name} footer responsive columns",footer.locator(".rf-directory").evaluate("(e) => getComputedStyle(e).gridTemplateColumns.split(' ').length")== (4 if viewport["width"]>760 else 2))
                check(f"{viewport['width']} {f.name} footer within viewport",footer.evaluate("(e) => e.scrollWidth <= e.clientWidth+2"))
                if f.name in ["index.html","monitoring.html","committee.html","knowledge-library.html","organizations.html"]:
                    dismiss=page.locator("#pn-dismiss")
                    if dismiss.is_visible():
                        dismiss.click()
                    footer.scroll_into_view_if_needed()
                    page.wait_for_timeout(200)
                    # Isolate the actual rendered footer from sticky header and floating widgets for the design review.
                    footer.screenshot(path=str(shots/f"{viewport['width']}-{f.stem}-footer.png"),timeout=15000,style=".rights-header{visibility:hidden!important} #haqqi-launch,#back-to-top{visibility:hidden!important}")
            page.goto(base+"monitoring.html")
            page.locator("#k-search").fill("ليبيا")
            check("monitoring filter Libya",page.locator("#countries .k-record:visible").count()==1)
            page.goto(base+"knowledge-library.html")
            page.locator("#global-q").fill("الحقوق الثقافية")
            page.locator("#global-results article").first.wait_for(timeout=10000)
            check("unified search",page.locator("#global-results").inner_text().find("بسام")>=0)
            page.goto(base+"committee.html")
            check("11 general comments",page.locator("#general-comments article").count()==11)
            page.locator("#gc-5 a[href='./#article-19']").click()
            page.locator("#reader").wait_for(state="visible",timeout=15000)
            check("article 19 deep link","19" in page.locator("#reader-title").inner_text())
            page.goto(base+"index.html")
            page.evaluate("localStorage.removeItem('rights-privacy-v1')")
            page.reload(wait_until="domcontentloaded")
            page.locator("#rights-privacy-notice").wait_for(state="visible")
            page.locator("#haqqi-launch").click()
            frame=page.frame_locator("#haqqi-float iframe")
            frame.locator("#q").fill("التعليق العام رقم 5")
            frame.locator("#submit").click()
            frame.get_by_text("حقّي — مراجع إضافية",exact=True).wait_for(timeout=20000)
            check("HAQQI comment 5","العيش المستقل" in frame.locator("#chat-log").inner_text())
            page.screenshot(path=str(shots/f"{viewport['width']}-haqqi.png"))
            page.locator(".hq-close").click()
            check("HAQQI closes",not page.locator("#haqqi-float").is_visible())
            page.close()
        browser.close()
    check("no JS page errors",not errors)
    print(json.dumps({"checks":checks,"js_errors":errors},ensure_ascii=False),flush=True)
    if not all(v for _,v in checks):sys.exit(1)
finally:
    server.terminate()
