(()=>{"use strict";const $=id=>document.getElementById(id),dialog=$("download-dialog"),form=$("download-form"),status=$("download-status"),submit=$("download-submit"),api="https://myrights-downloads.3bdusalam.workers.dev";const nativeReview=location.hostname==="myrights-review.3bdusalam.workers.dev";const isReview=location.hostname==="myrights-review.3bdusalam.workers.dev"||location.hostname==="expert-spoon-pgv4x45vv375jq-8000.app.github.dev",reviewNote="معاينة خاصة: يمكنك اختبار تنزيل النسخ المعتمدة. لا يُسجل الطلب ضمن إحصائيات الزوار.";let selected,data,requestId,active=null;const norm=s=>s.toLowerCase().replace(/[\u064b-\u065f]/g,"").replace(/[أإآ]/g,"ا");function opts(select,items){for(const [value,label] of items){const o=document.createElement("option");o.value=value;o.textContent=label;select.append(o)}}fetch("./engineering-codes.json").then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{data=d;const names=new Intl.DisplayNames(["ar"],{type:"region"});opts($("download-country"),d.countries.map(c=>[c,names.of(c)]).sort((a,b)=>a[1].localeCompare(b[1],"ar")));opts($("download-role"),Object.entries(d.roles));opts($("download-purpose"),Object.entries(d.purposes))}).catch(()=>{$("ec-results").textContent="تعذر تحميل خيارات النموذج. استخدم روابط المصادر الرسمية."});let trigger;document.querySelectorAll("[data-download]").forEach(b=>b.addEventListener("click",()=>{if(!data){$("ec-results").textContent="تعذر تجهيز النموذج. استخدم المصدر الرسمي.";return}selected=data.codes.find(c=>c.id===b.dataset.download);if(!selected)return;trigger=b;form.reset();resetMeter();requestId=crypto.randomUUID();$("download-document").textContent=selected.title;$("download-fallback").href=selected.external||selected.source;status.textContent=isReview?reviewNote:"";submit.disabled=false;if(nativeReview){const link=$("download-native");link.href="./review-download?code="+encodeURIComponent(selected.id);link.hidden=false}else $("download-native").hidden=true;dialog.showModal();$("download-country").focus()}));$("download-close").onclick=()=>dialog.close();dialog.addEventListener("close",()=>{if(active)active.abort();trigger?.focus()});function filter(){let n=0;for(const c of document.querySelectorAll(".ec-card")){c.hidden=!!($("ec-country").value&&$("ec-country").value!==c.dataset.country)||!norm(c.textContent).includes(norm($("ec-search").value));if(!c.hidden)n++}$("ec-results").textContent=n+" مرجع"}$("ec-search").oninput=filter;$("ec-country").onchange=filter;filter();
const meter=$("download-meter"),bar=$("download-progress"),pct=$("download-percent"),bytes=$("download-bytes"),cancel=$("download-cancel");
const mb=n=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2,minimumFractionDigits:0}).format(n/1000000)+" MB";
function resetMeter(){meter.hidden=true;bar.value=0;pct.textContent="0%";bytes.textContent="0 MB";cancel.hidden=false}
function showProgress(done,total,complete=false){meter.hidden=false;const known=Number.isFinite(total)&&total>0;
 if(complete){bar.value=100;pct.textContent="100%"}
 else if(known){const n=Math.min(99,Math.floor(done*100/total));bar.value=n;pct.textContent=n+"%"}
 else {bar.removeAttribute("value");pct.textContent="—"}
 bytes.textContent=mb(done)+(known?" / "+mb(total):"");
}
cancel.addEventListener("click",()=>active?.abort());
function save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
form.addEventListener("submit",async e=>{
 e.preventDefault();if(!selected||active||!form.reportValidity())return;
 const doc=selected,controller=new AbortController();active=controller;submit.disabled=true;resetMeter();showProgress(0,0);status.textContent="جارٍ الاتصال بخدمة الوثائق…";
 const timer=setTimeout(()=>controller.abort("header-timeout"),60000);
 try{
  const url=nativeReview?"./review-download?format=progress&code="+encodeURIComponent(doc.id):api+"/v1/download";
  const init=nativeReview?{signal:controller.signal,cache:"no-store"}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:doc.id,country:$("download-country").value,role:$("download-role").value,purpose:$("download-purpose").value,requestId}),signal:controller.signal};
  const r=await fetch(url,init);clearTimeout(timer);
  if(!r.ok){meter.hidden=true;status.textContent=r.status===403?"رفض الخادم الطلب من هذا الرابط. استخدم عنوان الموقع المعتمد.":r.status===429?"طلبات كثيرة. حاول مرة أخرى لاحقًا.":r.status===503?"الوثيقة غير متاحة الآن. يمكنك فتح المصدر الرسمي.":"تعذر تنفيذ الطلب (HTTP "+r.status+").";return}
  if(!r.headers.get("content-type")?.includes("application/pdf")){
   meter.hidden=true;const d=await r.json();if(d.url!==(doc.external||doc.source))throw Error("unexpected URL");
   status.textContent=isReview?"سيتم فتح المصدر الرسمي دون تسجيل إحصائي.":"تم تسجيل طلب فتح المرجع. سيتم الانتقال إلى المصدر الرسمي.";location.assign(d.url);return
  }
  const total=Number(r.headers.get("X-Document-Length")||r.headers.get("Content-Length"))||0;
  if(nativeReview&&total>128*1024*1024){
   await r.body?.cancel();meter.hidden=true;status.textContent="الملف كبير جدًا؛ سيعرض المتصفح نسبة تقدمه في قائمة التنزيلات.";location.assign("./review-download?code="+encodeURIComponent(doc.id));return
  }
  status.textContent="جارٍ تنزيل الوثيقة…";showProgress(0,total);meter.scrollIntoView({block:"nearest"});
  if(!r.body)throw Error("missing stream");
  const reader=r.body.getReader(),chunks=[];let received=0,last=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;chunks.push(value);received+=value.byteLength;const now=performance.now();if(now-last>=80){showProgress(received,total);last=now}}}finally{reader.releaseLock()}
  if(controller.signal.aborted)throw Error("cancelled");
  if(received<5||total&&received!==total)throw Error("incomplete");
  const blob=new Blob(chunks,{type:"application/pdf"});showProgress(received,total||received,true);cancel.hidden=true;
  status.textContent="اكتمل التنزيل — 100%. جارٍ تسليم الملف للمتصفح.";
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(controller.signal.aborted||!dialog.open)return;
  save(blob,doc.filename||doc.id+".pdf");status.textContent="اكتمل التنزيل (100%) وتم تسليم الملف للمتصفح.";
 }catch(err){
  meter.hidden=true;status.textContent=controller.signal.aborted?(controller.signal.reason==="header-timeout"?"انتهت مهلة الاتصال. حاول مجددًا.":"أُلغي التنزيل. يمكنك المحاولة مرة أخرى."):"تعذر إكمال التنزيل. "+(nativeReview?"استخدم رابط التنزيل المباشر أدناه.":"يمكنك فتح المصدر الرسمي.");
 }finally{clearTimeout(timer);if(active===controller){active=null;submit.disabled=false;cancel.hidden=true}}
})})();