import catalog from "./catalog.json";
const allowed=new Set(["https://myrights.ly","https://www.myrights.ly"]);
const reviewOrigins=new Set(["https://myrights-review.3bdusalam.workers.dev","https://expert-spoon-pgv4x45vv375jq-8000.app.github.dev"]);
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
function respond(body,status=200,extra={}){return new Response(JSON.stringify(body),{status,headers:{...headers,"Content-Type":"application/json; charset=utf-8",...extra}})}
async function matches(a,b){if(!a||!b||b.length<32)return false;const enc=new TextEncoder(),h=async s=>new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s)));const x=await h(a),y=await h(b);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0}

const PART=16*1024*1024, MAXPART=64*1024*1024, MAXPARTS=10000;
const hex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,"0")).join("");
const validUuid=s=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const blobKeyOk=(id,k)=>typeof k==="string"&&k.startsWith("uploads/"+id+"/")&&validUuid(k.slice(("uploads/"+id+"/").length,-4))&&k.endsWith(".pdf");
const readFile=async(bucket,id,key)=>{
 const f=await bucket.get(key);if(!f)return null;
 const ptr=f.customMetadata?.blobKey;if(!ptr)return f;
 if(!blobKeyOk(id,ptr))throw Error("invalid pointer");
 const blob=await bucket.get(ptr);if(!blob||blob.etag!==f.customMetadata.blobEtag||String(blob.size)!==f.customMetadata.blobSize)throw Error("missing blob");
 return {body:blob.body,size:blob.size,customMetadata:f.customMetadata,arrayBuffer:()=>blob.arrayBuffer()};
};
const fileSize=h=>h?.customMetadata?.blobSize?Number(h.customMetadata.blobSize):h?.size??0;
async function digestPdf(file){
 if(crypto.DigestStream){const stream=new crypto.DigestStream("SHA-256");let size=0,first=new Uint8Array(),tail=new Uint8Array();
 const inspect=new TransformStream({transform(chunk,ctl){size+=chunk.byteLength;if(first.length<5){const n=new Uint8Array(Math.min(5,first.length+chunk.length));n.set(first);n.set(chunk.subarray(0,n.length-first.length),first.length);first=n}const take=chunk.subarray(Math.max(0,chunk.length-2048)),keep=tail.subarray(Math.max(0,tail.length+take.length-2048));const t=new Uint8Array(keep.length+take.length);t.set(keep);t.set(take,keep.length);tail=t;ctl.enqueue(chunk)}});
 await file.body.pipeThrough(inspect).pipeTo(stream);
 if(size!==file.size||size<12||new TextDecoder().decode(first)!=="%PDF-"||!new TextDecoder().decode(tail).includes("%%EOF"))return null;
 return hex(await stream.digest)
 }
 // Node unit tests only; production uses the streaming Cloudflare API.
 const bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length<12||new TextDecoder().decode(bytes.subarray(0,5))!=="%PDF-"||!new TextDecoder().decode(bytes.subarray(-2048)).includes("%%EOF"))return null;
 return hex(await crypto.subtle.digest("SHA-256",bytes));
}

