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
    print("AUDIT",name,width,"violations",[(v["id"],len(v["nodes"])) for v in result["violations"]],"manual",len(result["manual"]),flush=True)
try:
    time.sleep(1)
    with sync_playwright() as p:
        browser=p.chromium.launch()
        for width in [320,1440]:
            page=browser.new_page(viewport={"width":width,"height":900})
            page.set_default_timeout(15000)
            for f in sorted(root.glob("*.html")):
                page.goto(base+f.name,wait_until="domcontentloaded")
                page.wait_for_timeout(150)
                dismiss=page.locator("#pn-dismiss")
                if dismiss.is_visible():dismiss.click()
                audit(page,f.name,width)
            page.goto(base+"admin/",wait_until="domcontentloaded")
            audit(page,"admin/login",width)
            page.close()
        browser.close()
    (out/"wcag-automated.json").write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding="utf-8")
    print("SUMMARY screens",len(records),"screens_with_violations",sum(bool(r["violations"]) for r in records),"rule_instances",sum(len(r["violations"]) for r in records),"flagged_nodes",sum(len(v["nodes"]) for r in records for v in r["violations"]),flush=True)
finally:
    server.terminate()
