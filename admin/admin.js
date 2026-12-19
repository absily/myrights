(()=>{
"use strict";
const $=id=>document.getElementById(id),api="https://myrights-downloads.3bdusalam.workers.dev";
let key="",report=null,generation=0,controller=null;
const names=new Intl.DisplayNames(["ar"],{type:"region"}),fmt=new Intl.NumberFormat("en-US");
const groups=[["byMonth","الطلبات حسب الشهر"],["byCountry","حسب دولة الإقامة المختارة"],["byNetworkCountry","حسب دولة اتصال الإنترنت (تقديرية)"],["byCode","حسب الوثيقة"],["byRole","حسب الصفة"],["byPurpose","حسب الغرض"]];
function label(k,v,d){if(!v)return "غير محدد";if(k==="byCountry"||k==="byNetworkCountry"){try{return names.of(v)}catch{return v}}if(k==="byCode")return d.catalog?.codes?.find(x=>x.id===v)?.title||v;if(k==="byRole")return d.catalog?.roles?.[v]||v;if(k==="byPurpose")return d.catalog?.purposes?.[v]||v;return v}
function el(tag,txt,cls){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n}
function options(id,items){const s=$(id),old=s.value;while(s.options.length>1)s.remove(1);for(const [v,t] of items){const o=el("option",t);o.value=v;s.append(o)}if([...s.options].some(o=>o.value===old))s.value=old}
function render(d){report=d;const c=d.catalog;if(c){options("country",c.countries.map(v=>[v,label("byCountry",v,d)]).sort((a,b)=>a[1].localeCompare(b[1],"ar")));options("code",c.codes.map(x=>[x.id,x.title]))}
$("total").textContent=fmt.format(d.total);$("countries").textContent=fmt.format(d.countries);$("network-countries").textContent=fmt.format(d.networkCountries??(d.byNetworkCountry||[]).filter(x=>x.label).length);$("documents").textContent=fmt.format(d.documents??(d.byCode||[]).length);
$("empty").hidden=d.total!==0;$("tables").replaceChildren();
for(const [k,title] of groups){const rows=d[k]||[],panel=el("article",undefined,"panel report");panel.append(el("h2",title));
if(!rows.length){panel.append(el("p","لا توجد بيانات مسجلة.","muted"));$("tables").append(panel);continue}
const wrap=el("div",undefined,"table-wrap"),table=el("table");table.setAttribute("aria-label",title);
const head=table.createTHead().insertRow();for(const t of ["الفئة","الطلبات","النسبة"]){const h=el("th",t);h.scope="col";head.append(h)}
const body=table.createTBody();for(const x of rows){const tr=body.insertRow(),h=el("th",label(k,x.label,d));h.scope="row";tr.append(h);tr.insertCell().textContent=fmt.format(x.count);const cell=tr.insertCell(),meter=el("meter");const pct=d.total?100*x.count/d.total:0;meter.max=100;meter.value=pct;meter.setAttribute("aria-label",label(k,x.label,d)+": "+pct.toFixed(1)+"%");cell.append(meter,el("span",pct.toFixed(1)+"%","percentage"))}
wrap.append(table);panel.append(wrap);$("tables").append(panel)}
const v=d.filters||{};$("scope").textContent=[v.from?"من "+v.from:"",v.to?"إلى "+v.to:"",v.country?label("byCountry",v.country,d):"",v.code?label("byCode",v.code,d):""].filter(Boolean).join(" · ")||"جميع الفترات والوثائق والدول";
$("updated").textContent="آخر تحديث: "+new Date().toLocaleString("ar-LY",{numberingSystem:"latn"});$("dashboard").hidden=false;$("login").hidden=true}
function clear(){generation++;controller?.abort();key="";report=null;$("tables").replaceChildren();for(const id of ["total","countries","network-countries","documents","scope","updated"])$(id).textContent="";$("dashboard").hidden=true;$("login").hidden=false;HTMLFormElement.prototype.reset.call($("filters"));$("token").type="password";$("show-key").setAttribute("aria-pressed","false");$("show-key").textContent="إظهار المفتاح"}
async function refresh(){if(!key)return;const p=new URLSearchParams();for(const id of ["from","to","country","code"])if($(id).value)p.set(id,$(id).value);
if(p.get("from")&&p.get("to")&&p.get("from")>p.get("to")){$("admin-status").textContent="تاريخ البداية يجب أن يسبق تاريخ النهاية.";return}
const current=++generation;controller?.abort();controller=new AbortController();const signal=controller.signal;const timer=setTimeout(()=>{if(controller?.signal===signal)controller.abort()},12000);
$("admin-status").textContent="جارٍ تحديث البيانات…";$("csv").disabled=true;
try{const r=await fetch(api+"/v1/stats"+(p.size?"?"+p:""),{headers:{Authorization:"Bearer "+key},cache:"no-store",signal});
if(current!==generation)return;if(r.status===401){clear();$("admin-status").textContent="مفتاح الدخول غير صحيح.";return}
if(!r.ok)throw Error(r.status===429?"طلبات كثيرة. حاول مجددًا لاحقًا.":"خدمة الإحصائيات غير متاحة.");
const d=await r.json();if(current!==generation||!key)return;render(d);$("admin-status").textContent="تم جلب البيانات من الخادم.";
}catch(e){if(current!==generation)return;$("admin-status").textContent=e.name==="AbortError"?"انتهت مهلة الاتصال. حاول مرة أخرى.":e.message||"تعذر الاتصال بالخادم."}finally{clearTimeout(timer);if(current===generation)$("csv").disabled=!report}}
$("login").onsubmit=e=>{e.preventDefault();key=$("token").value;$("token").value="";refresh()};
$("show-key").onclick=()=>{const show=$("token").type==="password";$("token").type=show?"text":"password";$("show-key").setAttribute("aria-pressed",String(show));$("show-key").textContent=show?"إخفاء المفتاح":"إظهار المفتاح"};
$("filters").onsubmit=e=>{e.preventDefault();refresh()};$("reset-filters").onclick=()=>{HTMLFormElement.prototype.reset.call($("filters"));refresh()};$("refresh").onclick=refresh;$("logout").onclick=()=>{clear();$("admin-status").textContent="تم تسجيل الخروج.";$("token").focus()};
$("csv").onclick=()=>{if(!report)return;const quote=v=>'"'+String(v).replace(/"/g,'""')+'"';const rows=[["المؤشر","الرمز","الفئة","الطلبات","من","إلى","دولة الإقامة","الوثيقة"]];const f=report.filters||{};for(const [k] of groups)for(const r of report[k]||[])rows.push([k,r.label,label(k,r.label,report),r.count,f.from||"",f.to||"",f.country||"",f.code||""]);const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(quote).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=el("a");a.href=url;a.download="myrights-download-statistics.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
})();