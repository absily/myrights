import os, re, json, secrets, time, uuid, urllib.request as u, urllib.error as ue
from pathlib import Path
class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
opener=u.build_opener(NoRedirect)
account=os.environ['CF_ACCOUNT_ID']
if not re.fullmatch('[0-9a-fA-F]{32}',account): raise SystemExit('Invalid account ID')
base='https://api.cloudflare.com/client/v4/accounts/'+account
host='https://myrights-downloads.3bdusalam.workers.dev'
worker='myrights-downloads'
revision=os.environ['GITHUB_SHA']
assert re.fullmatch('[0-9a-f]{40}',revision)
bucket='myrights-documents'
def request(url,method='GET',data=None,headers=None):
    hdr={'User-Agent':'MyRights-Deployment/1.0',**(headers or {})}
    try:
        with opener.open(u.Request(url,data=data,headers=hdr,method=method),timeout=25) as r: return r.status,r.headers,r.read()
    except ue.HTTPError as e: return e.code,e.headers,e.read()
def cf(path,method='GET',body=None,ctype='application/json'):
    if body is not None and not isinstance(body,bytes): body=json.dumps(body).encode()
    status,_,raw=request(base+path,method,body,{'Authorization':'Bearer '+os.environ['CF_API_TOKEN'],'Content-Type':ctype})
    try: d=json.loads(raw)
    except Exception: d={}
    if not (200<=status<300 and d.get('success') is True):
        codes=[x.get('code') for x in d.get('errors',[]) if isinstance(x,dict)]
        raise RuntimeError(method+' '+re.sub(r'[0-9a-f-]{32,36}','[id]',path)+' HTTP '+str(status)+' codes '+str(codes))
    return d.get('result')
sd=cf('/workers/subdomain').get('subdomain','')
assert host=='https://'+worker+'.'+sd+'.workers.dev'
scripts=cf('/workers/scripts')
assert any(x.get('id')==worker or x.get('name')==worker for x in scripts)
dbs=[x for x in cf('/d1/database?name='+worker) if x.get('name')==worker]
assert len(dbs)==1
db=dbs[0]['uuid']
assert re.fullmatch('[0-9a-f-]{36}',db)
assert any(x.get('name')==bucket for x in cf('/r2/buckets')['buckets'])
assert cf('/workers/scripts/'+worker+'/secrets/ADMIN_TOKEN').get('type')=='secret_text'
def sql(query,params=None):
    result=cf('/d1/database/'+db+'/query','POST',{'sql':query,**({'params':params} if params else {})})
    assert isinstance(result,list) and all(x.get('success') for x in result)
    return result[0].get('results',[])
cols={x['name'] for x in sql('PRAGMA table_info(download_requests)')}
assert {'request_id','day','country','code','role','purpose','network_country'}<=cols
sql(Path('download-service/migrations/0003_site_announcement.sql').read_text())
sql(Path('download-service/migrations/0004_site_visitors.sql').read_text())
print('Existing dedicated resources and encrypted binding verified')
catalog=json.loads(Path('download-service/src/catalog.json').read_text())
for c in catalog['codes']:
    if c['id']=='ludc-2025': c.pop('object',None)
