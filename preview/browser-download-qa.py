import os
from playwright.sync_api import sync_playwright
from pathlib import Path
host="https://myrights-review.3bdusalam.workers.dev"
with sync_playwright() as p:
    browser=p.chromium.launch()
    context=browser.new_context(http_credentials={"username":"absi","password":os.environ["MYRIGHTS_ADMIN_TOKEN"],"origin":host},accept_downloads=True)
    # Only the protected review origin is needed for this test. Do not send credentials to external hosts.
    context.route("**/*",lambda r:r.continue_() if r.request.url.startswith(host+"/") else r.abort())
    page=context.new_page()
    response=page.goto(host+"/engineering-codes.html",wait_until="domcontentloaded")
    assert response.status==200
    page.locator("#download-country option").nth(249).wait_for(state="attached")
    dismiss=page.locator("#pn-dismiss")
    if dismiss.is_visible():dismiss.click()
    page.locator("[data-download=ludc-2025]").click()
    page.locator("#download-country").select_option("LY")
    page.locator("#download-role").select_option("engineer")
    page.locator("#download-purpose").select_option("design")
    page.evaluate("""() => {window.progressSeen=[]; new MutationObserver(()=>{const b=document.getElementById("download-progress");if(b.hasAttribute("value"))window.progressSeen.push(b.value)}).observe(document.getElementById("download-progress"),{attributes:true,attributeFilter:["value"]})}""")
    with page.expect_download(timeout=120000) as result:
        page.locator("#download-submit").click()
    download=result.value
    assert download.failure() is None
    path=Path(download.path())
    with path.open("rb") as f:assert f.read(5)==b"%PDF-"
    assert path.stat().st_size>12 and download.suggested_filename.lower().endswith(".pdf")
    assert page.locator("#download-percent").inner_text()=="100%"
    assert page.locator("#download-meter").is_visible()
    assert page.locator("#download-progress").evaluate("(e) => e.value")==100
    assert any(0<=v<100 for v in page.evaluate("window.progressSeen"))
    print("Real Chromium PDF download with actual progress 100%: OK; bytes:",path.stat().st_size)
    context.close()
    browser.close()
