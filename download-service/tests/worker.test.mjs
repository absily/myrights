import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

const catalog = JSON.parse(readFileSync(new URL('../src/catalog.json', import.meta.url), 'utf8'));
const frontend = JSON.parse(readFileSync(new URL('../../engineering-codes.json', import.meta.url), 'utf8'));
const source = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
const worker = (await import('data:text/javascript;base64,' + Buffer.from(source.replace('import catalog from "./catalog.json";', 'const catalog = '+JSON.stringify(catalog)+';')).toString('base64'))).default;
const origin='https://myrights.ly', token='a'.repeat(40);
function setup(pdf=true){
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('../migrations/0001_initial.sql', import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/0002_network_country.sql', import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/0003_site_announcement.sql', import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/0004_site_visitors.sql', import.meta.url),'utf8'));
 const drafts=new Map();const env={ADMIN_TOKEN:token,DB:{async batch(stmts){sql.exec("BEGIN");try{const out=[];for(const s of stmts){const result=await s._execute();out.push(result)}sql.exec("COMMIT");return out}catch(e){sql.exec("ROLLBACK");throw e}},prepare(query){const exec=(args)=>async()=>{const stmt=sql.prepare(query);return {success:true,results:/^SELECT\s/i.test(query)?stmt.all(...args):(stmt.run(...args),[])}};return {_execute:exec([]),bind(...args){return {_execute:exec(args),async run(){return sql.prepare(query).run(...args)},async first(){return sql.prepare(query).get(...args)},async all(){return {results:sql.prepare(query).all(...args)}}}},async first(){return sql.prepare(query).get()},async all(){return {results:sql.prepare(query).all()}}}}},DOCUMENTS:{async get(k){return (k.startsWith("drafts/")||k.startsWith("approved/"))?drafts.get(k)||null:pdf?{body:new Uint8Array([37,80,68,70]),size:4}:null},async head(k){return drafts.get(k)||null},async put(k,b,opt){const prior=drafts.get(k);if((!prior&&opt.onlyIf.etagMatches)||(prior&&opt.onlyIf.etagDoesNotMatch==="*")||(prior&&opt.onlyIf.etagMatches!==prior.etag))return null;const bytes=b instanceof Uint8Array?b:new Uint8Array(b);const h={body:bytes,size:bytes.length,customMetadata:opt.customMetadata,uploaded:new Date(),etag:randomUUID(),async arrayBuffer(){return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)}};drafts.set(k,h);return h},async delete(k){drafts.delete(k)}}};
 const call=(path,options={},cf)=>{const req=new Request('https://downloads.myrights.ly'+path,options);if(cf)Object.defineProperty(req,'cf',{value:cf});return worker.fetch(req,env)};
 const download=(body={},o=origin)=>call('/v1/download',{method:'POST',headers:{Origin:o,'Content-Type':'application/json'},body:JSON.stringify({code:'ludc-2025',country:'LY',requestId:randomUUID(),...body})});
 const stats=(key=token)=>call('/v1/stats',{headers:{Authorization:'Bearer '+key}});
 return {sql,env,call,download,stats};
}
test('front and back catalogs agree; 249 distinct regions',()=>{assert.deepEqual(frontend,catalog);assert.equal(new Set(catalog.countries).size,249)});
test('private PDF returned, request counted only once on retry',async()=>{const s=setup();const requestId=randomUUID();for(let i=0;i<2;i++){const r=await s.download({requestId});assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.equal(r.headers.get('cache-control'),'no-store');assert.equal((await r.arrayBuffer()).byteLength,4)}const d=await (await s.stats()).json();assert.equal(d.total,1);assert.equal(d.countries,1);assert.deepEqual(d.byCountry,[{label:'LY',count:1}]);s.sql.close()});
test('external reference recorded and returned from catalog',async()=>{const s=setup();const r=await s.download({code:'ada-2010',country:'US',role:'engineer',purpose:'design'});assert.equal(r.status,200);assert.equal((await r.json()).url,catalog.codes.find(c=>c.id==='ada-2010').external);const d=await (await s.stats()).json();assert.equal(d.total,1);assert.deepEqual(d.byRole,[{label:'engineer',count:1}]);s.sql.close()});
test('invalid inputs and origin do not enter database',async()=>{const s=setup();for(const body of [{country:'XX'},{code:'not-a-code'},{role:'<script>'},{purpose:'bogus'},{requestId:'bad'}])assert.equal((await s.download(body)).status,400);assert.equal((await s.download({},'https://example.org')).status,403);assert.equal((await (await s.stats()).json()).total,0);s.sql.close()});
test('missing PDF fails without false statistics',async()=>{const s=setup(false);assert.equal((await s.download()).status,503);assert.equal((await (await s.stats()).json()).total,0);s.sql.close()});
test('stats deny wrong, absent, and unconfigured admin secrets',async()=>{const s=setup();assert.equal((await s.stats('wrong')).status,401);assert.equal((await s.call('/v1/stats')).status,401);delete s.env.ADMIN_TOKEN;assert.equal((await s.stats()).status,401);s.sql.close()});
test('CORS preflight restricts origin and exposes no cached data',async()=>{const s=setup();const r=await s.call('/v1/download',{method:'OPTIONS',headers:{Origin:origin}});assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.equal(r.headers.get('cache-control'),'no-store');const bad=await s.call('/v1/download',{method:'OPTIONS',headers:{Origin:'https://example.org'}});assert.equal(bad.status,403);assert.equal(bad.headers.get('access-control-allow-origin'),null);s.sql.close()});

