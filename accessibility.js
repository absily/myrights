(()=>{const e=id=>document.getElementById(id),root=document.documentElement;const main=e('main');if(main){main.tabIndex=-1;let skip=document.querySelector('.rh-skip');if(!skip){skip=document.createElement('a');skip.className='rh-skip';skip.href='#main';skip.textContent='انتقل إلى المحتوى الرئيسي';document.body.prepend(skip)}skip.addEventListener('click',()=>{main.focus({preventScroll:true});main.scrollIntoView({block:'start'})})}let top=e('back-to-top');if(!top){top=document.createElement('a');top.id='back-to-top';top.href='#page-top';top.setAttribute('aria-label','العودة إلى أعلى الصفحة');top.title='العودة إلى أعلى الصفحة';top.innerHTML='<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 20V4M5 11l7-7 7 7"/></svg>';document.body.append(top)}function update(){top.hidden=window.scrollY<300&&!top.matches(':focus')||!!document.getElementById('rights-privacy-notice')}window.addEventListener('scroll',update,{passive:true});top.addEventListener('blur',update);top.addEventListener('click',ev=>{ev.preventDefault();const target=document.querySelector('.rh-brand');target?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'auto'});update()});new MutationObserver(update).observe(document.body,{childList:true});update();const inc=e('rh-large')||e('large'),dec=e('rh-small')||e('reset'),contrast=e('rh-contrast')||e('contrast');const tools=document.querySelector('.rh-tools');let size=parseFloat(getComputedStyle(root).fontSize)||16;const base=size;let status=document.createElement('span');status.setAttribute('role','status');status.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';tools?.append(status);function change(n){size=Math.max(base,Math.min(base*2,n));root.style.fontSize=size+'px';status.textContent='حجم النص '+Math.round(size/base*100)+'%'}if(inc){inc.onclick=()=>change(size+2);inc.setAttribute('aria-label','تكبير النص')}if(dec){dec.onclick=()=>change(size-2);dec.setAttribute('aria-label','تصغير النص')}/* Shared contrast preference also applies inside the embedded assistant. */
const preferenceKey="myrights-high-contrast";
function applyContrast(on){root.classList.toggle("rights-hc",on);document.body.classList.remove("dark");if(contrast){contrast.setAttribute("aria-pressed",String(on));contrast.setAttribute("aria-label","التباين العالي");contrast.title=on?"العودة إلى الألوان الأصلية":"تفعيل التباين العالي";contrast.textContent=on?"ألوان أصلية":"تباين"}}
let preference=false;try{preference=localStorage.getItem(preferenceKey)==="1"}catch{}
applyContrast(preference);
if(contrast){contrast.onclick=()=>{const on=!root.classList.contains("rights-hc");try{localStorage.setItem(preferenceKey,on?"1":"0")}catch{}applyContrast(on);status.textContent=on?"تم تفعيل التباين العالي":"تمت العودة إلى الألوان الأصلية";const frame=document.querySelector("#haqqi-float iframe");frame?.contentWindow?.postMessage({type:"myrights-contrast",enabled:on},location.origin)}}
window.addEventListener("storage",ev=>{if(ev.key===preferenceKey)applyContrast(ev.newValue==="1")});
window.addEventListener("message",ev=>{if(ev.origin===location.origin&&ev.source===parent&&ev.data?.type==="myrights-contrast"&&typeof ev.data.enabled==="boolean")applyContrast(ev.data.enabled)});})();
(()=>{const header=document.querySelector('.rights-header');if(header){const root=document.documentElement;function offset(){const sticky=getComputedStyle(header).position==='sticky';const height=sticky?header.getBoundingClientRect().height:0;root.style.setProperty('--rh-header-offset',Math.ceil(height+16)+'px')}offset();if('ResizeObserver'in window)new ResizeObserver(offset).observe(header);window.addEventListener('resize',offset,{passive:true});document.addEventListener('focusin',ev=>{const t=ev.target;if(!(t instanceof HTMLElement)||header.contains(t)||t.closest('dialog,.rh-skip,#back-to-top,.privacy-notice'))return;const edge=header.getBoundingClientRect().bottom;if(getComputedStyle(header).position==='sticky'&&t.getBoundingClientRect().top<edge&&t.getBoundingClientRect().bottom>0){t.scrollIntoView({block:'start',behavior:'auto'})}})}
const portrait=document.querySelector('.rf-editor-profile > img');if(!portrait)return;const link=document.createElement('a');link.className='rf-photo-trigger';link.href=portrait.src;link.setAttribute('aria-label','تكبير الصورة الشخصية لعبدالسلام شليبك');link.setAttribute('aria-haspopup','dialog');portrait.before(link);link.append(portrait);const icon=document.createElement('span');icon.className='rf-zoom-icon';icon.setAttribute('aria-hidden','true');icon.textContent='+';link.append(icon);if(portrait.hidden)link.hidden=true;portrait.addEventListener('error',()=>{link.hidden=true});if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function'){link.target='_blank';link.rel='noopener';link.removeAttribute('aria-haspopup');return}const dialog=document.createElement('dialog');dialog.id='rights-photo-dialog';dialog.setAttribute('aria-labelledby','rights-photo-title');dialog.innerHTML='<div class="photo-dialog-head"><h2 id="rights-photo-title">عبدالسلام شليبك</h2><button type="button" autofocus>إغلاق ×</button></div><img alt="الصورة الشخصية لعبدالسلام شليبك" referrerpolicy="no-referrer">';document.body.append(dialog);const full=dialog.querySelector('img'),close=dialog.querySelector('button');link.addEventListener('click',ev=>{if(ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey)return;ev.preventDefault();full.src=portrait.currentSrc||portrait.src;dialog.showModal();close.focus()});close.addEventListener('click',()=>dialog.close());dialog.addEventListener('click',ev=>{if(ev.target!==dialog)return;const r=dialog.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)dialog.close()});dialog.addEventListener('close',()=>link.focus({preventScroll:true}))})();


(()=>{const header=document.querySelector('.rights-header'),nav=document.getElementById('rh-nav'),button=document.getElementById('rh-toggle');if(!header||!nav||!button)return;const mq=matchMedia('(max-width:1000px)'),groups=[...nav.querySelectorAll('.rh-group')],label=button.querySelector('span');let open=false;
function closeGroups(except){for(const g of groups)if(g!==except)g.open=false}
function measure(){header.style.setProperty('--rh-mobile-top',Math.max(0,Math.ceil(header.getBoundingClientRect().bottom))+'px')}
function set(value,restore=false){open=mq.matches&&value;nav.hidden=mq.matches&&!open;header.dataset.menuOpen=String(open);button.setAttribute('aria-expanded',String(open));button.setAttribute('aria-label',open?'إغلاق قائمة التنقل':'فتح قائمة التنقل');if(label)label.textContent=open?'إغلاق':'القائمة';if(!open)closeGroups();else{nav.scrollTop=0;measure()}if(restore)button.focus({preventScroll:true})}
button.addEventListener('click',()=>set(!open));groups.forEach(g=>g.querySelector('summary')?.addEventListener('click',()=>{if(!g.open)closeGroups(g)}));nav.addEventListener('click',ev=>{if(ev.target.closest('a'))set(false)});document.addEventListener('click',ev=>{if(!header.contains(ev.target)){if(open)set(false);else closeGroups()}});document.addEventListener('keydown',ev=>{if(ev.key!=='Escape'||ev.defaultPrevented)return;const group=groups.find(g=>g.open);if(group){ev.preventDefault();group.open=false;group.querySelector('summary')?.focus({preventScroll:true})}else if(open){ev.preventDefault();set(false,true)}});function resize(){measure()}window.addEventListener('resize',resize,{passive:true});window.visualViewport?.addEventListener('resize',resize);if('ResizeObserver'in window)new ResizeObserver(measure).observe(header);if(mq.addEventListener)mq.addEventListener('change',()=>set(false));else mq.addListener(()=>set(false));set(false);measure()})();

/* Announcement from the dedicated read-only public endpoint. */
(()=>{"use strict";
if(document.documentElement.classList.contains("haqqi-compact")||new URLSearchParams(location.search).get("haqqi")==="compact")return;
const header=document.querySelector(".rights-header");if(!header)return;
const api="https://myrights-downloads.3bdusalam.workers.dev/v1/site/announcement";
const kinds={update:"تحديث المنصة",notice:"إعلان",important:"تنبيه مهم"};
const create=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value)n.textContent=value;return n};
function linkUrl(v){try{if(typeof v!=="string"||!v)return null;if(v.startsWith("/")&&!v.startsWith("//")&&!v.includes("\\")){const u=new URL(v,location.origin);return u.origin===location.origin?u:null}const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?u:null}catch{return null}}
function imageUrl(v){try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password&&["blogger.googleusercontent.com","myrights.ly","www.myrights.ly"].includes(u.hostname)?u:null}catch{return null}}
function render(d){
 if(!d||d.enabled!==true||!Object.hasOwn(kinds,d.kind)||typeof d.text!=="string"||!d.text.trim()||d.text.length>360)return;
 const bar=create("section","rights-announcement");bar.id="rights-announcement";bar.dataset.kind=d.kind;bar.setAttribute("aria-label","تنبيهات حقوقي");
 const inner=create("div","ra-inner"),tag=create("span","ra-tag",kinds[d.kind]);inner.append(tag);
 const img=imageUrl(d.imageUrl);if(img&&typeof d.imageAlt==="string"&&d.imageAlt.trim()){const pic=create("img","ra-image");pic.alt=d.imageAlt;pic.width=72;pic.height=52;pic.referrerPolicy="no-referrer";pic.onerror=()=>pic.remove();pic.src=img.href;inner.append(pic)}
 const message=create("p","ra-text",d.text);inner.append(message);
 const url=linkUrl(d.linkUrl);if(url&&typeof d.linkLabel==="string"&&d.linkLabel.trim()){const a=create("a","ra-link",d.linkLabel);a.href=url.href;if(url.origin!==location.origin){a.rel="noopener noreferrer"}inner.append(a)}
 bar.append(inner);header.insertAdjacentElement("afterend",bar)
}
fetch(api,{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null).then(render).catch(()=>{});
})();