source=Path('download-service/src/index.js').read_text()
assert 'import catalog from "./catalog.json";' in source and 'export default {' in source
source=source.replace('import catalog from "./catalog.json";','const catalog='+json.dumps(catalog,ensure_ascii=True)+';',1).replace('export default {','const actual = {',1)
source=source.replace('const allowed=new Set([','const allowed=new Set(['+json.dumps(host)+',',1)
assert 'const headers={' in source
source=source.replace('const headers={','const headers={"X-MyRights-Revision":'+json.dumps(revision)+',',1)
html=Path('admin/dashboard.html').read_text()
html=html.replace('href="./admin.css"','href="/admin/admin.css"').replace('href="../engineering-codes.html">← المكتبة الهندسية','href="https://myrights.ly/">← منصة حقوقي').replace('src="./admin.js"','src="/admin/admin.js"')
js=Path('admin/admin.js').read_text().replace('api="'+host+'"','api=location.origin')
assert 'api=location.origin' in js
source+='\nconst ADMIN_HTML='+json.dumps(html,ensure_ascii=True)+';\nconst ADMIN_JS='+json.dumps(js,ensure_ascii=True)+';\nconst ADMIN_CSS='+json.dumps(Path('admin/admin.css').read_text(),ensure_ascii=True)+';\n'+Path('download-service/src/production-wrapper.js').read_text()
metadata={'main_module':'worker.mjs','compatibility_date':'2025-08-01','observability':{'enabled':False},'keep_bindings':['secret_text'],'bindings':[{'type':'d1','name':'DB','id':db},{'type':'r2_bucket','name':'DOCUMENTS','bucket_name':bucket},{'type':'ratelimit','name':'CLIENT_LIMIT','namespace_id':'1836402911','simple':{'limit':20,'period':60}},{'type':'ratelimit','name':'GLOBAL_LIMIT','namespace_id':'1836402912','simple':{'limit':120,'period':60}}]}
boundary='myrights'+secrets.token_hex(12)
parts=[]
for field,filename,mime,value in [('metadata',None,'application/json',json.dumps(metadata).encode()),('worker.mjs','worker.mjs','application/javascript+module',source.encode())]:
    disp='Content-Disposition: form-data; name="'+field+'"'+('; filename="'+filename+'"' if filename else '')
    parts.append(('--'+boundary+'\r\n'+disp+'\r\nContent-Type: '+mime+'\r\n\r\n').encode()+value+b'\r\n')
cf('/workers/scripts/'+worker,'PUT',b''.join(parts)+('--'+boundary+'--\r\n').encode(),'multipart/form-data; boundary='+boundary)
assert cf('/workers/scripts/'+worker+'/secrets/ADMIN_TOKEN').get('type')=='secret_text'
print('Worker deployed and existing admin binding preserved')
def live(path,method='GET',data=None,headers=None):
    for attempt in range(10):
        status,h,body=request(host+path,method,data,headers)
        if h.get('X-MyRights-Revision')==revision:
            return status,h,body
        if method not in ('GET','HEAD'):
            raise RuntimeError('Version not confirmed for write: HTTP '+str(status))
        print('Awaiting current revision:',path.split('?')[0],'HTTP',status,flush=True)
        time.sleep(3)
    raise RuntimeError('Current revision not verified: '+path)
status,_,body=live('/healthz')
assert status==200 and json.loads(body).get('status')=='reference-service-ready'
status,h,raw=live('/admin/')
assert status==200 and b'id="announcement-form"' in raw and b'id="token"' in raw and 'frame-ancestors' in h.get('Content-Security-Policy','')
assert live('/admin/admin.js')[0]==200 and live('/admin/admin.css')[0]==200
assert live('/v1/stats')[0]==401
assert live('/v1/admin/visitors')[0]==401
assert live('/v1/site/visit','POST',b'invalid',{'Origin':'https://myrights.ly','Content-Type':'text/plain'})[0]==400
assert live('/v1/admin/stats/reset','POST',b'{}',{'Content-Type':'application/json'})[0]==401
assert live('/v1/stats',headers={'Authorization':'Bearer wrong'})[0]==401
assert live('/v1/admin/documents')[0]==401
status,_,raw=live('/v1/admin/documents/ludc-2025')
assert status==401, 'Draft denial HTTP '+str(status)
assert live('/v1/admin/documents/ludc-2025/approval','POST',b'{}',{'Content-Type':'application/json'})[0]==401
assert live('/v1/admin/documents/ludc-2025','PUT',b'%PDF-1.4\\n%%EOF',{'Content-Type':'application/pdf'})[0]==401
admin_headers={'Authorization':'Bearer '+os.environ['MYRIGHTS_ADMIN_TOKEN']}
status,_,raw=live('/v1/admin/visitors?period=week',headers=admin_headers)
visitors=json.loads(raw)
assert status==200 and visitors['total']==sum(row['count'] for row in visitors['byCountry'])
print('Visitor country report is available only to authenticated administrators')
assert live('/v1/admin/stats/reset','POST',b'{}',{**admin_headers,'Content-Type':'application/json'})[0]==400
print('Reset endpoint authentication and confirmation guard verified; production counters not reset')
assert live('/v1/admin/announcement')[0]==401
assert live('/v1/admin/announcement','POST',b'{}',{'Content-Type':'application/json'})[0]==401
assert live('/v1/admin/announcement','POST',b'{}',{**admin_headers,'Content-Type':'application/json'})[0]==400
status,_,raw=live('/v1/admin/announcement',headers=admin_headers)
assert status==200 and isinstance(json.loads(raw)['enabled'],bool)
config=json.loads(raw)
for site in ['https://myrights.ly','https://myrights-review.3bdusalam.workers.dev']:
    status,h,raw=live('/v1/site/announcement',headers={'Origin':site})
    assert status==200 and h.get('Access-Control-Allow-Origin')==site
    public=json.loads(raw)
    assert public['enabled']==config['enabled']
    if not config['enabled']: assert public=={'enabled':False}