test('network country is distinct from declared country; ignores client-provided location',async()=>{const s=setup();const requestId=randomUUID();const r=await s.call('/v1/download',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-IPCountry':'DE'},body:JSON.stringify({code:'ludc-2025',country:'LY',network_country:'FR',requestId})},{country:'GB'});assert.equal(r.status,200);assert.equal((await s.download({network_country:'FR'})).status,200);const d=await(await s.stats()).json();assert.deepEqual(d.byCountry,[{label:'LY',count:2}]);assert.deepEqual(d.byNetworkCountry,[{label:'',count:1},{label:'GB',count:1}]);assert.deepEqual(s.sql.prepare('SELECT network_country FROM download_requests WHERE request_id=?').get(requestId).network_country,'GB');s.sql.close()});

test('authenticated filters apply to all aggregates and reject malformed values',async()=>{
 const s=setup();
 await s.download({country:'LY',code:'ludc-2025'});await s.download({country:'GB',code:'ada-2010'});
 s.sql.exec("UPDATE download_requests SET day='2025-01-15',network_country='DE' WHERE country='LY'; UPDATE download_requests SET day='2025-02-15',network_country='GB' WHERE country='GB'");
 const auth={headers:{Authorization:'Bearer '+token}};
 const r=await s.call('/v1/stats?from=2025-01-01&to=2025-01-31&country=LY&code=ludc-2025',auth);
 assert.equal(r.status,200);const d=await r.json();
 assert.equal(d.total,1);assert.equal(d.countries,1);assert.equal(d.documents,1);assert.equal(d.networkCountries,1);
 assert.deepEqual(d.byNetworkCountry,[{label:'DE',count:1}]);assert.deepEqual(d.byMonth,[{label:'2025-01',count:1}]);
 assert.equal(d.catalog.countries.length,249);
 for(const q of ['from=2025-02-30','from=2025-02-01&to=2025-01-01','country=XX','code=bad','from=2025-01-01%27'])assert.equal((await s.call('/v1/stats?'+q,auth)).status,400);
 assert.equal((await s.call('/v1/stats?from=2025-01-01')).status,401);s.sql.close();
});

test('private PDF drafts require authentication, reject invalid files and never become public downloads',async()=>{
 const s=setup(false),p='/v1/admin/documents/ludc-2025',auth={Authorization:'Bearer '+token},content={'Content-Type':'application/pdf',...auth};
 assert.equal((await s.call('/v1/admin/documents')).status,401);
 assert.equal((await s.call(p,{method:'PUT',headers:{'Content-Type':'application/pdf'},body:'%PDF-1.4\n%%EOF'})).status,401);
 assert.equal((await s.call(p,{method:'PUT',headers:content,body:'not a PDF'})).status,400);
 assert.equal((await s.call(p,{method:'PUT',headers:{...content,Origin:origin},body:'%PDF-1.4\n%%EOF'})).status,403);
 const up=await s.call(p,{method:'PUT',headers:content,body:'%PDF-1.4\n%%EOF'});assert.equal(up.status,201);
 const d=await up.json();assert.equal(d.document.status,'draft');assert.equal(d.document.sha256.length,64);
 assert.equal((await s.call(p,{method:'PUT',headers:content,body:'%PDF-1.4\n%%EOF'})).status,409);
 assert.equal((await s.call(p+'?replace=1',{method:'PUT',headers:content,body:'%PDF-1.5\n%%EOF'})).status,201);
 assert.equal((await s.call(p)).status,401);
 const file=await s.call(p,{headers:auth});assert.equal(file.status,200);assert.equal(file.headers.get('content-type'),'application/octet-stream');
 const list=await(await s.call('/v1/admin/documents',{headers:auth})).json();assert.equal(list.documents[0].status,'draft');
 assert.equal((await s.download()).status,503);assert.equal((await(await s.stats()).json()).total,0);s.sql.close();
});

test('explicit approval and withdrawal control public PDF delivery without releasing private drafts',async()=>{
 const s=setup(false),p='/v1/admin/documents/ludc-2025',auth={Authorization:'Bearer '+token},pdf='%PDF-1.4\n%%EOF';
 const up=await s.call(p,{method:'PUT',headers:{...auth,'Content-Type':'application/pdf'},body:pdf});
 const sha256=(await up.json()).document.sha256;
 const headers={...auth,'Content-Type':'application/json'};
 const request=(method,d)=>s.call(p+'/approval',{method,headers,body:JSON.stringify(d)});
 assert.equal((await request('POST',{sha256,verified:true,rights:false,evidence:'Source confirmation'})).status,400);
 assert.equal((await s.download()).status,503);
 assert.equal((await request('POST',{sha256,verified:true,rights:true,evidence:'Synthetic source confirmation'})).status,201);
 const r=await s.download();assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.equal(await r.text(),pdf);
 assert.equal((await request('DELETE',{sha256,confirm:false})).status,409);
 assert.equal((await request('DELETE',{sha256,confirm:true})).status,200);
 assert.equal((await s.download()).status,503);assert.equal((await s.call(p,{headers:auth})).status,200);
 s.sql.close();
});

test('specific review origins can retrieve approved documents only, without visitor statistics or admin access',async()=>{
 const s=setup(false),reviews=["https://myrights-review.3bdusalam.workers.dev","https://expert-spoon-pgv4x45vv375jq-8000.app.github.dev"],auth={Authorization:'Bearer '+token,'Content-Type':'application/pdf'};
 const path='/v1/admin/documents/ludc-2025',pdf='%PDF-1.4\n%%EOF';
 const draft=await s.call(path,{method:'PUT',headers:auth,body:pdf});assert.equal(draft.status,201);
 const sha256=(await draft.json()).document.sha256;
 for(const origin of reviews){
  const options=await s.call('/v1/download',{method:'OPTIONS',headers:{Origin:origin}});assert.equal(options.status,204);assert.equal(options.headers.get('access-control-allow-origin'),origin);
  const before=await s.download({},origin);assert.equal(before.status,200);assert.equal((await before.json()).url,catalog.codes[0].source);
  assert.equal((await s.call('/v1/stats',{headers:{Origin:origin}})).status,403);
  assert.equal((await s.call(path,{headers:{Origin:origin}})).status,403);
 }
 const approve=await s.call(path+'/approval',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sha256,verified:true,rights:true,evidence:'Synthetic source confirmation'})});assert.equal(approve.status,201);
 for(const origin of reviews){const r=await s.download({},origin);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.equal(await r.text(),pdf)}
 assert.equal((await(await s.stats()).json()).total,0);
 assert.equal((await s.download()).status,200);assert.equal((await(await s.stats()).json()).total,1);
 s.sql.close();
});

