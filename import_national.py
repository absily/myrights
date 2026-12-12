import json,re,datetime,hashlib,concurrent.futures,io
from pathlib import Path
from bs4 import BeautifulSoup
import requests
from pypdf import PdfReader
catalog=json.loads(Path('rights/arab-laws.json').read_text())
path=Path('rights/national-review.json')
previous=json.loads(path.read_text()).get('documents',{}) if path.exists() else {}
out={'updated':datetime.date.today().isoformat(),'documents':dict(previous)}
heading=re.compile(r'(?im)^\s*(?:المادة|مادة|الفصل|Article|Art\.)\s*[:(（]?\s*(?:[0-9٠-٩]+|الأول[ى]?|الثان[ية]+|الثالث[ة]?|الرابع[ة]?|الخامس[ة]?|السادس[ة]?|السابع[ة]?|الثامن[ة]?|التاسع[ة]?|العاشر[ة]?|premier|1er)\b')
def extract(l):
 record={'source':l['url'],'title':l['title'],'status':'needs-review'}
 try:
  r=requests.get(l['url'],timeout=(12,30),headers={'User-Agent':'Mozilla/5.0 (compatible; RightsLibrary/1.0)'})
  r.raise_for_status()
  if len(r.content)>35_000_000:raise ValueError('Document exceeds size limit')
  record.update({'resolved_url':r.url,'sha256':hashlib.sha256(r.content).hexdigest()})
  if r.content.startswith(b'%PDF'):
   pdf=PdfReader(io.BytesIO(r.content))
   pages=[{'page':i+1,'text':p.extract_text() or ''} for i,p in enumerate(pdf.pages)]
   text='\n'.join(p['text'] for p in pages)
   record.update({'format':'pdf','pages':pages,'page_count':len(pages),'scope':'entire PDF; gazette may contain unrelated laws; page boundaries preserved'})
  else:
   soup=BeautifulSoup(r.content,'html.parser')
   links=[]
   for a in soup.find_all('a',href=True):
    from urllib.parse import urljoin
    href=urljoin(r.url,a['href'])
    if '.pdf' in href.lower():links.append({'url':href,'label':a.get_text(' ',strip=True)[:160]})
   record['pdf_candidates']=links[:30]
   for tag in soup.select('script,style,nav,header,footer,aside,form,noscript'):tag.decompose()
   candidates=soup.select('article,.entry-content,.post-content,main,.article-content,.law-content,.legislation-content')
   body=max(candidates,key=lambda x:len(x.get_text(strip=True))) if candidates else soup.body
   if body is None:raise ValueError('No document body')
   text=body.get_text('\n',strip=True)
   record.update({'format':'html','scope':'candidate page text; not verified as complete law'})
  matches=heading.findall(text)
  if len(text)<800 or len(matches)<2:
   record.update({'status':'needs-source-review','candidate_text':text[:30000],'reason':'Insufficient detectable article headings; may be index, scanned PDF or unrelated content'})
  else:record.update({'text':text,'heading_count':len(matches),'status':'extracted-unreviewed'})
 except Exception as e:record.update({'status':'fetch-failed','error':str(e)[:300]})
 return l['id'],record
laws=[l for c in catalog['countries'] for l in c['laws'] if not previous.get(l['id'],{}).get('text')]
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
 for id,record in executor.map(extract,laws):
  out['documents'][id]=record
path.write_text(json.dumps(out,ensure_ascii=False,indent=2))
print({k:v['status'] for k,v in out['documents'].items()})
