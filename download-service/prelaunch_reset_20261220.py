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
print('Existing dedicated resources and encrypted binding verified')

# One-time, reversible prelaunch reset. The snapshot stays in the private D1 database.
# A repeated run uses the existing snapshot and cannot select newly created request IDs.
archive='download_requests_prelaunch_20261220'
existing=sql("SELECT name FROM sqlite_master WHERE type='table' AND name=?",[archive])
if not existing:
    sql("CREATE TABLE IF NOT EXISTS download_requests_prelaunch_20261220 AS SELECT request_id,day,country,code,role,purpose,network_country FROM download_requests")
snapshot=sql("SELECT COUNT(*) AS n,COUNT(DISTINCT request_id) AS distinct_n FROM download_requests_prelaunch_20261220")[0]
assert snapshot['n']==snapshot['distinct_n']
# Only remove records present in the verified snapshot. No changes to R2 or deployment.
match="request_id IN (SELECT request_id FROM download_requests_prelaunch_20261220)"
matched=sql("SELECT COUNT(*) AS n FROM download_requests WHERE "+match)[0]['n']
assert matched<=snapshot['n']
sql("DELETE FROM download_requests WHERE "+match)
assert sql("SELECT COUNT(*) AS n FROM download_requests WHERE "+match)[0]['n']==0
assert sql("SELECT COUNT(*) AS n FROM download_requests_prelaunch_20261220")[0]['n']==snapshot['n']
remaining=sql("SELECT COUNT(*) AS n FROM download_requests")[0]['n']
status,_,raw=request(host+'/v1/stats',headers={'Authorization':'Bearer '+os.environ['MYRIGHTS_ADMIN_TOKEN']})
assert status==200
stats=json.loads(raw)
assert stats['total']==remaining
if remaining==0:
    assert all(stats[k]==0 for k in ['countries','networkCountries','documents'])
    assert all(not stats[k] for k in ['byCountry','byNetworkCountry','byCode','byMonth','byRole','byPurpose'])
status,_,raw=request(host+'/v1/admin/documents',headers={'Authorization':'Bearer '+os.environ['MYRIGHTS_ADMIN_TOKEN']})
assert status==200
documents=json.loads(raw)['documents']
assert len(documents)>=10
print('Archived previous requests:',snapshot['n'])
print('Active download requests:',remaining)
print('Documents still listed:',len(documents))
print('Approved documents still listed:',sum(bool(d.get('approved')) for d in documents))
print('Reset verified via live admin statistics; no files or deployment settings changed.')
