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
const key=path==="/"?"index.html":path.slice(1);
if(!Object.hasOwn(ASSETS,key))return response("Not found",404);
const item=ASSETS[key];const body=Uint8Array.from(atob(item[1]),c=>c.charCodeAt(0));
const extra={"Content-Type":item[0]};
if(key==="assistant.html"&&new URL(req.url).searchParams.get("haqqi")==="compact"){
 extra["X-Frame-Options"]="SAMEORIGIN";
 extra["Content-Security-Policy"]=headers["Content-Security-Policy"].replace("frame-ancestors 'none'","frame-ancestors 'self'");
}
return response(req.method==="HEAD"?null:body,200,extra)
}};
