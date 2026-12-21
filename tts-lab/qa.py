import asyncio,json,base64
from pathlib import Path
from playwright.async_api import async_playwright
async def test():
    out=Path("qa-output");out.mkdir(exist_ok=True)
    async with async_playwright() as p:
        errors=[]
        for name in ("chromium","firefox"):
            browser=await getattr(p,name).launch()
            try:
                page=await browser.new_page()
                requests=[]
                page.on("request",lambda r:requests.append(r.url))
                page.on("console",lambda m:print("console",m.type,m.text[:300],flush=True) if m.type=="error" else None)
                await page.goto("http://127.0.0.1:8780/tts-lab/index.html")
                await page.wait_for_timeout(700)
                assert not any("jsdelivr" in u or "huggingface" in u or ".hf.co" in u or "/runtime/" in u for u in requests)
                print(name,"PASS no eager downloads",flush=True)
                for sample in ("plain","marked","numbers"):
                    await page.locator("#sample").select_option(sample)
                    await page.locator("#listen").click()
                    await page.wait_for_function("()=>!document.querySelector('#audio').hidden || document.querySelector('#status').textContent.startsWith('تعذر')",timeout=180000)
                    assert not await page.locator("#audio").is_hidden(),await page.locator("#status").inner_text()
                    metrics=await page.evaluate("""async()=>{const b=await(await fetch(document.querySelector('#audio').src)).arrayBuffer();const d=new DataView(b);let peak=0;for(let i=44;i+1<b.byteLength;i+=2)peak=Math.max(peak,Math.abs(d.getInt16(i,true)));return {bytes:b.byteLength,peak,magic:String.fromCharCode(...new Uint8Array(b).slice(0,4)),load:document.querySelector('#load-ms').textContent,generate:document.querySelector('#generate-ms').textContent,duration:document.querySelector('#duration').textContent}}""")
                    assert metrics["magic"]=="RIFF" and metrics["bytes"]>10000 and metrics["peak"]>50,metrics
                    print(name,sample,"PASS actual generated WAV",json.dumps(metrics),flush=True)
                    data=await page.evaluate("""async()=>{const b=new Uint8Array(await(await fetch(document.querySelector('#audio').src)).arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)}""")
                    (out/(name+"-"+sample+".wav")).write_bytes(base64.b64decode(data))
                    await page.wait_for_function("()=>!document.querySelector('#listen').disabled",timeout=15000)
                    await page.locator("#stop").click()
                    assert await page.locator("#audio").is_hidden()
                await page.screenshot(path=str(out/(name+".png")),full_page=True)
            except Exception as e:
                print(name,"FAIL",str(e),flush=True);errors.append(name)
                await page.screenshot(path=str(out/(name+"-error.png")),full_page=True)
            finally: await browser.close()
        assert not errors,errors
asyncio.run(test())