test('authenticated reset archives all requests atomically and repeat ID preserves new requests',async()=>{
 const s=setup(),path='/v1/admin/stats/reset',resetId=randomUUID(),auth={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 const body=JSON.stringify({confirm:'RESET_DOWNLOAD_STATISTICS',resetId});
 await s.download();await s.download({code:'ada-2010',country:'US'});
 assert.equal((await s.call(path,{method:'POST',headers:{'Content-Type':'application/json'},body})).status,401);
 assert.equal((await s.call(path,{method:'POST',headers:{...auth,Origin:origin},body})).status,403);
 assert.equal((await s.call(path,{method:'POST',headers:auth,body:'{}'})).status,400);
 assert.equal((await(await s.stats()).json()).total,2);
 const r=await s.call(path,{method:'POST',headers:auth,body});assert.equal(r.status,200);const d=await r.json();assert.equal(d.archived,2);assert.equal(d.total,0);
 assert.equal(s.sql.prepare('SELECT COUNT(*) n FROM download_requests_archive').get().n,2);
 await s.download();
 const retry=await s.call(path,{method:'POST',headers:auth,body});assert.equal(retry.status,200);assert.equal((await retry.json()).total,1);
 assert.equal((await(await s.stats()).json()).total,1);
 assert.equal(s.sql.prepare('SELECT COUNT(*) n FROM download_requests_archive').get().n,2);s.sql.close();
});

test('announcement defaults hidden, editor authenticated, safe config, public visibility and hiding',async()=>{
 const s=setup(),a='/v1/admin/announcement',p='/v1/site/announcement',auth={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 assert.deepEqual(await(await s.call(p)).json(),{enabled:false});
 assert.equal((await s.call(a)).status,401);
 const draft=await(await s.call(a,{headers:auth})).json();assert.equal(draft.enabled,false);assert.ok(draft.text);
 const d={enabled:true,kind:'update',text:'تحديث المنصة',linkLabel:'اتصل بنا',linkUrl:'/contact.html',imageUrl:'',imageAlt:''};
 const save=(value,headers=auth)=>s.call(a,{method:'POST',headers,body:JSON.stringify(value)});
 assert.equal((await save(d,{'Content-Type':'application/json'})).status,401);
 for(const bad of [{...d,linkUrl:'javascript:alert(1)'},{...d,linkUrl:'//example.com'},{...d,imageUrl:'https://evil.test/a.png',imageAlt:'صورة'},{...d,text:''}])assert.equal((await save(bad)).status,400);
 assert.equal((await save(d)).status,200);
 assert.deepEqual(await(await s.call(p,{headers:{Origin:origin}})).json(),d);
 const rev=await s.call(p,{headers:{Origin:'https://myrights-review.3bdusalam.workers.dev'}});assert.equal(rev.status,200);assert.equal(rev.headers.get('access-control-allow-origin'),'https://myrights-review.3bdusalam.workers.dev');
 assert.equal((await save({...d,enabled:false})).status,200);
 assert.deepEqual(await(await s.call(p)).json(),{enabled:false});
 assert.equal((await(await s.call(a,{headers:auth})).json()).text,d.text);
 assert.equal((await(await s.stats()).json()).total,0);s.sql.close()
});

test('site audience counts one browser per day, reports network countries and protects aggregates',async()=>{
 const s=setup(), today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Tripoli",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()), id=randomUUID();
 const record=(body,country,site=origin)=>s.call('/v1/site/visit',{method:'POST',headers:{Origin:site,'Content-Type':'text/plain'},body},{country});
 assert.equal((await record(today+' '+id,'LY')).status,204);
 assert.equal((await record(today+' '+id.toUpperCase(),'FR')).status,204);
 assert.equal((await record(today+' '+randomUUID(),'DE')).status,204);
 assert.equal((await record(today+' '+randomUUID(),'XX')).status,204);
 assert.equal((await record(today+' invalid','FR')).status,400);
 assert.equal((await record(today+' '+randomUUID(),'FR','https://unrelated.example')).status,403);
 s.sql.prepare("INSERT INTO site_daily_visitors VALUES (date(?,'-2 days'),?,?)").run(today,id,'LY');
 const endpoint='/v1/admin/visitors', auth={headers:{Authorization:'Bearer '+token}};
 assert.equal((await s.call(endpoint)).status,401);
 const data=await (await s.call(endpoint+'?period=today',auth)).json();
 assert.equal(data.total,3);
 assert.equal(data.countries,2);
 assert.deepEqual(data.byCountry,[{label:'',count:1},{label:'DE',count:1},{label:'LY',count:1}]);
 const week=await (await s.call(endpoint+'?period=week',auth)).json();
 assert.equal(week.total,4);
 assert.deepEqual(week.byCountry[0],{label:'LY',count:2});
 assert.equal((await s.call(endpoint+'?period=all',auth)).status,400);
 assert.equal((await (await s.stats()).json()).total,0);
 s.sql.close()
});
