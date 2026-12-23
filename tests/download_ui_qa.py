import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
server=subprocess.Popen([sys.executable,"-m","http.server","8766","--bind","127.0.0.1"],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
base="http://127.0.0.1:8766/"
api="https://myrights-downloads.3bdusalam.workers.dev"
data={"total":2,"countries":2,"byCountry":[{"label":"LY","count":1},{"label":"GB","count":1}],"byNetworkCountry":[{"label":"US","count":2}],"byCode":[{"label":"ludc-2025","count":2}],"byMonth":[{"label":"2026-12","count":2}],"byRole":[],"byPurpose":[]}
received=[]
reset_calls=[]
reset_done=False
announcement={}
def mock(route):
    global reset_done,announcement
    req=route.request
    headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, POST, OPTIONS"}
    if req.method=="OPTIONS":
        return route.fulfill(status=204,headers=headers)
    if req.url.split("?")[0].endswith("/v1/admin/visitors"):
        if req.headers.get("authorization")!="Bearer qa-browser-only-key":
            return route.fulfill(status=401,headers=headers)
        today=req.url.endswith("period=today")
        report={"from":"2026-12-23" if today else "2026-12-17","to":"2026-12-23","total":1 if today else 3,"countries":1 if today else 2,"byCountry":[{"label":"LY","count":1}] if today else [{"label":"LY","count":2},{"label":"DE","count":1}]}
        return route.fulfill(status=200,headers=headers,json=report)
    if req.url.split("?")[0].endswith("/v1/admin/documents"):
        return route.fulfill(status=200,headers=headers,json={"documents":[{"id":"ludc-2025","title":"اللائحة الليبية","source":"https://tadamon.gov.ly/ludc2025/","status":"not_uploaded","size":0,"sha256":""}],"maxBytes":20971520})
    if req.url.endswith("/v1/admin/announcement"):
        if req.headers.get("authorization")!="Bearer qa-browser-only-key":return route.fulfill(status=401,headers=headers)
        if req.method=="POST":announcement=req.post_data_json.copy()
        return route.fulfill(status=200,headers=headers,json=announcement)
    if req.url.endswith("/v1/site/announcement"):
        return route.fulfill(status=200,headers=headers,json=announcement if announcement.get("enabled") else {"enabled":False})
    if req.url.endswith("/v1/admin/stats/reset"):
        assert req.headers.get("authorization")=="Bearer qa-browser-only-key"
        payload=req.post_data_json
        assert payload["confirm"]=="RESET_DOWNLOAD_STATISTICS"
        reset_calls.append(payload)
        reset_done=True
        return route.fulfill(status=200,headers=headers,json={"status":"reset","resetId":payload["resetId"],"archived":2,"total":0})
    if req.url.split("?")[0].endswith("/v1/stats"):
        if req.headers.get("authorization")!="Bearer qa-browser-only-key":
            return route.fulfill(status=401,headers=headers,json={"error":"unauthorized"})
        from urllib.parse import urlparse, parse_qs
        filters={k:v[0] for k,v in parse_qs(urlparse(req.url).query).items()}
        d={**data,"filters":filters,"catalog":{"countries":["LY","GB"],"codes":[{"id":"ludc-2025","title":"اللائحة الليبية"}],"roles":{},"purposes":{}}}
        if filters.get("country")=="LY":
            d.update(total=1,countries=1,byCountry=[{"label":"LY","count":1}],byNetworkCountry=[{"label":"US","count":1}],byCode=[{"label":"ludc-2025","count":1}],byMonth=[{"label":"2026-12","count":1}])
        if reset_done:d.update(total=0,countries=0,byCountry=[],byNetworkCountry=[],byCode=[],byMonth=[],byRole=[],byPurpose=[])
        return route.fulfill(status=200,headers=headers,json=d)
    if req.url.endswith("/v1/download"):
        received.append(req.post_data_json)
        return route.fulfill(status=200,headers=headers,content_type="application/pdf",body=b"%PDF-1.4\n% browser QA only\n")
    return route.fulfill(status=404,headers=headers)
try:
    time.sleep(1)
    with sync_playwright() as p:
        browser=p.chromium.launch()
        shortcut=browser.new_page()
        shortcut.route(api+"/admin/",lambda route:route.fulfill(status=200,content_type="text/html",body="<h1>Admin destination</h1>"))
        shortcut.goto(base+"admin/")
        shortcut.wait_for_url(api+"/admin/")
        assert shortcut.get_by_text("Admin destination").is_visible()
        shortcut.close()
        print("Short admin entry redirects to dedicated authenticated service: OK")
        for width in [390,1440]:
            reset_done=False
            announcement={"enabled":False,"kind":"update","text":"نسخة تجريبية","linkLabel":"أرسل ملاحظة","linkUrl":"/contact.html","imageUrl":"","imageAlt":""}
            reset_calls.clear()
            page=browser.new_page(viewport={"width":width,"height":900},accept_downloads=True)
            errors=[]
            page.on("pageerror",lambda err: errors.append(str(err)))
            page.route(api+"/**",mock)
            page.goto(base+"admin/dashboard.html",wait_until="domcontentloaded")
            assert not page.locator("#dashboard").is_visible()
            page.locator("#show-key").click()
            assert page.locator("#token").get_attribute("type")=="text"
            page.locator("#show-key").click()
            assert page.locator("#token").get_attribute("type")=="password"
            page.locator("#token").fill("wrong")
            page.locator("#login button[type=submit]").click()
            page.get_by_text("مفتاح الدخول غير صحيح.",exact=True).wait_for(timeout=15000)
            assert not errors, errors
            assert not page.locator("#dashboard").is_visible()
            page.locator("#token").fill("qa-browser-only-key")
            page.locator("#login button[type=submit]").click()
            page.locator("#dashboard").wait_for(state="visible")
            assert page.locator("#total").inner_text()=="2"
            page.wait_for_function("document.querySelector('#visit-total').textContent === '3'")
            assert page.locator("#visit-countries").inner_text()=="2"
            assert page.locator("#visit-table th[scope=row]").count()==2
            page.locator("#visit-period").select_option("today")
            page.wait_for_function("document.querySelector('#visit-total').textContent === '1'")
            assert page.locator("#visit-countries").inner_text()=="1"
            page.wait_for_function("!document.getElementById('announcement-save').disabled")
            page.locator("#announcement-text").fill("تحديث تجريبي للمنصة")
            page.locator("#announcement-kind").select_option("notice")
            page.locator("#announcement-enabled").select_option("on")
            assert page.locator("#announcement-preview-text").inner_text()=="تحديث تجريبي للمنصة"
            page.locator("#announcement-save").click()
            page.locator("#announcement-status").filter(has_text="تفعيل").wait_for()
            visitor=browser.new_page(viewport={"width":width,"height":900})
            visitor.route(api+"/**",mock)
            visitor.goto(base+"engineering-codes.html",wait_until="domcontentloaded")
            visitor.locator("#rights-announcement").wait_for()
            assert visitor.locator(".ra-text").inner_text()=="تحديث تجريبي للمنصة"
            assert visitor.locator(".ra-link").get_attribute("href").endswith("/contact.html")
            assert visitor.evaluate("document.documentElement.scrollWidth <= innerWidth+2")
            page.locator("#announcement-enabled").select_option("off")
            page.locator("#announcement-save").click()
            page.locator("#announcement-status").filter(has_text="إخفاؤه").wait_for()
            visitor.reload(wait_until="domcontentloaded")
            visitor.wait_for_timeout(400)
            assert visitor.locator("#rights-announcement").count()==0
            visitor.close()
            print("PASS announcement editor, visitor render, link and hiding",width,flush=True)
            assert page.locator("#countries").inner_text()=="2"
            assert page.locator("#map-svg path").count()>175
            page.locator("#map-country").select_option("LY")
            assert "1 طلب" in page.locator("#map-detail").inner_text()
            page.locator("#map-mode").select_option("byNetworkCountry")
            page.locator("#map-country").select_option("US")
            assert "2 طلب" in page.locator("#map-detail").inner_text()
            page.locator("#map-mode").select_option("byCountry")
            page.locator("#doc-code option").nth(1).wait_for(state="attached")
            assert page.locator("#doc-submit").is_enabled()
            assert page.get_by_text("حسب دولة اتصال الإنترنت (تقديرية)",exact=True).is_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2")
            page.locator("#country").select_option("LY")
            page.locator("#filters button[type=submit]").click()
            page.wait_for_function("document.querySelector('#total').textContent === '1'")
            assert page.locator("meter").count()>0
            page.locator("#reset-filters").click()
            page.wait_for_function("document.querySelector('#total').textContent === '2'")
            with page.expect_download() as exported:
                page.locator("#csv").click()
            csv=pathlib.Path(exported.value.path()).read_text(encoding="utf-8-sig")
            assert "byNetworkCountry" in csv and "LY" in csv
            page.once("dialog",lambda d:d.dismiss())
            page.locator("#reset-stats").click()
            assert not reset_calls
            page.once("dialog",lambda d:d.accept())
            page.locator("#reset-stats").click()
            page.wait_for_function("document.querySelector('#total').textContent === '0'")
            page.locator("#reset-status").filter(has_text="تم التصفير").wait_for()
            assert len(reset_calls)==1
            assert page.locator("#doc-code option").nth(1).count()==1
            page.locator("#logout").click()
            assert not page.locator("#dashboard").is_visible()
            assert not page.locator("#tables").inner_text().strip()
            assert page.evaluate("!localStorage.length && !sessionStorage.length")
            page.goto(base+"engineering-codes.html",wait_until="domcontentloaded")
            dismiss=page.locator("#pn-dismiss")
            if dismiss.is_visible(): dismiss.click()
            page.locator("#download-country option").nth(249).wait_for(state="attached")
            assert page.locator(".ec-card:visible").count()==10
            page.locator("#ec-country").select_option("US")
            assert page.locator(".ec-card:visible").count()==2
            page.locator("#ec-country").select_option("")
            page.locator("#ec-search").fill("سنغافورة")
            assert page.locator(".ec-card:visible").count()==1
            page.locator("#ec-search").fill("")
            page.locator("[data-download=ludc-2025]").focus()
            page.keyboard.press("Enter")
            assert page.locator("#download-country").evaluate("(e) => e === document.activeElement")
            page.keyboard.press("Escape")
            assert not page.locator("#download-dialog").is_visible()
            assert page.locator("[data-download=ludc-2025]").evaluate("(e) => e === document.activeElement")
            page.keyboard.press("Enter")
            page.locator("#download-country").select_option("LY")
            page.locator("#download-role").select_option("engineer")
            with page.expect_download() as result:
                page.locator("#download-submit").click()
            assert result.value.suggested_filename.endswith(".pdf")
            assert page.locator("#download-percent").inner_text()=="100%"
            assert page.locator("#download-meter").is_visible()
            assert received[-1]["country"]=="LY" and received[-1]["role"]=="engineer"
            print("PASS download form and admin mock integration",width,flush=True)
            assert not errors, errors
            page.close()
        browser.close()
finally:
    server.terminate()
