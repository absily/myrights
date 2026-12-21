import os, re, json, base64, mimetypes, secrets, time, urllib.request as u, urllib.error as ue
from pathlib import Path
class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
opener=u.build_opener(NoRedirect)
account=os.environ['CF_ACCOUNT_ID']
assert re.fullmatch('[0-9a-fA-F]{32}',account)
key=os.environ['MYRIGHTS_ADMIN_TOKEN']
assert len(key)>=32
base='https://api.cloudflare.com/client/v4/accounts/'+account
name='myrights-review'
revision=os.environ['GITHUB_SHA']
assert re.fullmatch('[0-9a-f]{40}',revision)
def request(url,method='GET',body=None,headers=None):
    try:
        with opener.open(u.Request(url,data=body,headers={'User-Agent':'MyRights-Preview/1.0',**(headers or {})},method=method),timeout=35) as r:
            return r.status,r.headers,r.read()
    except ue.HTTPError as e: return e.code,e.headers,e.read()
def cf(path,method='GET',body=None,ctype='application/json'):
    if body is not None and not isinstance(body,bytes): body=json.dumps(body).encode()
    status,_,raw=request(base+path,method,body,{'Authorization':'Bearer '+os.environ['CF_API_TOKEN'],'Content-Type':ctype})
    try: d=json.loads(raw)
    except Exception: d={}
    if not (200<=status<300 and d.get('success') is True):
        raise RuntimeError('Cloudflare '+method+' '+path+' HTTP '+str(status)+' codes '+str([x.get('code') for x in d.get('errors',[])]))
    return d.get('result')
sd=cf('/workers/subdomain').get('subdomain','')
assert re.fullmatch('[a-z0-9][a-z0-9-]{0,62}',sd)
host='https://'+name+'.'+sd+'.workers.dev'
auth={'Authorization':'Basic '+base64.b64encode(('absi:'+key).encode()).decode()}
# Scope to the dedicated preview worker only; never change DNS, Pages or production.
scripts=cf('/workers/scripts')
existing=any(x.get('id')==name or x.get('name')==name for x in scripts)
if existing:
    status,_,body=request(host+'/',headers=auth)
    if status!=200 or b'MYRIGHTS_PRIVATE_PREVIEW' not in body: raise RuntimeError('Existing worker ownership check failed; no overwrite')
assets={}
types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.xml':'application/xml; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'}
for p in [*Path('.').iterdir(),*Path('components').glob('*'),Path('admin/index.html')]:
    if not p.is_file() or p.suffix not in types: continue
    raw=p.read_bytes()
    if p.suffix=='.html':
        s=raw.decode('utf-8')
        # Preserve the page design and navigation, but mark this read-only preview.
        s=re.sub(r'(<body\b[^>]*>)',r'\1<div id="preview-banner" style="background:#10365a;color:white;text-align:center;padding:8px;font:14px Tahoma,Arial,sans-serif" role="note">نسخة معاينة خاصة — اختبار تنزيل الوثائق المعتمدة دون إحصائيات الزوار</div><!-- MYRIGHTS_PRIVATE_PREVIEW -->',s,count=1,flags=re.I)
        raw=s.encode()
    assets[p.as_posix()]=[types[p.suffix],base64.b64encode(raw).decode()]
assert all(p in assets for p in ['index.html','engineering-codes.html','universal-design.html','ludc.html','logo.png'])
src='const ASSETS='+json.dumps(assets,separators=(',',':'))+';\n'+Path('preview/worker.js').read_text()
assert 'const headers={' in src
src=src.replace('const headers={','const headers={"X-MyRights-Revision":'+json.dumps(revision)+',',1)
assert len(src.encode())<6*1024*1024
metadata={'main_module':'preview.mjs','compatibility_date':'2025-08-01','observability':{'enabled':False},'bindings':[{'type':'ratelimit','name':'LOGIN_LIMIT','namespace_id':'1836402913','simple':{'limit':10,'period':60}}]}
metadata['bindings'].append({'type':'service','name':'DOWNLOADS','service':'myrights-downloads'})
if existing: metadata['keep_bindings']=['secret_text']
boundary='myrights'+secrets.token_hex(12)
parts=[]
for field,filename,mime,value in [('metadata',None,'application/json',json.dumps(metadata).encode()),('preview.mjs','preview.mjs','application/javascript+module',src.encode())]:
    disp='Content-Disposition: form-data; name="'+field+'"'+('; filename="'+filename+'"' if filename else '')
    parts.append(('--'+boundary+'\r\n'+disp+'\r\nContent-Type: '+mime+'\r\n\r\n').encode()+value+b'\r\n')
