import urllib.request,xml.etree.ElementTree as ET,json,re,datetime,pathlib
base='https://treaties-prod.un.org/doc/Publication/MTDSG/Volume%20I/Chapter%20IV/'
def get(code):
 url=base+code+'.en.xml'
 data=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=45).read()
 root=ET.fromstring(data)
 date=r'\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}'
 out={}
 def val(e):return ''.join(e.itertext()).strip()
 for e in root.iter():
  kids=list(e)
  if len(kids)<2 or len(kids)>4:continue
  vals=[val(k) for k in kids]
  name=re.sub(r'\d+$','',vals[0]).strip()
  if not name or len(name)>100 or re.search(date,name):continue
  if not any(re.search(date,x) for x in vals[1:]):continue
  if len(vals)==3:
   sig,rat=vals[1:]
  elif len(vals)==2:
   # Do not infer which column a lone date belongs to.
   continue
  else:continue
  def dt(x):
   m=re.search(date,x)
   if not m:return None
   for fmt in ('%d %b %Y','%d %B %Y'):
    try:return datetime.datetime.strptime(m.group(),fmt).date().isoformat()
    except ValueError:pass
  if dt(sig) or dt(rat):
   out[name]={'signature':dt(sig),'date':dt(rat),'method':'accession' if re.search(r'\d{4}\s*a\b',rat) else 'confirmation' if re.search(r'\d{4}\s*c\b',rat) else 'ratification' if dt(rat) else None}
 if len(out)<(185 if code=='IV-15' else 100):
  print('XML structure',[(e.tag,[k.tag for k in list(e)][:5]) for e in list(root.iter())[:50]])
  raise ValueError(f'{code}: only {len(out)} rows')
 return out
a=get('IV-15');b=get('IV-15-a')
pathlib.Path('rights/atlas-data.json').write_text(json.dumps({'updated':datetime.date.today().isoformat(),'convention':a,'protocol':b},ensure_ascii=False,indent=2))
print(len(a),len(b))