const announcementDefault={"enabled":false,"kind":"update","text":"منصة حقوقي مفتوحة الآن بنسختها التجريبية العامة — نواصل إضافة المحتوى وتحديث الأدوات وتحسين التجربة أولًا بأول.","linkLabel":"أرسل ملاحظة","linkUrl":"/contact.html","imageUrl":"","imageAlt":""};
function announcementConfig(d){
 if(!d||typeof d!=="object"||typeof d.enabled!=="boolean"||!["update","notice","important"].includes(d.kind))return null;
 for(const [k,max] of Object.entries({text:360,linkLabel:40,linkUrl:1000,imageUrl:1000,imageAlt:160}))if(typeof d[k]!=="string"||d[k].length>max)return null;
 const c={enabled:d.enabled,kind:d.kind,text:d.text.trim(),linkLabel:d.linkLabel.trim(),linkUrl:d.linkUrl.trim(),imageUrl:d.imageUrl.trim(),imageAlt:d.imageAlt.trim()};
 if(c.enabled&&!c.text||!!c.linkLabel!==!!c.linkUrl||!!c.imageUrl!==!!c.imageAlt)return null;
 if(c.linkUrl){try{if(c.linkUrl.startsWith("/")&&!c.linkUrl.startsWith("//")&&!c.linkUrl.includes("\\")){const u=new URL(c.linkUrl,"https://myrights.ly");if(u.origin!=="https://myrights.ly")return null}else{const u=new URL(c.linkUrl);if(u.protocol!=="https:"||u.username||u.password)return null}}catch{return null}}
 if(c.imageUrl){try{const u=new URL(c.imageUrl);if(u.protocol!=="https:"||u.username||u.password||!["blogger.googleusercontent.com","myrights.ly","www.myrights.ly"].includes(u.hostname))return null}catch{return null}}
 return c
}
export default {async fetch(req,env){const origin=req.headers.get("Origin")||"",path=new URL(req.url).pathname;const reviewDownload=reviewOrigins.has(origin)&&(path==="/v1/download"||path==="/v1/site/announcement");const cors=(allowed.has(origin)||reviewDownload)?{"Access-Control-Allow-Origin":origin,"Vary":"Origin","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET, POST, OPTIONS"}:{};const json=(b,s=200)=>respond(b,s,cors);if(origin&&!allowed.has(origin)&&!reviewDownload)return json({error:"origin"},403);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{...headers,...cors}});try{
if(path==="/v1/site/announcement"||path==="/v1/admin/announcement"){
 const admin=path==="/v1/admin/announcement";
 if(admin){
  if(origin&&origin!==new URL(req.url).origin)return json({error:"origin"},403);
  if(!(await matches(req.headers.get("Authorization")?.replace(/^Bearer /,""),env.ADMIN_TOKEN)))return json({error:"unauthorized"},401);
 }
 if(req.method==="GET"){
  const row=await env.DB.prepare("SELECT config,updated_at FROM site_announcement WHERE id=1").first();
  const config=row?announcementConfig(JSON.parse(row.config)):announcementDefault;
  if(!config)return json({error:"unavailable"},503);
  return json(admin?{...config,updatedAt:row?.updated_at||""}:config.enabled?config:{enabled:false});
 }
 if(!admin||req.method!=="POST")return json({error:"method"},405);
 if(req.headers.get("Content-Type")!=="application/json")return json({error:"file_type"},415);
 if(!req.body||Number(req.headers.get("Content-Length")||0)>8192)return json({error:"size"},413);
 const reader=req.body.getReader();let size=0,parts=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return json({error:"size"},413)}parts.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let pos=0;for(const part of parts){bytes.set(part,pos);pos+=part.byteLength}
 let d;try{d=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:"json"},400)}
 const config=announcementConfig(d);if(!config)return json({error:"fields"},400);
 const updatedAt=new Date().toISOString();
 await env.DB.prepare("INSERT INTO site_announcement(id,config,updated_at) VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET config=excluded.config,updated_at=excluded.updated_at").bind(JSON.stringify(config),updatedAt).run();
 return json({...config,updatedAt});
}
if(path==="/v1/admin/documents"||path.startsWith("/v1/admin/documents/")){
 if(origin&&origin!==new URL(req.url).origin)return json({error:"origin"},403);
 if(!(await matches(req.headers.get("Authorization")?.replace(/^Bearer /,""),env.ADMIN_TOKEN)))return json({error:"unauthorized"},401);
 const draftKey=id=>"drafts/"+id+".pdf",approvedKey=id=>"approved/"+id+".pdf";
 const describe=(c,h,a)=>({id:c.id,title:c.title,source:c.source,status:h?"draft":"not_uploaded",size:fileSize(h),sha256:h?.customMetadata?.sha256??"",uploaded:h?.uploaded??null,approved:a?.customMetadata?.state==="approved"?{sha256:a.customMetadata.sha256,approvedAt:a.customMetadata.approvedAt,size:fileSize(a)}:null});
 if(path==="/v1/admin/documents"&&req.method==="GET"){
   const docs=await Promise.all(catalog.codes.map(async c=>describe(c,await env.DOCUMENTS.head(draftKey(c.id)),await env.DOCUMENTS.head(approvedKey(c.id)))));
   return json({documents:docs,maxBytes:MAXPART*MAXPARTS, multipart:true, partBytes:PART, maxPartBytes:MAXPART, maxParts:MAXPARTS,note:"Private drafts are never served to visitors"});
 }
 const suffix=path.slice("/v1/admin/documents/".length),partsPath=suffix.split("/"),id=partsPath[0],action=partsPath[1]||"",c=catalog.codes.find(c=>c.id===id);
 if(partsPath.length>2||(action&&!["approval","multipart"].includes(action)))return json({error:"not_found"},404);
 if(!c)return json({error:"not_found"},404);
 const object=draftKey(id);

 if(action==="multipart"){
   const url=new URL(req.url),phase=url.searchParams.get("phase"),sessionId=url.searchParams.get("session");
   const bucket=env.DOCUMENTS;
   if(phase==="start"&&req.method==="POST"){
     if(req.headers.get("Content-Type")!=="application/json"||Number(req.headers.get("Content-Length")||0)>2048)return json({error:"fields"},400);
     let d;try{const raw=await req.text();if(raw.length>2048)return json({error:"size"},413);d=JSON.parse(raw)}catch{return json({error:"json"},400)}
     if(!Number.isSafeInteger(d?.size)||d.size<12||d.size>MAXPART*MAXPARTS)return json({error:"size"},413);
     const partSize=Math.max(PART,Math.ceil(d.size/MAXPARTS/1048576)*1048576),count=Math.ceil(d.size/partSize);
     const before=await bucket.head(object);if(before&&d.replace!==true)return json({error:"exists"},409);
     const uuid=crypto.randomUUID(),key="uploads/"+id+"/"+uuid+".pdf",sk="upload-sessions/"+id+"/"+uuid+".json";
     const upload=await bucket.createMultipartUpload(key,{httpMetadata:{contentType:"application/pdf"},customMetadata:{state:"private_blob"}});
     try{await bucket.put(sk,JSON.stringify({uploadId:upload.uploadId,key,size:d.size,partSize,count,previous:before?.etag||"",expires:Date.now()+24*3600*1000}))}catch(e){await upload.abort();throw e}
     return json({session:uuid,partSize,count},201);
   }
   if(!validUuid(sessionId))return json({error:"fields"},400);
   const sk="upload-sessions/"+id+"/"+sessionId+".json",record=await bucket.get(sk);
   if(!record)return json({error:"session"},404);
   const s=JSON.parse(await record.text());
   if(!blobKeyOk(id,s.key)||s.key!=="uploads/"+id+"/"+sessionId+".pdf")return json({error:"session"},400);
   const upload=bucket.resumeMultipartUpload(s.key,s.uploadId);
   if(phase==="abort"&&req.method==="DELETE"){try{await upload.abort()}catch{}const h=await bucket.head(object),a=await bucket.head(approvedKey(id));if(h?.customMetadata?.blobKey!==s.key&&a?.customMetadata?.blobKey!==s.key)await bucket.delete(s.key);await bucket.delete(sk);return json({status:"aborted"})}
   if(Date.now()>s.expires)return json({error:"session_expired"},410);
   if(phase==="part"&&req.method==="PUT"){
     const n=Number(url.searchParams.get("part")),expected=n===s.count?s.size-s.partSize*(n-1):s.partSize;
     if(!Number.isInteger(n)||n<1||n>s.count||Number(req.headers.get("Content-Length"))!==expected||!req.body)return json({error:"part_size"},400);
     // Workers receives each slice as a fixed-length request; no whole-file buffering.
     return json(await upload.uploadPart(n,req.body));
   }
   if(phase==="complete"&&req.method==="POST"){
     if(req.headers.get("Content-Type")!=="application/json"||Number(req.headers.get("Content-Length")||0)>1500000)return json({error:"fields"},400);
     let parts;try{const raw=await req.text();if(raw.length>1500000)return json({error:"size"},413);parts=JSON.parse(raw).parts}catch{return json({error:"json"},400)}
     if(!Array.isArray(parts)||parts.length!==s.count||parts.some((p,i)=>p.partNumber!==i+1||typeof p.etag!=="string"||p.etag.length>128))return json({error:"parts"},400);
     const before=await bucket.head(object);if((before?.etag||"")!==s.previous)return json({error:"conflict"},409);
     let finished=await bucket.head(s.key);
     if(!finished)finished=await upload.complete(parts);
     try{
       if(finished.size!==s.size)throw Error("size");
       const f=await bucket.get(s.key),sha256=await digestPdf(f);
       if(!sha256){await bucket.delete(s.key);await bucket.delete(sk);return json({error:"invalid_pdf"},400)}
       const result=await bucket.put(object,JSON.stringify({key:s.key,sha256}),{customMetadata:{state:"unverified_private_draft",sha256,blobKey:s.key,blobEtag:finished.etag,blobSize:String(finished.size)},onlyIf:before?{etagMatches:before.etag}:{etagDoesNotMatch:"*"}});
       if(!result){await bucket.delete(s.key);await bucket.delete(sk);return json({error:"conflict"},409)}
       await bucket.delete(sk);
       return json({document:describe(c,result)},201);
     }catch(e){throw e}
   }
   return json({error:"method"},405);
 }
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
   const ptr=draft.customMetadata?.blobKey;
   let bytes,actualSha,extra={};
   if(ptr){
     if(!blobKeyOk(id,ptr))return json({error:"conflict"},409);
     const h=await env.DOCUMENTS.head(ptr);
     if(!h||h.etag!==draft.customMetadata.blobEtag||String(h.size)!==draft.customMetadata.blobSize)return json({error:"conflict"},409);
     actualSha=draft.customMetadata.sha256;bytes=JSON.stringify({key:ptr,sha256:actualSha});extra={blobKey:ptr,blobEtag:h.etag,blobSize:String(h.size)};
   }else{bytes=await draft.arrayBuffer();actualSha=hex(await crypto.subtle.digest("SHA-256",bytes));}
   if(actualSha!==d.sha256)return json({error:"conflict"},409);
   const approved=await env.DOCUMENTS.put(approvedKey(id),bytes,{httpMetadata:{contentType:"application/pdf"},customMetadata:{...extra,sha256:actualSha,state:"approved",approvedAt:new Date().toISOString(),evidence:d.evidence.trim()},onlyIf:previous?{etagMatches:previous.etag}:{etagDoesNotMatch:"*"}});
   if(!approved)return json({error:"conflict"},409);
   return json({status:"approved",sha256:actualSha},201);
 }
 if(req.method==="GET"){
   const f=await readFile(env.DOCUMENTS,id,object);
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
const visitorDay=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Tripoli",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
if(path==="/v1/site/visit"&&req.method==="POST"){
 if(!allowed.has(origin)||!req.headers.get("Content-Type")?.startsWith("text/plain"))return json({error:"request"},403);
 if(Number(req.headers.get("Content-Length"))>128)return json({error:"size"},413);
 const raw=await req.text();
 if(raw.length>128)return json({error:"size"},413);
 const [day,id,...extra]=raw.split(" ");
 if(extra.length||day!==visitorDay()||!validUuid(id))return json({error:"invalid_visit"},400);
 const country=catalog.countries.includes(req.cf?.country)?req.cf.country:"";
 await env.DB.prepare("INSERT OR IGNORE INTO site_daily_visitors (day, visitor_id, country) VALUES (?,?,?)").bind(day,id.toLowerCase(),country).run();
 return new Response(null,{status:204,headers:{...headers,...cors}})
}
if(path==="/v1/admin/visitors"&&req.method==="GET"){
 if(!(await matches(req.headers.get("Authorization")?.replace(/^Bearer /,""),env.ADMIN_TOKEN)))return json({error:"unauthorized"},401);
 const days=({today:1,week:7,month:30})[new URL(req.url).searchParams.get("period")||"week"];
 if(!Number.isInteger(days))return json({error:"invalid_period"},400);
 const today=visitorDay(),start=new Date(Date.parse(today+"T00:00:00Z")-(days-1)*86400000).toISOString().slice(0,10);
 const {results:byCountry}=await env.DB.prepare("SELECT country AS label, COUNT(*) AS count FROM site_daily_visitors WHERE day BETWEEN ? AND ? GROUP BY country ORDER BY count DESC, country").bind(start,today).all();
 return json({from:start,to:today,total:byCountry.reduce((sum,row)=>sum+row.count,0),countries:byCountry.filter(row=>row.label).length,byCountry})
}
if(path==="/v1/download"&&req.method==="POST"){if((!allowed.has(origin)&&!reviewDownload)||!req.headers.get("Content-Type")?.startsWith("application/json"))return json({error:"request"},403);const raw=await req.text();if(raw.length>2048)return json({error:"size"},413);let d;try{d=JSON.parse(raw)}catch{return json({error:"json"},400)}if(!d||typeof d!=="object")return json({error:"fields"},400);const c=catalog.codes.find(x=>x.id===d.code);const role=d.role||"",purpose=d.purpose||"";if(!c||!catalog.countries.includes(d.country)||typeof role!=="string"||typeof purpose!=="string"||(role&&!Object.hasOwn(catalog.roles,role))||(purpose&&!Object.hasOwn(catalog.purposes,purpose))||typeof d.requestId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(d.requestId))return json({error:"fields"},400);
let file=await readFile(env.DOCUMENTS,c.id,"approved/"+c.id+".pdf");
if(file&&file.customMetadata?.state!=="approved")file=null;
if(!file&&c.object&&!reviewDownload){file=await env.DOCUMENTS.get(c.object);if(!file)return json({error:"not_ready"},503)}
if(!file&&!(c.external|| (reviewDownload&&c.source)))return json({error:"not_ready"},503);
const networkCountry=catalog.countries.includes(req.cf?.country)?req.cf.country:"";
if(!reviewDownload)await env.DB.prepare("INSERT OR IGNORE INTO download_requests (request_id, day, country, code, role, purpose, network_country) VALUES (?,date('now'),?,?,?,?,?)").bind(d.requestId,d.country,c.id,role,purpose,networkCountry).run();
if(file)return new Response(file.body,{headers:{...headers,...cors,"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+(c.filename||c.id+".pdf")+'"',"Content-Length":String(file.size)}});
return json({url:c.external||c.source})}
if(path==="/v1/admin/stats/reset"&&req.method==="POST"){
 if(origin&&origin!==new URL(req.url).origin)return json({error:"origin"},403);
 if(!(await matches(req.headers.get("Authorization")?.replace(/^Bearer /,""),env.ADMIN_TOKEN)))return json({error:"unauthorized"},401);
 if(req.headers.get("Content-Type")!=="application/json")return json({error:"file_type"},415);
 if(Number(req.headers.get("Content-Length")||0)>1024)return json({error:"size"},413);
 if(!req.body)return json({error:"confirmation"},400);
 const reader=req.body.getReader();let size=0;const parts=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024){await reader.cancel();return json({error:"size"},413)}parts.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let pos=0;for(const p of parts){bytes.set(p,pos);pos+=p.byteLength}
 let d;try{d=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:"json"},400)}
 if(d?.confirm!=="RESET_DOWNLOAD_STATISTICS"||!validUuid(d.resetId))return json({error:"confirmation"},400);
 // All archive, delete and audit statements run in one atomic D1 batch.
 // Retrying a completed reset ID cannot delete requests received after it.
 const db=env.DB,id=d.resetId;
 const results=await db.batch([
   db.prepare("CREATE TABLE IF NOT EXISTS download_reset_events (reset_id TEXT PRIMARY KEY, archived_at TEXT NOT NULL, archived_count INTEGER NOT NULL)"),
   db.prepare("CREATE TABLE IF NOT EXISTS download_requests_archive (reset_id TEXT NOT NULL, request_id TEXT NOT NULL, day TEXT NOT NULL, country TEXT NOT NULL, code TEXT NOT NULL, role TEXT NOT NULL, purpose TEXT NOT NULL, network_country TEXT NOT NULL, PRIMARY KEY(reset_id,request_id))"),
   db.prepare("INSERT INTO download_requests_archive (reset_id,request_id,day,country,code,role,purpose,network_country) SELECT ?,request_id,day,country,code,role,purpose,network_country FROM download_requests WHERE NOT EXISTS (SELECT 1 FROM download_reset_events WHERE reset_id=?)").bind(id,id),
   db.prepare("DELETE FROM download_requests WHERE NOT EXISTS (SELECT 1 FROM download_reset_events WHERE reset_id=?) AND request_id IN (SELECT request_id FROM download_requests_archive WHERE reset_id=?)").bind(id,id),
   db.prepare("INSERT OR IGNORE INTO download_reset_events (reset_id,archived_at,archived_count) SELECT ?,datetime('now'),COUNT(*) FROM download_requests_archive WHERE reset_id=?").bind(id,id),
   db.prepare("SELECT reset_id,archived_at,archived_count FROM download_reset_events WHERE reset_id=?").bind(id),
   db.prepare("SELECT COUNT(*) AS total FROM download_requests")
 ]);
 if(!results.every(r=>r.success)||!results[5]?.results?.[0])return json({error:"unavailable"},503);
 return json({status:"reset",resetId:id,archived:results[5].results[0].archived_count,archivedAt:results[5].results[0].archived_at,total:results[6].results[0].total});
}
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