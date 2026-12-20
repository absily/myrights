const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://cdn.jsdelivr.net https://myrights-downloads.3bdusalam.workers.dev; frame-src 'self'; form-action 'none'; base-uri 'self'; frame-ancestors 'none'"};
async function equal(a,b){if(!a||!b||b.length<32)return false;const e=new TextEncoder(),digest=async v=>new Uint8Array(await crypto.subtle.digest("SHA-256",e.encode(v)));const x=await digest(a),y=await digest(b);let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0}
function response(text,status,extra={}){return new Response(text,{status,headers:{...headers,...extra}})}
export default {async fetch(req,env){
const path=new URL(req.url).pathname;
if(req.method!=="GET"&&req.method!=="HEAD")return response("Read-only preview",405);
let pass="";try{const a=req.headers.get("Authorization")||"";if(a.startsWith("Basic ")){const raw=atob(a.slice(6));if(raw.startsWith("absi:"))pass=raw.slice(5)}}catch{}
if(!(await equal(pass,env.PREVIEW_KEY))){
try{const r=await env.LOGIN_LIMIT.limit({key:req.headers.get("CF-Connecting-IP")||"unknown"});if(!r.success)return response("Try again later",429,{"Retry-After":"60"})}catch{return response("Preview unavailable",503)}
return response("Private MyRights preview. Sign in as absi.",401,{"WWW-Authenticate":'Basic realm="MyRights preview", charset="UTF-8"'})
}
// Native browser download of approved public documents only. No credentials or private draft data are sent downstream.
if(path==="/review-download"){
 if(req.method!=="GET")return response("Method not allowed",405);
 const code=new URL(req.url).searchParams.get("code")||"";
 const catalog=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(ASSETS["engineering-codes.json"][1]),c=>c.charCodeAt(0))));
 const doc=catalog.codes.find(c=>c.id===code);
 if(!doc)return response("الوثيقة غير موجودة.",404,{"Content-Type":"text/plain; charset=utf-8"});
 try{
  const upstream=await env.DOWNLOADS.fetch(new Request("https://myrights-downloads.3bdusalam.workers.dev/v1/download",{method:"POST",headers:{"Origin":"https://myrights-review.3bdusalam.workers.dev","Content-Type":"application/json"},body:JSON.stringify({code:doc.id,country:"LY",requestId:crypto.randomUUID()})}));
  if(!upstream.ok)return response("تعذر تنزيل الوثيقة (HTTP "+upstream.status+"). ارجع إلى المكتبة وحاول مجددًا.",upstream.status,{"Content-Type":"text/plain; charset=utf-8"});
  if(upstream.headers.get("Content-Type")?.includes("application/pdf")){
   const extra={"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+(doc.filename||doc.id+".pdf")+'"'};
   const len=upstream.headers.get("Content-Length");if(len){extra["Content-Length"]=len;extra["X-Document-Length"]=len;}
   return response(upstream.body,200,extra);
  }
  const result=await upstream.json(),target=doc.external||doc.source;
  if(result.url!==target||new URL(target).protocol!=="https:")return response("تعذر التحقق من رابط المصدر.",502,{"Content-Type":"text/plain; charset=utf-8"});
  if(new URL(req.url).searchParams.get("format")==="progress")return response(JSON.stringify({url:target}),200,{"Content-Type":"application/json; charset=utf-8"});
  return response(null,302,{"Location":target});
 }catch{return response("تعذر الاتصال بخدمة الوثائق. حاول مجددًا من المكتبة.",503,{"Content-Type":"text/plain; charset=utf-8"})}
}
const key=path==="/"?"index.html":(path==="/admin"||path==="/admin/")?"admin/index.html":path.slice(1);
if(!Object.hasOwn(ASSETS,key))return response("Not found",404);
const item=ASSETS[key];const body=Uint8Array.from(atob(item[1]),c=>c.charCodeAt(0));
const extra={"Content-Type":item[0]};
if(key==="assistant.html"&&new URL(req.url).searchParams.get("haqqi")==="compact"){
 extra["X-Frame-Options"]="SAMEORIGIN";
 extra["Content-Security-Policy"]=headers["Content-Security-Policy"].replace("frame-ancestors 'none'","frame-ancestors 'self'");
}
return response(req.method==="HEAD"?null:body,200,extra)
}};