/* Site-wide read aloud, independent of D1 and existing article-specific readers. */
(()=>{
"use strict";
const tools=document.querySelector(".rh-tools"),main=document.getElementById("main")||document.querySelector("main");
if(!tools||!main||new URLSearchParams(location.search).get("haqqi")==="compact")return;
const localNabra=["localhost","127.0.0.1"].includes(location.hostname)
 && new URLSearchParams(location.search).get("audio-engine")==="nabra";
const synth=window.speechSynthesis,available=!!synth&&typeof window.SpeechSynthesisUtterance==="function";
const trigger=document.getElementById("rights-listen")||document.createElement("button");trigger.type="button";trigger.id="rights-listen";trigger.textContent="استمع إلى الصفحة";trigger.setAttribute("aria-label","استمع إلى الصفحة");trigger.setAttribute("aria-expanded","false");trigger.setAttribute("aria-controls","rights-listen-panel");if(!trigger.isConnected)tools.append(trigger);trigger.disabled=false;
const panel=document.createElement("section");panel.id="rights-listen-panel";panel.hidden=true;panel.setAttribute("aria-labelledby","rights-listen-title");panel.innerHTML='<div class="rl-head"><h2 id="rights-listen-title">القراءة الصوتية</h2><button id="rl-close" type="button" aria-label="إغلاق القراءة الصوتية">إغلاق ×</button></div><p class="rl-help">استمع إلى المحتوى الظاهر أو حدد نصًا لقراءته. افتح البنود المطوية قبل الاستماع إليها.</p><div class="rl-settings"><label for="rl-voice">الصوت العربي<select id="rl-voice"></select></label><label for="rl-rate">سرعة القراءة<select id="rl-rate"><option value="0.75">بطيئة</option><option value="1" selected>عادية</option><option value="1.25">سريعة</option></select></label></div><p id="rl-online" hidden>الصوت المحدد قد يرسل النص إلى مزود الصوت عبر الإنترنت. لن يبدأ إلا باختيارك وموافقتك.</p><div class="rl-buttons"><button id="rl-page" type="button">استمع إلى الصفحة</button><button id="rl-selection" type="button">استمع إلى النص المحدد</button><button id="rl-pause" type="button" disabled>إيقاف مؤقت</button><button id="rl-stop" type="button" disabled>إيقاف</button></div><p id="rl-status" role="status" aria-live="polite"></p>';
const header=document.querySelector(".rights-header");header.after(panel);
const $=id=>document.getElementById(id),voices=$("rl-voice"),rate=$("rl-rate"),status=$("rl-status"),pause=$("rl-pause"),stop=$("rl-stop"),pageButton=$("rl-page"),selectionButton=$("rl-selection");
let list=[],parts=[],index=0,run=0,current=null,timer=0,mode="idle",selected="",selectedVoice=null,activeSection=null;
let nabraRun=null,nabraAudio=null;
const excluded="script,style,noscript,template,nav,header,footer,form,input,textarea,select,button,dialog,[role=dialog],[aria-hidden=true],[hidden],.sr-only,.rh-skip,.skip,#rights-listen-panel,.rl-section-tools,[contenteditable],#chat-log,#evidence";
function visible(el){if(!el||el.closest(excluded))return false;for(let n=el;n&&n!==main.parentElement;n=n.parentElement){if(n.tagName==="DETAILS"&&!n.open){const summary=n.querySelector(":scope > summary");if(!summary||!summary.contains(el))return false;}const c=getComputedStyle(n);if(c.display==="none"||c.visibility==="hidden"||c.visibility==="collapse")return false}return true}
function readNodes(scope){const walker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);let text=[],n;while(n=walker.nextNode()){if(visible(n.parentElement)&&n.textContent.trim())text.push(n.textContent.trim())}return text.join(" ").replace(/\s+/g," ").trim()}
function pageText(){const reader=document.getElementById("reader"),scope=reader&&!reader.hidden?reader:main;return readNodes(scope)}
function rememberSelection(){const s=window.getSelection();if(!s||s.isCollapsed||!s.rangeCount)return;const r=s.getRangeAt(0);if(main.contains(r.startContainer)&&main.contains(r.endContainer)&&!r.startContainer.parentElement?.closest("form,input,textarea,select,[contenteditable]")&&!r.endContainer.parentElement?.closest("form,input,textarea,select,[contenteditable]"))selected=s.toString().trim()}
document.addEventListener("selectionchange",rememberSelection);trigger.addEventListener("pointerdown",rememberSelection);
function updateVoices(){
if(localNabra){
 const option=document.createElement("option");
 option.textContent="Nabra — صوت عربي تجريبي على الجهاز";
 voices.replaceChildren(option);
 if(mode==="idle")status.textContent="عند بدء القراءة أول مرة، تُحمّل ملفات المحرك والنموذج.";
 return;
}
if(!available)return;const old=voices.value;list=synth.getVoices().filter(v=>/^ar(?:[-_]|$)/i.test(v.lang)).sort((a,b)=>Number(b.localService)-Number(a.localService));voices.replaceChildren();if(!list.length){const o=document.createElement("option");o.value="";o.textContent="لا يوجد صوت عربي متاح";voices.append(o);pageButton.disabled=selectionButton.disabled=true;if(mode==="idle")status.textContent="أضف صوتًا عربيًا من إعدادات الجهاز أو جرّب متصفحًا يدعم القراءة بالعربية."}else{for(const [i,v] of list.entries()){const o=document.createElement("option");o.value=String(i);o.textContent=v.name+(v.localService?" — على الجهاز":" — عبر الإنترنت");voices.append(o)}if(old&&Number(old)<list.length)voices.value=old;pageButton.disabled=selectionButton.disabled=false;if(mode==="idle")status.textContent="اختر ما تريد الاستماع إليه."}onlineNotice()}
function onlineNotice(){$("rl-online").hidden=!list[Number(voices.value)]||!!list[Number(voices.value)].localService}
function message(value){status.textContent=value;if(activeSection)activeSection.status.textContent=value}
function ui(){pause.disabled=mode==="idle";stop.disabled=mode==="idle";pause.textContent=mode==="paused"?"متابعة":"إيقاف مؤقت";if(activeSection){activeSection.play.textContent=mode==="paused"?"متابعة الاستماع":mode==="playing"?"إيقاف مؤقت":"استمع لهذا الجزء";activeSection.stop.hidden=mode==="idle";activeSection.play.setAttribute("aria-pressed",String(mode==="playing"))}}
function end(value){run++;clearTimeout(timer);nabraRun?.abort();if(available)synth.cancel();mode="idle";current=null;parts=[];index=0;ui();message(value);activeSection=null}
function chunks(text){const words=text.replace(/https?:\/\/\S+/g,"").replace(/\s+/g," ").trim().split(" ");const result=[];let buffer="";for(const w of words){if(buffer&&buffer.length+w.length>180){result.push(buffer);buffer=""}buffer+=(buffer?" ":"")+w}if(buffer)result.push(buffer);return result}
function next(id){if(id!==run||mode!=="playing")return;if(index>=parts.length){end("انتهت القراءة.");return}
if(localNabra){void nextNabra(id);return}
const u=new SpeechSynthesisUtterance(parts[index]);current=u;u.lang=selectedVoice.lang;u.voice=selectedVoice;u.rate=Number(rate.value)||1;u.volume=1;
message("جارٍ الاستماع ("+(index+1)+" من "+parts.length+")");
u.onstart=()=>{if(id===run)clearTimeout(timer)};
u.onend=()=>{if(id!==run||mode!=="playing")return;clearTimeout(timer);index++;next(id)};
u.onerror=()=>{if(id===run&&mode==="playing")end("تعذر تشغيل الصوت. جرّب صوتًا عربيًا آخر أو تحقق من إعدادات الجهاز.")};
timer=setTimeout(()=>{if(id===run)end("لم يبدأ الصوت. تحقق من إعدادات الصوت العربي.")},12000);synth.speak(u)}
async function nextNabra(id){
 const controller=new AbortController();
 nabraRun=controller;
 const {signal}=controller;
 const part=parts[index];
 const speed=Number(rate.value)||1;
 message("جارٍ تجهيز الصوت ("+(index+1)+" من "+parts.length+")");
 let audio,wavUrl;
 try{
  const {generateWav}=await import("./tts-lab/site-engine.mjs");
  if(signal.aborted)return;
  const wav=await generateWav(part,speed,signal);
  if(signal.aborted)return;
  wavUrl=URL.createObjectURL(wav);
  audio=new Audio(wavUrl);
  nabraAudio=audio;
  await new Promise((resolve,reject)=>{
   signal.addEventListener("abort",resolve,{once:true});
   audio.onended=resolve;
   audio.onerror=()=>reject(new Error(
    "Browser audio error "+(audio.error?.code??"unknown")+": "+(audio.error?.message||"no details")
   ));
   audio.play().then(()=>{
    if(!signal.aborted&&mode==="playing")message("جارٍ الاستماع ("+(index+1)+" من "+parts.length+")");
   },reject);
  });
 }catch(error){
  if(id===run&&!signal.aborted){
   console.error("Nabra playback failed: "+String(error));
   end("تعذر تشغيل الصوت التجريبي. اضغط على الاستماع لإعادة المحاولة.");
  }
  return;
 }finally{
  if(audio){audio.pause();audio.removeAttribute("src");audio.load()}
  if(nabraAudio===audio)nabraAudio=null;
  if(wavUrl)URL.revokeObjectURL(wavUrl);
  if(nabraRun===controller)nabraRun=null;
 }
 if(id===run&&!signal.aborted){index++;next(id)}
}
function start(text,section=null){const say=v=>{status.textContent=v;if(section)section.status.textContent=v};if(!localNabra&&!available){say("هذا المتصفح لا يدعم القراءة الصوتية.");return}const voice=list[Number(voices.value)];if(!localNabra&&!voice){say("لا يوجد صوت عربي متاح. أضف صوتًا عربيًا من إعدادات جهازك أو جرّب متصفحًا آخر.");return}if(!text.trim()){say("لا يوجد نص ظاهر للقراءة.");return}if(!localNabra&&!voice.localService&&!window.confirm("قد يرسل هذا الصوت النص المحدد إلى مزود الصوت عبر الإنترنت. هل توافق؟"))return;
if(typeof window.stopRightsVoice==="function")window.stopRightsVoice();end("");parts=chunks(text);if(!parts.length){status.textContent="لا يوجد نص للقراءة.";return}selectedVoice=voice;activeSection=section;mode="playing";ui();if(!localNabra)synth.resume();next(run)}
trigger.onclick=()=>{const open=panel.hidden;panel.hidden=!open;trigger.setAttribute("aria-expanded",String(open));if(open){if(localNabra||available)updateVoices();else status.textContent="هذا المتصفح لا يدعم القراءة الصوتية. يمكنك استخدام قارئ الشاشة أو ميزة القراءة في المتصفح.";panel.scrollIntoView({block:"nearest"});$("rl-close").focus({preventScroll:true})}else if(mode!=="idle")end("تم إيقاف القراءة.")};
$("rl-close").onclick=()=>{if(mode!=="idle")end("تم إيقاف القراءة.");panel.hidden=true;trigger.setAttribute("aria-expanded","false");trigger.focus()};
pageButton.onclick=()=>start(pageText());selectionButton.onclick=()=>{rememberSelection();start(selected)};
function togglePause(){
 if(mode==="playing"){
  if(localNabra&&nabraAudio&&!nabraAudio.ended)nabraAudio.pause();
  else{run++;clearTimeout(timer);nabraRun?.abort();if(!localNabra)synth.cancel();current=null}
  mode="paused";ui();message("القراءة متوقفة مؤقتًا.");
 }else if(mode==="paused"){
  mode="playing";ui();
  if(localNabra&&nabraAudio&&nabraRun&&!nabraRun.signal.aborted){
   const id=run;
   nabraAudio.play().then(()=>{
    if(id===run&&mode==="playing")message("جارٍ الاستماع ("+(index+1)+" من "+parts.length+")");
   },error=>{
    if(id===run&&mode==="playing"){console.error("Nabra resume failed: "+String(error));end("تعذر استئناف الصوت التجريبي.")}
   });
  }else{if(!localNabra)synth.resume();next(run)}
 }
}

pause.onclick=togglePause;
stop.onclick=()=>end("تم إيقاف القراءة.");voices.onchange=onlineNotice;
if(localNabra){updateVoices()}else if(available){updateVoices();synth.addEventListener?.("voiceschanged",updateVoices)}else{pageButton.disabled=selectionButton.disabled=voices.disabled=rate.disabled=true}
document.addEventListener("click",e=>{const b=e.target.closest("button");if(b&&!panel.contains(b)&&!b.closest(".rl-section-tools")&&b!==trigger&&(/استمع|قراءة صوتية|إيقاف القراءة/.test(b.textContent)||["read-aloud","pre-speak","pre-stop","stop-audio"].includes(b.id))&&mode!=="idle")end("تم إيقاف قراءة الصفحة.")},true);

/* Section-level listening and on-demand text, using the same speech player. */
function sectionText(h){
 const block=h.closest("section,article,aside,.k-hero,.hero,.haqqi-hero");
 if(block&&block!==main&&block.querySelectorAll("h1,h2").length===1)return readNodes(block);
 const parent=h.parentElement;if(!parent)return h.textContent.trim();
 const out=[h.textContent.trim()];for(let n=h.nextElementSibling;n;n=n.nextElementSibling){if(n.matches("h1,h2,section,article")||n.querySelector("h1,h2"))break;if(!n.matches(".rl-section-tools")){const v=readNodes(n);if(v)out.push(v)}}return out.join(" ").trim()
}
for(const h of main.querySelectorAll("h1,h2")){
 if(h.closest("dialog,form,[aria-hidden=true],#chat-log,#evidence")||h.classList.contains("sr-only"))continue;
 const block=document.createElement("div");block.className="rl-section-tools";
 const play=document.createElement("button");play.type="button";play.className="rl-section-play";play.textContent="استمع لهذا الجزء";play.setAttribute("aria-label","استمع لهذا الجزء: "+h.textContent.trim());play.setAttribute("aria-pressed","false");
 const endButton=document.createElement("button");endButton.type="button";endButton.textContent="إيقاف";endButton.hidden=true;
 const msg=document.createElement("p");msg.className="rl-section-status";msg.setAttribute("role","status");
 const transcript=document.createElement("details");transcript.className="rl-transcript";const summary=document.createElement("summary");summary.textContent="نص القراءة الصوتية";const body=document.createElement("p");body.className="rl-transcript-text";transcript.append(summary,body);
 const local={play,stop:endButton,status:msg};
 play.onclick=()=>{if(activeSection===local&&mode!=="idle"){togglePause();return}if(localNabra||available)updateVoices();start(sectionText(h),local)};
 endButton.onclick=()=>{if(activeSection===local)end("تم إيقاف القراءة.")};
 transcript.addEventListener("toggle",()=>{if(transcript.open)body.textContent=sectionText(h)||"لا يوجد نص ظاهر في هذا الجزء."});
 block.append(play,endButton,transcript,msg);h.after(block)
}
window.addEventListener("pagehide",()=>{if(mode!=="idle")end("")});window.addEventListener("hashchange",()=>{if(mode!=="idle")end("تم إيقاف القراءة عند الانتقال.")});
})();
