(()=>{
"use strict";
const isAssistant=location.pathname.endsWith('/assistant.html');
const compact=isAssistant&&new URLSearchParams(location.search).get('haqqi')==='compact';
if(isAssistant&&!compact)return;
const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='./haqqi-instant.css?v=1';document.head.append(sheet);
if(compact){
document.documentElement.classList.add('haqqi-compact');
const $=id=>document.getElementById(id),form=$('ask'),log=$('chat-log'),answer=$('answer'),country=$('haqqi-country'),q=$('q'),submit=$('submit');if(!form||!log||!answer||!country||!q||!submit)return;
const options=document.createElement('details');options.className='hq-options';options.innerHTML='<summary>الدولة والأسئلة المقترحة</summary>';const label=document.querySelector('label[for="haqqi-country"]'),examples=$('examples'),exampleLabel=examples?.previousElementSibling;log.after(options);if(label)options.append(label);options.append(country);if(exampleLabel?.classList.contains('muted'))options.append(exampleLabel);if(examples)options.append(examples);
const evidence=document.createElement('details');evidence.className='hq-evidence';evidence.hidden=answer.hidden;evidence.innerHTML='<summary>عرض النصوص والمراجع وخيارات القراءة</summary>';options.after(evidence);evidence.append(answer);
const enter=document.createElement('label');enter.className='hq-enter';enter.innerHTML='<input type="checkbox" checked> إرسال بـ Enter (Shift+Enter لسطر جديد)';form.append(enter);
const privacy=document.createElement('p');privacy.className='hq-privacy';privacy.innerHTML='البحث النصي محلي. لا تدخل بيانات شخصية حساسة. <a href="./privacy.html" target="_blank" rel="noopener">الخصوصية</a>.';form.after(privacy);
const scroll=()=>requestAnimationFrame(()=>{log.scrollTop=log.scrollHeight});new MutationObserver(scroll).observe(log,{childList:true,subtree:true});new MutationObserver(()=>{evidence.hidden=answer.hidden;if(answer.hidden)evidence.open=false}).observe(answer,{attributes:true,attributeFilter:['hidden']});
q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&enter.querySelector('input').checked){e.preventDefault();if(!submit.disabled&&q.value.trim())form.requestSubmit(submit)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&parent!==window){e.preventDefault();parent.postMessage({type:'haqqi-close'},location.origin)}});
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==parent)return;if(e.data?.type==='haqqi-reset'){$('clear')?.click();evidence.open=false;options.open=false;scroll()}else if(e.data?.type==='haqqi-stop'&&typeof stopRightsVoice==='function')stopRightsVoice()});
document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(a){a.target='_blank';a.rel='noopener'}},true);
const print=[...answer.querySelectorAll('button')].find(b=>b.textContent.trim()==='طباعة');if(print)print.hidden=true;
return;
}
const assistant=new URL('assistant.html',location.href),url=new URL(assistant);url.searchParams.set('haqqi','compact');
const launch=document.createElement('a');launch.id='haqqi-launch';launch.href=assistant.href;launch.setAttribute('aria-label','افتح حقّي، المساعد الحقوقي الفوري');launch.innerHTML='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-8 8H5l1.6-4.2A8 8 0 1 1 20 11.5Z"/><path d="M8 11h8M8 14h5"/></svg><span><strong>حقّي</strong><small>اسألني عن حقوقك</small></span>';document.body.append(launch);
if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return;
const dialog=document.createElement('dialog');dialog.id='haqqi-float';dialog.dir='rtl';dialog.lang='ar';dialog.setAttribute('aria-labelledby','haqqi-float-title');dialog.innerHTML='<div class="hq-shell"><div class="hq-head"><div class="hq-brand"><div id="haqqi-float-title">حقّي <bdi lang="en">HAQQI</bdi></div><small>المساعد الحقوقي الفوري</small></div><div class="hq-controls"><button type="button" class="hq-reset" aria-label="محادثة جديدة" title="محادثة جديدة">↻</button><button type="button" class="hq-close" aria-label="إغلاق حقّي" title="إغلاق">×</button></div></div><div class="hq-frame-wrap"></div><div class="hq-foot"><a class="hq-full" target="_blank" rel="noopener">فتح صفحة المساعد الكاملة ↗</a><span>معرفة حقوقية، لا استشارة قانونية</span></div></div>';document.body.append(dialog);dialog.querySelector('.hq-full').href=assistant.href;
const close=dialog.querySelector('.hq-close'),reset=dialog.querySelector('.hq-reset');let frame;
launch.setAttribute('aria-haspopup','dialog');launch.setAttribute('aria-controls',dialog.id);launch.setAttribute('aria-expanded','false');
const send=type=>frame?.contentWindow?.postMessage({type},location.origin);
function open(){if(dialog.open)return;if(!frame){frame=document.createElement('iframe');frame.title='محادثة حقّي، المساعد الحقوقي';frame.src=url.href;frame.referrerPolicy='same-origin';frame.setAttribute('allow','microphone');dialog.querySelector('.hq-frame-wrap').append(frame)}dialog.showModal();launch.setAttribute('aria-expanded','true');document.documentElement.classList.add('hq-dialog-open');close.focus()}
launch.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();open()});close.addEventListener('click',()=>dialog.close());reset.addEventListener('click',()=>send('haqqi-reset'));dialog.addEventListener('close',()=>{send('haqqi-stop');document.documentElement.classList.remove('hq-dialog-open');launch.setAttribute('aria-expanded','false');launch.focus({preventScroll:true})});window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===frame?.contentWindow&&e.data?.type==='haqqi-close'&&dialog.open)dialog.close()});
})();