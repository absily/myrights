"""Verify speech without an installed Arabic system voice."""
from pathlib import Path
import re

from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:8780/"
ROOT = Path(__file__).resolve().parents[1]


def open_page(page, path):
    response = page.goto(BASE + path, wait_until="domcontentloaded")
    # A fragment-only navigation has no HTTP response and preserves JS state.
    if response is None:
        response = page.reload(wait_until="domcontentloaded")
    assert response and response.ok, path
    dismiss = page.locator("#pn-dismiss")
    if dismiss.is_visible():
        dismiss.click()


def wait_wav(page):
    outcome = page.wait_for_function("""() => {
      const status = document.querySelector('#rl-status').textContent;
      if (status.startsWith('تعذر')) return {error: status};
      const wav = window.lastSpeechWav;
      return wav && wav.bytes > 10000 && wav.peak > 60 && wav;
    }""", timeout=45000).json_value()
    assert not outcome.get("error"), outcome


with sync_playwright() as playwright:
    for kind, width in (("chromium", 1440), ("firefox", 390)):
        browser = getattr(playwright, kind).launch()
        page = browser.new_page(viewport={"width": width, "height": 900})
        page.route(re.compile(r"^https?://"),
                   lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())
        requests, errors = [], []
        page.on("request", lambda request: requests.append(request.url))
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda msg: print(msg.text, flush=True)
                if msg.text.startswith("Nabra playback failed") else None)
        page.add_init_script("""
          if (window.speechSynthesis) window.speechSynthesis.getVoices = () => [];
          window.lastSpeechWav = null;
          const create = URL.createObjectURL;
          URL.createObjectURL = function(data) {
            if (data instanceof Blob && data.type === "audio/wav") {
              data.arrayBuffer().then(buffer => {
                const wav = new DataView(buffer); let peak = 0;
                for (let i = 44; i + 1 < buffer.byteLength; i += 2) {
                  peak = Math.max(peak, Math.abs(wav.getInt16(i, true)));
                }
                window.lastSpeechWav = {bytes: buffer.byteLength, peak};
              });
            }
            return create.call(URL, data);
          };
        """)
        try:
            checked = []
            for path in sorted(ROOT.glob("*.html")):
                if path.name == "404.html":
                    continue
                open_page(page, path.name)
                trigger = page.locator("#rights-listen")
                if not trigger.count():
                    continue
                expect(trigger).to_be_visible()
                trigger.press("Enter")
                expect(page.locator("#rl-voice")).to_have_value("nabra")
                expect(page.locator("#rl-page")).to_be_enabled()
                expect(page.locator("#rl-selection")).to_be_enabled()
                expect(page.locator("#rl-close")).to_be_focused()
                checked.append(path.name)
            assert len(checked) >= 20, checked
            assert not any("/audio/nabra-" in url for url in requests)
            print(kind, "PASS", len(checked), "pages and no eager voice downloads", flush=True)

            open_page(page, "index.html#article-9")
            page.locator("#read-aloud").press("Enter")
            page.wait_for_function("document.querySelector('#article-9-audio').currentTime > .2")
            page.locator("#stop-audio").press("Enter")
            expect(page.locator("#article-9-audio")).to_be_hidden()
            assert not any("/nabra-v1/" in url for url in requests)

            for number in (1, 10, 50):
                open_page(page, f"index.html#article-{number}")
                expect(page.locator("#reader-title")).to_contain_text(f"المادة {number}")
                expect(page.locator("#reader-body")).not_to_be_empty()
                page.locator("#read-aloud").press("Enter")
                wait_wav(page)
                expect(page.locator("#reader-note")).to_contain_text("جارٍ الاستماع")
                page.locator("#stop-audio").press("Enter")
                expect(page.locator("#reader-note")).to_contain_text("تم إيقاف القراءة")
            print(kind, "PASS prerecorded Article 9 and live synthesis for Articles 1, 10, and 50", flush=True)

            open_page(page, "engineering-codes.html")
            page.locator("#rights-listen").press("Enter")
            page.locator("#rl-page").press("Enter")
            wait_wav(page)
            expect(page.locator("#rl-status")).to_contain_text("جارٍ الاستماع")
            page.locator("#rl-pause").press("Enter")
            expect(page.locator("#rl-status")).to_contain_text("متوقفة مؤقتًا")
            page.locator("#rl-pause").press("Enter")
            expect(page.locator("#rl-status")).to_contain_text("جارٍ الاستماع")
            page.locator("#rl-stop").press("Enter")
            expect(page.locator("#rl-stop")).to_be_disabled()
            page.locator("#rl-close").press("Enter")

            open_page(page, "knowledge-library.html")
            page.locator("main .rl-section-play:visible").first.press("Enter")
            wait_wav(page)
            expect(page.locator("main .rl-section-status:visible").first).to_contain_text("جارٍ الاستماع")

            open_page(page, "about.html")
            page.locator("main h1").first.evaluate("""heading => {
              const range = document.createRange();
              range.selectNodeContents(heading);
              const selection = window.getSelection();
              selection.removeAllRanges(); selection.addRange(range);
              document.dispatchEvent(new Event("selectionchange"));
            }""")
            page.locator("#rights-listen").press("Enter")
            page.locator("#rl-selection").press("Enter")
            wait_wav(page)
            expect(page.locator("#rl-status")).to_have_text("انتهت القراءة.", timeout=20000)
            assert not errors, errors
            print(kind, "PASS actual synthesis, pause/resume, stop, section and selected text", flush=True)
        finally:
            browser.close()