cf('/workers/scripts/'+name,'PUT',b''.join(parts)+('--'+boundary+'--\r\n').encode(),'multipart/form-data; boundary='+boundary)
cf('/workers/scripts/'+name+'/secrets','PUT',{'name':'PREVIEW_KEY','type':'secret_text','text':key})
cf('/workers/scripts/'+name+'/subdomain','POST',{'enabled':True,'previews_enabled':False})
def live(path,method='GET',body=None,headers=None):
    for attempt in range(10):
        status,h,raw=request(host+path,method,body,headers)
        if h.get('X-MyRights-Revision')==revision:
            return status,h,raw
        print('Awaiting current preview revision:',path,'HTTP',status,flush=True)
        time.sleep(3)
    raise RuntimeError('Current preview revision not verified: '+path)
status,_,raw=live('/',headers=auth)
assert status==200 and b'MYRIGHTS_PRIVATE_PREVIEW' in raw
assert b'legal-disclosure' in raw and b'preamble-clause-25' in raw and b'legalGroups' in raw
assert live('/')[0]==401
assert live('/engineering-codes.html')[0]==401
for path in ['/','/engineering-codes.html','/ludc.html','/universal-design.html','/theme.css','/logo.png','/components/footer.html']:
    status,_,raw=live(path,headers=auth)
    assert status==200, path+' HTTP '+str(status)
assert live('/admin/admin.js',headers=auth)[0]==404
assert live('/admin/dashboard.html',headers=auth)[0]==404
assert live('/admin')[0]==401
for shortcut in ['/admin','/admin/']:
    status,_,body=live(shortcut,headers=auth)
    assert status==200 and b'content="0; url=https://myrights-downloads.3bdusalam.workers.dev/admin/"' in body
print('Private preview admin shortcut verified')
assert live('/sitemap.xml',headers=auth)[0]==200
assert b'/v1/site/announcement' in live('/accessibility.js',headers=auth)[2]
assert b'.rights-announcement' in live('/theme.css',headers=auth)[2]
assert b'html.rights-hc' in live('/theme.css',headers=auth)[2]
assert b'myrights-high-contrast' in live('/accessibility.js',headers=auth)[2]
assert b'rights-listen-panel' in live('/accessibility.js',headers=auth)[2]
status,h,raw=live('/assistant.html?haqqi=compact',headers=auth)
assert status==200 and h.get('X-Frame-Options')=='SAMEORIGIN' and "frame-ancestors 'self'" in h.get('Content-Security-Policy','')
assert live('/assistant.html?haqqi=compact')[0]==401
status,h,raw=live('/assistant.html',headers=auth)
assert status==200 and h.get('X-Frame-Options')=='DENY'
assert live('/v1/download','POST',b'{}',auth)[0]==405
assert live('/review-download?code=ludc-2025')[0]==401
assert live('/review-download?code=not-a-code',headers=auth)[0]==404
status,h,raw=live('/review-download?code=ludc-2025',headers=auth)
assert (status==200 and h.get('Content-Type')=='application/pdf' and raw.startswith(b'%PDF-')) or (status==302 and h.get('Location')=='https://tadamon.gov.ly/ludc2025/'), 'Native download HTTP '+str(status)
print('Native approved-document delivery verified:',status)
print('Private preview verified; public access rejected; read-only mode confirmed.')
print('Preview URL: '+host+'/')
