"""Exercise the site reader with real Nabra playback on an isolated checkout."""
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:8780/"
QUERY = "?audio-engine=nabra"
ROOT = Path(__file__).resolve().parents[1]
SYNTHESIS = """() => window.nabraWavs.some(wav => wav.bytes > 10000 && wav.peak > 50)"""


def navigate(page, path):
    response = page.goto(BASE + path, wait_until="domcontentloaded")
    assert response and response.ok, path
    dismiss = page.locator("#pn-dismiss")
    if dismiss.is_visible():
        dismiss.click()


def run(browser, viewport):
    page = browser.new_page(viewport=viewport)
    # Keep production services, downloads, and tracking out of the experiment.
    def isolate(route):
        host = urlsplit(route.request.url).hostname or ""
        if host in {"127.0.0.1", "huggingface.co"} or host.endswith(".hf.co"):
            route.continue_()
        else:
            route.abort()

    # Firefox can route local blob: audio through Playwright. Only filter HTTP(S)
    # traffic so the WAV synthesized by the page reaches the browser decoder.
    page.route(re.compile(r"^https?://"), isolate)
    page.add_init_script("""
        window.nabraWavs = [];
        const create = URL.createObjectURL;
        URL.createObjectURL = function(blob) {
          if (blob instanceof Blob && blob.type === "audio/wav") {
            blob.arrayBuffer().then(buffer => {
              const data = new DataView(buffer);
              let peak = 0;
              for (let i = 44; i + 1 < buffer.byteLength; i += 2) {
                peak = Math.max(peak, Math.abs(data.getInt16(i, true)));
              }
              window.nabraWavs.push({bytes: buffer.byteLength, peak, seconds: (buffer.byteLength - 44) / 48000});
            });
          }
          return create.call(URL, blob);
        };
    """)
    requests = []
    errors = []
    page.on("request", lambda req: requests.append(req.url))
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: print(msg.text, flush=True)
            if msg.text.startswith("Nabra ") else None)
    page.on("requestfailed", lambda req: print("Model request failed:", req.failure, flush=True)
            if "huggingface.co" in req.url or ".hf.co/" in req.url else None)
    checked = []
    for path in sorted(ROOT.glob("*.html")):
        if path.name == "404.html":
            continue
        navigate(page, path.name + QUERY)
        reader = page.locator("#rights-listen")
        if not reader.count():
            # Root-level redirects and landing shells without the shared reader.
            assert not page.locator(".rh-tools").count() or not page.locator("main").count(), path.name
            continue
        expect(reader).to_be_visible()
        reader.click()
        expect(page.locator("#rl-voice")).to_contain_text("Nabra")
        expect(page.locator("#rl-close")).to_be_focused()
        expect(page.locator("#rl-page")).to_be_enabled()
        page.locator("#rl-close").click()
        expect(reader).to_be_focused()
        checked.append(path.name)

    assert len(checked) >= 20, checked
    assert not any("/runtime/" in url or "huggingface.co" in url or ".hf.co/" in url
                   for url in requests), requests
    print(f"PASS {browser.browser_type.name} {viewport['width']}px: {len(checked)} pages, "
          f"reader and keyboard focus, no model download before reading: {', '.join(checked)}", flush=True)

    navigate(page, "index.html" + QUERY + "#article-9")
    expect(page.locator("#reader-title")).to_contain_text("المادة 9", timeout=15000)
    page.locator("#rights-listen").click()
    page.locator("#rl-page").click()
    page.wait_for_function(SYNTHESIS, timeout=120000)
    expect(page.locator("#rl-status")).to_contain_text("جارٍ الاستماع", timeout=15000)
    print(f"{browser.browser_type.name} article audio: "
          f"{page.evaluate('nabraWavs')} / {page.locator('#rl-status').inner_text()}", flush=True)
    # Keyboard activation keeps the test independent of the mobile scroll position.
    page.locator("#rl-pause").press("Enter", timeout=5000)
    expect(page.locator("#rl-status")).to_contain_text("متوقفة مؤقتًا", timeout=5000)
    page.locator("#rl-pause").press("Enter")
    expect(page.locator("#rl-status")).to_contain_text("جارٍ الاستماع", timeout=20000)
    page.locator("#rl-stop").press("Enter")
    expect(page.locator("#rl-status")).to_contain_text("تم إيقاف القراءة")
    expect(page.locator("#rl-stop")).to_be_disabled()

    page.locator("#rl-close").click()
    page.locator("#reader-title").evaluate("""el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const selected = window.getSelection();
        selected.removeAllRanges();
        selected.addRange(range);
        document.dispatchEvent(new Event("selectionchange"));
    }""")
    page.locator("#rights-listen").click()
    before = page.evaluate("nabraWavs.length")
    page.locator("#rl-selection").click()
    page.wait_for_function("before => nabraWavs.length > before", arg=before, timeout=30000)
    expect(page.locator("#rl-status")).to_have_text("انتهت القراءة.", timeout=30000)
    print(f"PASS {browser.browser_type.name}: article 9, actual audio, pause, resume, stop and selection", flush=True)

    for file in ("engineering-codes.html", "knowledge-library.html", "assistant.html", "about.html"):
        navigate(page, file + QUERY)
        button = page.locator("main .rl-section-play:visible").first
        transcript = button.locator("..").locator(".rl-transcript")
        transcript.locator("summary").click()
        expect(transcript.locator("p")).to_have_text(re.compile(r"\S.{12,}"))
        button.click()
        page.wait_for_function(SYNTHESIS, timeout=120000)
        expect(button).to_have_attribute("aria-pressed", "true")
        button.locator("..").get_by_role("button", name="إيقاف", exact=True).press("Enter")
        expect(button).to_have_attribute("aria-pressed", "false")
        print(f"PASS {browser.browser_type.name}: actual section audio and stop on {file}", flush=True)

    navigate(page, "index.html")
    page.locator("#rights-listen").click()
    expect(page.locator("#rl-voice")).not_to_contain_text("Nabra")
    assert not errors, errors
    page.close()


with sync_playwright() as playwright:
    for kind, viewport in (("chromium", {"width": 1440, "height": 900}),
                           ("firefox", {"width": 390, "height": 844})):
        browser = getattr(playwright, kind).launch()
        try:
            run(browser, viewport)
        except Exception:
            for page in browser.contexts[0].pages:
                print(f"{kind} at {page.url}: "
                      f"{page.locator('#rl-status').all_text_contents()}", flush=True)
            raise
        finally:
            browser.close()
