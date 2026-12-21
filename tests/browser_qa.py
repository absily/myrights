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
                check(f"{viewport['width']} {f.name} footer 4 groups / 21 links",footer.locator(".rf-group").count()==4 and footer.locator(".rf-group a").count()==21)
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
            # Validate every local footer link against the rendered destination, including fragments.
            # Cache destination metadata per viewport to avoid hundreds of duplicate HTTP requests.
            from urllib.parse import urlsplit, urlunsplit, unquote
            footer_targets = {}
            for f in sorted(root.glob("*.html")):
                page.goto(base+f.name,wait_until="domcontentloaded")
                hrefs=page.locator(".rights-footer.rf-v2 a").evaluate_all("(links) => links.map(a => a.href)")
                failures=[]
                for href in hrefs:
                    u=urlsplit(href)
                    if (u.scheme,u.netloc)!=(urlsplit(base).scheme,urlsplit(base).netloc):
                        continue
                    target=urlunsplit((u.scheme,u.netloc,u.path,u.query,""))
                    if target not in footer_targets:
                        destination=browser.new_page(viewport=viewport)
                        response=destination.goto(target,wait_until="domcontentloaded")
                        ids=destination.locator("[id]").evaluate_all("(nodes) => nodes.map(n => n.id)")
                        footer_targets[target]=(bool(response and response.ok),set(ids))
                        destination.close()
                    ok,ids=footer_targets[target]
                    if not ok or (u.fragment and unquote(u.fragment) not in ids):
                        failures.append(href)
                check(f"{viewport['width']} {f.name} footer local links and fragments {failures}",bool(hrefs) and not failures)
            page.goto(base+"index.html",wait_until="domcontentloaded")
            page.wait_for_function("document.querySelector('#load-status').textContent.startsWith('50 مادة')")
            dismiss=page.locator("#pn-dismiss")
            if dismiss.is_visible():dismiss.click()
            check("legal landing 50 articles in 3 collapsed groups",page.locator("#grid .legal-group").count()==3 and page.locator("#grid .legal-group[open]").count()==0 and page.locator("#grid .legal-row").count()==50)
            check("25 preamble clauses collapsed",page.locator("#preamble-body .pre-clause").count()==25 and not page.locator("#preamble-disclosure").evaluate("(e)=>e.open"))
            check("18 protocol articles collapsed",page.locator("#protocol-body details").count()==18 and not page.locator("#protocol-disclosure").evaluate("(e)=>e.open"))
            page.locator("#grid .legal-group summary").first.click()
            check("article list disclosure",page.locator("#article-9").is_visible())
            page.locator("#article-9").click()
            page.locator("#reader").wait_for(state="visible")
            check("article 9 reader opens with text",page.locator("#reader-title").inner_text().startswith("المادة 9") and len(page.locator("#reader-body").inner_text())>100)
            page.locator("#back").click()
            check("reader closes to group",page.locator("#article-9").is_visible())
            page.locator("#search").fill("التعليم")
            check("full text search expands results",page.locator("#grid .legal-group[open]").count()>0 and page.locator("#article-24").is_visible())
            page.locator("#search").fill("")
            page.locator("#collapse-index").click()
            check("collapse all article groups",page.locator("#grid .legal-group[open]").count()==0)
            page.goto(base+"index.html#preamble",wait_until="domcontentloaded")
            page.locator("#preamble-body .pre-clause summary").first.click()
            check("preamble deep link and first clause",page.locator("#preamble-disclosure").evaluate("(e)=>e.open") and page.locator("#preamble-clause-1 p").is_visible())
            page.locator("#expand-preamble").click()
            check("full preamble view",page.locator("#preamble-body .pre-clause[open]").count()==25)
            page.locator("#collapse-preamble").click()
            check("preamble collapse",page.locator("#preamble-body .pre-clause[open]").count()==0)
            page.goto(base+"index.html#protocol",wait_until="domcontentloaded")
            page.locator("#protocol-body details summary").first.click()
            check("protocol deep link and first article",page.locator("#protocol-disclosure").evaluate("(e)=>e.open") and page.locator("#protocol-body details[open]").count()==1)
            page.locator("#expand-protocol").click()
            check("full protocol view",page.locator("#protocol-body details[open]").count()==18)
            page.locator("#collapse-protocol").click()
            check("protocol collapse",page.locator("#protocol-body details[open]").count()==0)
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
            page.goto(base+"assistant.html",wait_until="domcontentloaded")
            page.locator("#submit").wait_for(state="visible")
            page.wait_for_function("!document.getElementById('submit').disabled")
            def ask_haqqi(q,expected):
                page.locator("#q").fill(q)
                page.locator("#submit").click()
                page.wait_for_function("(expected) => document.querySelector('#chat-log .haqqi-message.bot:last-child')?.textContent.includes(expected)",arg=expected,timeout=15000)
                return page.locator("#chat-log .haqqi-message.bot").last
            cases=[
                ("اللائحة الليبية للتصميم الشامل","ludc-2025"),
                ("كود الكويت للتصميم العام","kuwait-2018-en"),
                ("كود الرياض","riyadh-ar"),
                ("معايير هندسية ADA","ada-2010"),
                ("كود دبي للتصميم الشامل","dubai-ud"),
                ("كودة البناء في الأردن","jordan-2018"),
                ("Approved Document M إنجلترا","england-m"),
                ("دليل فني أيرلندا","ireland-m-2022"),
                ("كود سنغافورة","singapore-2025"),
                ("معيار PROWAG","prowag-2023"),
            ]
            catalog=json.loads((root/"engineering-codes.json").read_text())
            index=json.loads((root/"knowledge-index.json").read_text())
            check("HAQQI engineering catalogue synchronized",len(catalog["codes"])==10 and {c["id"] for c in catalog["codes"]}=={r["id"] for r in index["records"] if r["page"]=="engineering-codes.html"})
            for q,ref in cases:
                doc=next(c for c in catalog["codes"] if c["id"]==ref)
                bot=ask_haqqi(q,doc["title"])
                check("HAQQI engineering reference "+ref,bot.locator('a[href="./engineering-codes.html#'+ref+'"]').count()==1 and bot.locator('a[href="'+doc["source"]+'"]').count()>=1)
            bot=ask_haqqi("ما المصدر",catalog["codes"][-1]["title"])
            check("HAQQI engineering follow-up",bot.locator('a[href="./engineering-codes.html#prowag-2023"]').count()==1)
            page.locator("#q").fill("أريد المادة 24")
            page.locator("#submit").click()
            page.locator("#evidence h3").filter(has_text="المادة 24").first.wait_for(timeout=15000)
            check("HAQQI article 24",page.locator("#evidence").inner_text().find("المادة 24")>=0)
            bot=ask_haqqi("ما حالة الطقس","خارج نطاق")
            check("HAQQI out-of-scope guard","خارج نطاق" in bot.inner_text())
            page.locator("#clear").click()
            check("HAQQI reset",page.locator("#chat-log .haqqi-message.user").count()==0)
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
        # Browser speech adapter test: no real audio or cloud voice calls.
        page=browser.new_page(viewport={"width":390,"height":844})
        page.add_init_script("""(() => {
          const fake={calls:[],getVoices:()=>[{name:'Arabic test',lang:'ar-LY',localService:true}],addEventListener:()=>{},cancel:()=>{},resume:()=>{},speak(u){this.calls.push(u.text);if(u.onstart)u.onstart()}};
          Object.defineProperty(window,'speechSynthesis',{value:fake,configurable:true});
          window.SpeechSynthesisUtterance=function(text){this.text=text};
        })();""")
        for name in ["index.html","engineering-codes.html","about.html"]:
            page.goto(base+name,wait_until="domcontentloaded")
            dismiss=page.locator("#pn-dismiss")
            if dismiss.is_visible():dismiss.click()
            page.locator("#rights-listen").click()
            page.locator("#rl-voice").select_option("0")
            page.locator("#rl-page").click()
            check("read aloud visible page "+name,page.evaluate("speechSynthesis.calls.length>0"))
            page.locator("#rl-pause").click()
            check("read aloud pause "+name,"متابعة" in page.locator("#rl-pause").inner_text())
            page.locator("#rl-pause").click()
            page.locator("#rl-stop").click()
            check("read aloud stop "+name,page.locator("#rl-stop").is_disabled())
            if name=="index.html":
                page.evaluate("""() => {
                    const p=document.querySelector('main');
                    const d=document.createElement('details');
                    d.innerHTML='<summary>عنوان اختبار القراءة</summary><p>نص مخفي للاختبار</p>';
                    p.append(d);
                    const n=document.createElement('p');n.id='qa-read-selection';n.textContent='نص محدد للاختبار';p.prepend(n);
                    const r=document.createRange();r.selectNodeContents(n);getSelection().removeAllRanges();getSelection().addRange(r);
                    document.dispatchEvent(new Event('selectionchange'));
                }""")
                page.locator("#rl-selection").click()
                check("read aloud selected text only",page.evaluate("speechSynthesis.calls.at(-1)==='نص محدد للاختبار'"))
                page.locator("#rl-stop").click()
            play=page.locator("main .rl-section-play").first
            check("contextual speech controls "+name,play.is_visible())
            play.click()
            check("section speech starts "+name,"إيقاف مؤقت" in play.inner_text())
            play.click()
            check("section speech pauses "+name,"متابعة" in play.inner_text())
            play.locator("..").get_by_role("button",name="إيقاف",exact=True).click()
            play.locator("..").locator("summary").click()
            check("section transcript "+name,len(play.locator("..").locator(".rl-transcript-text").inner_text())>20)
            page.locator("#rl-close").click()
            check("read aloud panel close "+name,not page.locator("#rights-listen-panel").is_visible())
        page.close()
        # Regression: portrait plus Arabic biography plus Latin signature at intermediate widths and enlarged text.
        # A controlled portrait response ensures the portrait occupies real layout space even if its remote host is unavailable.
        for width,scale in [(320,1),(390,1),(480,1),(540,1),(620,1),(760,1),(900,1),(1440,1),(320,2),(390,2),(480,2),(620,2),(900,2),(1440,2)]:
            page=browser.new_page(viewport={"width":width,"height":900})
            page.on("pageerror",lambda err: errors.append(str(err)))
            page.route("https://www.absi.ly/assets/uploads/**",lambda route: route.fulfill(status=200,content_type="image/svg+xml",body='<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72"><rect width="72" height="72" fill="#8096aa"/></svg>'))
            page.goto(base+"index.html",wait_until="domcontentloaded")
            dismiss=page.locator("#pn-dismiss")
            if dismiss.is_visible(): dismiss.click()
            if scale==2:
                page.evaluate("document.documentElement.style.fontSize=(parseFloat(getComputedStyle(document.documentElement).fontSize)*2)+'px'")
            footer=page.locator(".rights-footer.rf-v2")
            footer.scroll_into_view_if_needed()
            page.locator(".rf-editor-profile img").wait_for(state="visible")
            page.wait_for_timeout(100)
            result=footer.evaluate("""e=>{
                const p=e.querySelector('.rf-editor-profile'), i=e.querySelector('.rf-founder-info'), s=e.querySelector('.rf-founder-signature'), h=i.querySelector('h3');
                const ir=i.getBoundingClientRect(), pr=p.getBoundingClientRect(), sr=s.getBoundingClientRect(), hr=h.getBoundingClientRect();
                const t=h.firstChild, words=t.textContent.matchAll(/\\S+/g);
                const intact=[...words].every(w=>{const r=document.createRange();r.setStart(t,w.index);r.setEnd(t,w.index+w[0].length);return r.getClientRects().length===1});
                return {below:sr.top>=pr.bottom-1,width:ir.width>=Math.min(pr.width*0.65,180),intact,overflow:e.scrollWidth<=e.clientWidth+2,headingOverflow:h.scrollWidth<=h.clientWidth+2}
            }""")
            check(f"footer reflow {width}px {scale*100}% signature below and biography readable",result["below"] and result["width"] and result["intact"] and result["overflow"] and result["headingOverflow"])
            if (width,scale) in [(480,1),(620,1),(390,2),(1440,1)]:
                footer.screenshot(path=str(shots/f"footer-reflow-{width}-{scale*100}.png"),timeout=15000,style=".rights-header{visibility:hidden!important} #haqqi-launch,#back-to-top{visibility:hidden!important}")
            page.close()
        browser.close()
    check("no JS page errors",not errors)
    print(json.dumps({"checks":checks,"js_errors":errors},ensure_ascii=False),flush=True)
    if not all(v for _,v in checks):sys.exit(1)
finally:
    server.terminate()