print('Announcement public read, private editor and default-off privacy verified; no announcement published by deployment')
status,_,raw=live('/v1/admin/documents',headers=admin_headers)
assert status==200 and len(json.loads(raw)['documents'])==len(catalog['codes'])
admin_docs={d['id']:d for d in json.loads(raw)['documents']}
assert live('/v1/stats?country=LY&code=ludc-2025',headers=admin_headers)[0]==200
print('Production authenticated documents, filters and unauthorized rejection: OK')
for review_origin in ["https://myrights-review.3bdusalam.workers.dev","https://expert-spoon-pgv4x45vv375jq-8000.app.github.dev"]:
    status,h,_=live('/v1/download','OPTIONS',headers={'Origin':review_origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'})
    assert status==204 and h.get('Access-Control-Allow-Origin')==review_origin
    test_id=str(uuid.uuid4())
    try:
        status,h,raw=live('/v1/download','POST',json.dumps({'code':'ludc-2025','country':'LY','requestId':test_id}).encode(),{'Origin':review_origin,'Content-Type':'application/json'})
        assert status==200, 'Review download HTTP '+str(status)
        assert h.get('Access-Control-Allow-Origin')==review_origin
        if admin_docs['ludc-2025'].get('approved'):
            import hashlib
            assert h.get('Content-Type')=='application/pdf' and hashlib.sha256(raw).hexdigest()==admin_docs['ludc-2025']['approved']['sha256']
            print('Review download: approved PDF verified')
        else:
            assert json.loads(raw)['url']==next(c['source'] for c in catalog['codes'] if c['id']=='ludc-2025')
            print('Review download: official source; no approved local PDF')
        assert not sql('SELECT request_id FROM download_requests WHERE request_id=?',[test_id])
    finally:
        sql('DELETE FROM download_requests WHERE request_id=?',[test_id])
print('Both exact review origins verified without visitor statistics')
rid=str(uuid.uuid4())
form={'Origin':'https://myrights.ly','Content-Type':'application/json'}
def download(code):
    return live('/v1/download','POST',json.dumps({'code':code,'country':'LY','requestId':rid}).encode(),form)
def verify_delivery(code):
    import hashlib
    status,h,raw=download(code)
    assert status==200
    approved=admin_docs[code].get('approved')
    if approved:
        assert h.get('Content-Type')=='application/pdf' and hashlib.sha256(raw).hexdigest()==approved['sha256']
    else:
        assert json.loads(raw)['url']==next(c['external'] for c in catalog['codes'] if c['id']==code)
    return h
try:
    verify_delivery('ludc-2025')
    sql('DELETE FROM download_requests WHERE request_id=?',[rid])
    h=verify_delivery('ada-2010')
    assert h.get('Access-Control-Allow-Origin')=='https://myrights.ly'
    assert download('ada-2010')[0]==200
    rows=sql('SELECT country,network_country FROM download_requests WHERE request_id=?',[rid])
    assert len(rows)==1 and rows[0]['country']=='LY'
    print('Production external reference, CORS, country capture and deduplication: OK')
finally:
    sql('DELETE FROM download_requests WHERE request_id=?',[rid])
    assert not sql('SELECT request_id FROM download_requests WHERE request_id=?',[rid])
    print('Only synthetic test row removed')
print('Admin URL: '+host+'/admin/')
