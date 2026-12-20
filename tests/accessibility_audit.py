"""Automated WCAG 2.2 AA screening (not a conformance certificate)."""
import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
axe=root/"node_modules/axe-core/axe.min.js"
out=root/"qa-accessibility";out.mkdir(exist_ok=True)
base="http://127.0.0.1:8767/"
server=subprocess.Popen([sys.executable,"-m","http.server","8767","--bind","127.0.0.1"],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
records=[]
def audit(page,name,width):
    page.add_script_tag(path=str(axe))
    result=page.evaluate("""async () => {
      const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},resultTypes:['violations','incomplete','passes']});
      return {violations:r.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,help:v.help,helpUrl:v.helpUrl,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),manual:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length})),passes:r.passes.length}
    }""")
    records.append({"page":name,"width":width,**result})
    print("AUDIT",name,width,"violations",[(v["id"],len(v["nodes"]),[n["target"] for n in v["nodes"][:3]]) for v in result["violations"]],"manual",len(result["manual"]),flush=True)
try:
    time.sleep(1)
    with sync_playwright() as p:
        browser=p.chromium.launch()
        for width in [320,1440]:
            page=browser.new_page(viewport={"width":width,"height":900})
            page.set_default_timeout(15000)
            page.route("**/v1/site/announcement",lambda r:r.fulfill(status=200,headers={"Access-Control-Allow-Origin":"*"},json={"enabled":True,"kind":"update","text":"تحديث تجريبي للمنصة","linkLabel":"أرسل ملاحظة","linkUrl":"/contact.html","imageUrl":"","imageAlt":""}))
            for f in sorted(root.glob("*.html")):
                page.goto(base+f.name,wait_until="domcontentloaded")
                if page.locator(".rights-header").count():page.locator("#rights-announcement").wait_for(timeout=5000)
                page.wait_for_timeout(150)
                dismiss=page.locator("#pn-dismiss")
                if dismiss.is_visible():dismiss.click()
                audit(page,f.name,width)
                toggle=page.locator("#rh-contrast,#contrast").first
                if toggle.count():
                    toggle.click()
                    assert page.locator("html").evaluate("(e)=>e.classList.contains('rights-hc')")
                    assert toggle.get_attribute("aria-pressed")=="true"
                    assert page.locator("body").evaluate("(e)=>getComputedStyle(e).backgroundColor")=="rgb(8, 8, 8)"
                    audit(page,f.name+"/high-contrast",width)
                    page.reload(wait_until="domcontentloaded")
                    page.wait_for_function("document.documentElement.classList.contains('rights-hc')")
                    assert page.locator("#rh-contrast,#contrast").first.get_attribute("aria-pressed")=="true"
                    page.locator("#rh-contrast,#contrast").first.click()
                    assert not page.locator("html").evaluate("(e)=>e.classList.contains('rights-hc')")
            page.goto(base+"engineering-codes.html",wait_until="domcontentloaded")
            page.locator("#download-country option").nth(249).wait_for(state="attached")
            page.locator("[data-download=ludc-2025]").click()
            page.locator("#download-dialog").wait_for(state="visible")
            audit(page,"engineering/download-dialog",width)
            page.keyboard.press("Escape")
            page.locator("#rh-contrast").click()
            page.locator("[data-download=ludc-2025]").click()
            audit(page,"engineering/download-dialog/high-contrast",width)
            page.keyboard.press("Escape")
            page.goto(base+"assistant.html?haqqi=compact",wait_until="domcontentloaded")
            page.wait_for_function("document.documentElement.classList.contains('rights-hc')")
            audit(page,"assistant/compact/high-contrast",width)
            page.goto(base+"index.html",wait_until="domcontentloaded")
            page.locator("#contrast").click()
            assert not page.locator("html").evaluate("(e)=>e.classList.contains('rights-hc')")
            api="https://myrights-downloads.3bdusalam.workers.dev"
            def mock(route):
                req=route.request
                h={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, OPTIONS"}
                if req.method=="OPTIONS":return route.fulfill(status=204,headers=h)
                if "/v1/admin/announcement" in req.url:
                    return route.fulfill(status=200,headers=h,json={"enabled":False,"kind":"update","text":"نسخة تجريبية","linkLabel":"أرسل ملاحظة","linkUrl":"/contact.html","imageUrl":"","imageAlt":""})
                if "/v1/stats" in req.url:
                    return route.fulfill(status=200,headers=h,json={"total":2,"countries":1,"networkCountries":1,"documents":1,"byCountry":[{"label":"LY","count":2}],"byNetworkCountry":[{"label":"LY","count":2}],"byMonth":[{"label":"2026-12","count":2}],"byCode":[{"label":"ludc-2025","count":2}],"byRole":[],"byPurpose":[],"catalog":{"countries":["LY"],"codes":[{"id":"ludc-2025","title":"اللائحة الليبية"}],"roles":{},"purposes":{}}})
                if "/v1/admin/documents" in req.url:
                    return route.fulfill(status=200,headers=h,json={"documents":[{"id":"ludc-2025","title":"اللائحة الليبية","source":"https://tadamon.gov.ly/ludc2025/","status":"draft","size":13573883,"sha256":"a"*64}],"maxBytes":20971520})
                return route.fulfill(status=404,headers=h)
            page.route(api+"/**",mock)
            page.goto(base+"admin/dashboard.html",wait_until="domcontentloaded")
            audit(page,"admin/login",width)
            page.locator("#token").fill("qa-browser-only-key")
            page.locator("#login button[type=submit]").click()
            page.locator("#dashboard").wait_for(state="visible")
            page.locator("#docs-table table").wait_for(state="visible")
            page.wait_for_function("!document.getElementById('announcement-save').disabled")
            audit(page,"admin/dashboard",width)
            page.close()
        browser.close()
    (out/"wcag-automated.json").write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding="utf-8")
    print("SUMMARY screens",len(records),"screens_with_violations",sum(bool(r["violations"]) for r in records),"rule_instances",sum(len(r["violations"]) for r in records),"flagged_nodes",sum(len(v["nodes"]) for r in records for v in r["violations"]),flush=True)
finally:
    server.terminate()
