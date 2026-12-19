import catalog from "./catalog.json";
const allowed=new Set(["https://myrights.ly","https://www.myrights.ly"]);
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
function respond(body,status=200,extra={}){return new Response(JSON.stringify(body),{status,headers:{...headers,"Content-Type":"application/json; charset=utf-8",...extra}})}
async function matches(a,b){if(!a||!b||b.length<32)return false;const enc=new TextEncoder(),h=async s=>new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s)));const x=await h(a),y=await h(b);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0}
export default {async fetch(req,env){const origin=req.headers.get("Origin")||"",path=new URL(req.url).pathname;const cors=allowed.has(origin)?{"Access-Control-Allow-Origin":origin,"Vary":"Origin","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET, POST, OPTIONS"}:{};const json=(b,s=200)=>respond(b,s,cors);if(origin&&!allowed.has(origin))return json({error:"origin"},403);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{...headers,...cors}});try{
if(path==="/v1/admin/documents"||path.startsWith("/v1/admin/documents/")){
 if(origin&&origin!==new URL(req.url).origin)return json({error:"origin"},403);
 if(!(await matches(req.headers.get("Authorization")?.replace(/^Bearer /,""),env.ADMIN_TOKEN)))return json({error:"unauthorized"},401);
 const draftKey=id=>"drafts/"+id+".pdf",approvedKey=id=>"approved/"+id+".pdf";
 const describe=(c,h,a)=>({id:c.id,title:c.title,source:c.source,status:h?"draft":"not_uploaded",size:h?.size??0,sha256:h?.customMetadata?.sha256??"",uploaded:h?.uploaded??null,approved:a?.customMetadata?.state==="approved"?{sha256:a.customMetadata.sha256,approvedAt:a.customMetadata.approvedAt,size:a.size}:null});
 if(path==="/v1/admin/documents"&&req.method==="GET"){
   const docs=await Promise.all(catalog.codes.map(async c=>describe(c,await env.DOCUMENTS.head(draftKey(c.id)),await env.DOCUMENTS.head(approvedKey(c.id)))));
   return json({documents:docs,maxBytes:20971520,note:"Private drafts are never served to visitors"});
 }
 const suffix=path.slice("/v1/admin/documents/".length),partsPath=suffix.split("/"),id=partsPath[0],action=partsPath[1]||"",c=catalog.codes.find(c=>c.id===id);
 if(partsPath.length>2||(action&&action!=="approval"))return json({error:"not_found"},404);
 if(!c)return json({error:"not_found"},404);
 const object=draftKey(id);
 if(action==="approval"){
   if(req.method!=="POST"&&req.method!=="DELETE")return json({error:"method"},405);
   if(req.headers.get("Content-Type")!=="application/json")return json({error:"file_type"},415);
   if(Number(req.headers.get("Content-Length")||0)>2048)return json({error:"size"},413);
   // This small authenticated JSON request is bounded before parsing.
   if(!req.body)return json({error:"fields"},400);
   const ar=req.body.getReader(),chunks=[];let total=0;
   try{while(true){const {done,value}=await ar.read();if(done)break;total+=value.byteLength;if(total>2048){await ar.cancel();return json({error:"size"},413)}chunks.push(value)}}finally{ar.releaseLock()}
   const rawBytes=new Uint8Array(total);let pos=0;for(const p of chunks){rawBytes.set(p,pos);pos+=p.byteLength}
   let d;try{d=JSON.parse(new TextDecoder().decode(rawBytes))}catch{return json({error:"json"},400)}
   if(!d||typeof d.sha256!=="string"||!/^[a-f0-9]{64}$/.test(d.sha256))return json({error:"fields"},400);
   const previous=await env.DOCUMENTS.head(approvedKey(id));
   if(req.method==="DELETE"){
     if(d.confirm!==true||!previous||previous.customMetadata?.sha256!==d.sha256)return json({error:"conflict"},409);
     await env.DOCUMENTS.delete(approvedKey(id));
     return json({status:"withdrawn"});
   }
   if(d.verified!==true||d.rights!==true||typeof d.evidence!=="string"||d.evidence.trim().length<10||d.evidence.length>500)return json({error:"approval_required"},400);
   if(previous&&d.previousSha!==previous.customMetadata?.sha256)return json({error:"conflict"},409);
   const draft=await env.DOCUMENTS.get(object);
   if(!draft||draft.customMetadata?.sha256!==d.sha256||draft.customMetadata?.state!=="unverified_private_draft")return json({error:"conflict"},409);
   const bytes=await draft.arrayBuffer();
   const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),actualSha=Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
   if(actualSha!==d.sha256)return json({error:"conflict"},409);
   const approved=await env.DOCUMENTS.put(approvedKey(id),bytes,{httpMetadata:{contentType:"application/pdf"},customMetadata:{sha256:actualSha,state:"approved",approvedAt:new Date().toISOString(),evidence:d.evidence.trim()},onlyIf:previous?{etagMatches:previous.etag}:{etagDoesNotMatch:"*"}});
   if(!approved)return json({error:"conflict"},409);
   return json({status:"approved",sha256:actualSha},201);
 }
 if(req.method==="GET"){
   const f=await env.DOCUMENTS.get(object);
   if(!f)return json({error:"not_found"},404);
   return new Response(f.body,{headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":'attachment; filename="'+id+'-draft.pdf"',"Content-Length":String(f.size)}});
 }
 if(req.method!=="PUT")return json({error:"method"},405);
 if(req.headers.get("Content-Type")!=="application/pdf")return json({error:"file_type"},415);
 const limit=20971520,length=Number(req.headers.get("Content-Length")||0);
 if(length>limit)return json({error:"size"},413);
 const before=await env.DOCUMENTS.head(object);
 if(before&&new URL(req.url).searchParams.get("replace")!=="1")return json({error:"exists"},409);
 if(!req.body)return json({error:"invalid_pdf"},400);
 const reader=req.body.getReader(),parts=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();return json({error:"size"},413)}parts.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength}
 const dec=new TextDecoder();
 if(size<12||!dec.decode(bytes.subarray(0,5)).startsWith("%PDF-")||!dec.decode(bytes.subarray(Math.max(0,size-2048))).includes("%%EOF"))return json({error:"invalid_pdf"},400);
 const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),sha256=Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
 const result=await env.DOCUMENTS.put(object,bytes,{httpMetadata:{contentType:"application/pdf"},customMetadata:{sha256,state:"unverified_private_draft"},onlyIf:before?{etagMatches:before.etag}:{etagDoesNotMatch:"*"}});
 if(!result)return json({error:"conflict"},409);
 return json({document:describe(c,result)},201);
}
if(path==="/v1/download"&&req.method==="POST"){if(!allowed.has(origin)||!req.headers.get("Content-Type")?.startsWith("application/json"))return json({error:"request"},403);const raw=await req.text();if(raw.length>2048)return json({error:"size"},413);let d;try{d=JSON.parse(raw)}catch{return json({error:"json"},400)}if(!d||typeof d!=="object")return json({error:"fields"},400);const c=catalog.codes.find(x=>x.id===d.code);const role=d.role||"",purpose=d.purpose||"";if(!c||!catalog.countries.includes(d.country)||typeof role!=="string"||typeof purpose!=="string"||(role&&!Object.hasOwn(catalog.roles,role))||(purpose&&!Object.hasOwn(catalog.purposes,purpose))||typeof d.requestId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(d.requestId))return json({error:"fields"},400);
let file=await env.DOCUMENTS.get("approved/"+c.id+".pdf");
if(file&&file.customMetadata?.state!=="approved")file=null;
if(!file&&c.object){file=await env.DOCUMENTS.get(c.object);if(!file)return json({error:"not_ready"},503)}
if(!file&&!c.external)return json({error:"not_ready"},503);
const networkCountry=catalog.countries.includes(req.cf?.country)?req.cf.country:"";
await env.DB.prepare("INSERT OR IGNORE INTO download_requests (request_id, day, country, code, role, purpose, network_country) VALUES (?,date('now'),?,?,?,?,?)").bind(d.requestId,d.country,c.id,role,purpose,networkCountry).run();
if(file)return new Response(file.body,{headers:{...headers,...cors,"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+(c.filename||c.id+".pdf")+'"',"Content-Length":String(file.size)}});
return json({url:c.external})}
if(path==="/v1/stats"&&req.method==="GET"){if(!(await matches(req.headers.get("Authorization")?.replace(/^Bearer /,""),env.ADMIN_TOKEN)))return json({error:"unauthorized"},401);const p=new URL(req.url).searchParams,from=p.get("from")||"",to=p.get("to")||"",country=p.get("country")||"",code=p.get("code")||"";
const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
if((from&&!validDate(from))||(to&&!validDate(to))||(from&&to&&from>to)||(country&&!catalog.countries.includes(country))||(code&&!catalog.codes.some(c=>c.id===code)))return json({error:"invalid_filter"},400);
const clauses=[],args=[];for(const [value,condition] of [[from,"day >= ?"],[to,"day <= ?"],[country,"country = ?"],[code,"code = ?"]])if(value){clauses.push(condition);args.push(value)}
const where=clauses.length?" WHERE "+clauses.join(" AND "):"";
const stmt=q=>{const s=env.DB.prepare(q);return args.length?s.bind(...args):s};
const summary=await stmt("SELECT COUNT(*) AS total, COUNT(DISTINCT country) AS countries, COUNT(DISTINCT NULLIF(network_country,'')) AS networkCountries, COUNT(DISTINCT code) AS documents FROM download_requests"+where).first();
const group=async(col,order="count DESC, label")=>(await stmt("SELECT "+col+" AS label, COUNT(*) AS count FROM download_requests"+where+" GROUP BY 1 ORDER BY "+order).all()).results;
const [byCountry,byNetworkCountry,byCode,byMonth,byRole,byPurpose]=await Promise.all([group("country"),group("network_country"),group("code"),group("substr(day,1,7)","label"),group("role"),group("purpose")]);
return json({...summary,byCountry,byNetworkCountry,byCode,byMonth,byRole,byPurpose,filters:{from,to,country,code},catalog:{countries:catalog.countries,codes:catalog.codes.map(({id,title})=>({id,title})),roles:catalog.roles,purposes:catalog.purposes}})}

return json({error:"not_found"},404)}catch{return json({error:"unavailable"},503)}}};