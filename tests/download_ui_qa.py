import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
server=subprocess.Popen([sys.executable,"-m","http.server","8766","--bind","127.0.0.1"],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
base="http://127.0.0.1:8766/"
api="https://myrights-downloads.3bdusalam.workers.dev"
data={"total":2,"countries":2,"byCountry":[{"label":"LY","count":1},{"label":"GB","count":1}],"byNetworkCountry":[{"label":"US","count":2}],"byCode":[{"label":"ludc-2025","count":2}],"byMonth":[{"label":"2026-12","count":2}],"byRole":[],"byPurpose":[]}
received=[]
def mock(route):
    req=route.request
    headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, POST, OPTIONS"}
    if req.method=="OPTIONS":
        return route.fulfill(status=204,headers=headers)
    if req.url.endswith("/v1/stats"):
        if req.headers.get("authorization")!="Bearer qa-browser-only-key":
            return route.fulfill(status=401,headers=headers,json={"error":"unauthorized"})
        return route.fulfill(status=200,headers=headers,json=data)
    if req.url.endswith("/v1/download"):
        received.append(req.post_data_json)
        return route.fulfill(status=200,headers=headers,content_type="application/pdf",body=b"%PDF-1.4\n% browser QA only\n")
    return route.fulfill(status=404,headers=headers)
try:
    time.sleep(1)
    with sync_playwright() as p:
        browser=p.chromium.launch()
        for width in [390,1440]:
            page=browser.new_page(viewport={"width":width,"height":900},accept_downloads=True)
            page.route(api+"/**",mock)
            page.goto(base+"admin/",wait_until="domcontentloaded")
            assert not page.locator("#dashboard").is_visible()
            page.locator("#token").fill("wrong")
            page.locator("#login button").click()
            page.get_by_text("مفتاح الدخول غير صحيح.",exact=True).wait_for()
            page.locator("#token").fill("qa-browser-only-key")
            page.locator("#login button").click()
            page.locator("#dashboard").wait_for(state="visible")
            assert page.locator("#total").inner_text()=="2"
            assert page.locator("#countries").inner_text()=="2"
            assert page.get_by_text("حسب دولة اتصال الإنترنت (تقديرية)",exact=True).is_visible()
            with page.expect_download() as exported:
                page.locator("#csv").click()
            csv=pathlib.Path(exported.value.path()).read_text(encoding="utf-8-sig")
            assert "byNetworkCountry" in csv and "LY" in csv
            page.locator("#logout").click()
            assert not page.locator("#dashboard").is_visible()
            assert not page.locator("#tables").inner_text().strip()
            assert page.evaluate("!localStorage.length && !sessionStorage.length")
            page.goto(base+"engineering-codes.html",wait_until="domcontentloaded")
            dismiss=page.locator("#pn-dismiss")
            if dismiss.is_visible(): dismiss.click()
            page.locator("#download-country option").nth(249).wait_for(state="attached")
            page.locator("[data-download=ludc-2025]").click()
            page.locator("#download-country").select_option("LY")
            page.locator("#download-role").select_option("engineer")
            with page.expect_download() as result:
                page.locator("#download-submit").click()
            assert result.value.suggested_filename.endswith(".pdf")
            assert received[-1]["country"]=="LY" and received[-1]["role"]=="engineer"
            print("PASS download form and admin mock integration",width,flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
