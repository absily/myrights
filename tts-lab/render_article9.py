"""Render the fixed text of Article 9 through the verified browser engine."""
import base64
import io
import json
from pathlib import Path
import re
import subprocess
import wave

from playwright.sync_api import sync_playwright

source = json.loads(Path("convention.json").read_text())
text = source["articles"]["9"]
text = re.sub(r"(?m)^1 - ", "الفقرة الأولى. ", text)
text = re.sub(r"(?m)^2 - ", "الفقرة الثانية. ", text)
letters = dict(zip("أبجدهوزح", ["ألف", "باء", "جيم", "دال", "هاء", "واو", "زاي", "حاء"]))
text = re.sub(r"(?m)^\(([أبجدهوزح])\) ", lambda m: letters[m[1]] + ". ", text)
text = "المادة التاسعة. " + source["titles"]["9"] + ". " + text.replace("السواء.وهذه", "السواء. وهذه").replace("قراءهتا", "قراءتها")
sentences = re.split(r"(?<=[.؛:،])\s+", " ".join(text.split()))
chunks = []
for sentence in sentences:
    words = sentence.split()
    while words:
        part = []
        while words and (not part or len(" ".join([*part, words[0]])) <= 150):
            part.append(words.pop(0))
        segment = " ".join(part)
        if chunks and len(chunks[-1]) + len(segment) + 1 <= 150:
            chunks[-1] += " " + segment
        else:
            chunks.append(segment)
assert " ".join(chunks) == " ".join(text.split())

output = Path("qa-output")
output.mkdir(exist_ok=True)
with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    page = browser.new_page()
    page.goto("http://127.0.0.1:8780/tts-lab/index.html")
    output_wav = output / "article-9-render.wav"
    with wave.open(str(output_wav), "wb") as wav:
        wav.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        for i, part in enumerate(chunks):
            encoded = page.evaluate("""async text => {
                const {generateWav} = await import('/tts-lab/site-engine.mjs');
                const blob = await generateWav(text, 0.96, new AbortController().signal);
                const data = new Uint8Array(await blob.arrayBuffer());
                let b = "";
                for (let i = 0; i < data.length; i += 8192) {
                    b += String.fromCharCode(...data.subarray(i, i + 8192));
                }
                return btoa(b);
            }""", part)
            with wave.open(io.BytesIO(base64.b64decode(encoded))) as clip:
                assert (clip.getnchannels(), clip.getsampwidth(), clip.getframerate()) == (1, 2, 24000)
                frames = clip.readframes(clip.getnframes())
                assert len(frames) > 5000 and any(frames)
                wav.writeframes(frames)
                wav.writeframes(b"\x00" * 6000)
            print(f"Rendered Article 9 part {i + 1}/{len(chunks)}", flush=True)
    browser.close()
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(output_wav), "-codec:a", "libmp3lame",
                "-ar", "24000", "-ac", "1", "-b:a", "32k", str(output / "article-9-ar.mp3")], check=True)
output_wav.unlink()
