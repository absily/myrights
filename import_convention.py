import json,re,urllib.request,pathlib,html
from html.parser import HTMLParser

class Reader(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts=[]
        self.ignore=0
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style'): self.ignore+=1
        if tag in ('p','br','div','h1','h2','h3','h4','tr','li','blockquote'): self.parts.append('\n')
    def handle_endtag(self,tag):
        if tag in ('script','style'): self.ignore=max(0,self.ignore-1)
        if tag in ('p','div','h1','h2','h3','h4','tr','li','blockquote'): self.parts.append('\n')
    def handle_data(self,data):
        if not self.ignore: self.parts.append(data)

urls=[
 'https://hrlibrary.umn.edu/arabic/CONVRightsPersonsWithDisabilities.html',
 'https://hrlibrary.law.umn.edu/arabic/CONVRightsPersonsWithDisabilities.html',
 'https://nhrclb.org/convention-on-the-rights-of-persons-with-disabilities'
]
for url in urls:
    try:
        req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'})
        with urllib.request.urlopen(req,timeout=40) as response:
            data=response.read()
        for enc in ('utf-8-sig','windows-1256','iso-8859-6'):
            try:
                doc=data.decode(enc)
                if 'المادة' in doc: break
            except UnicodeError: continue
        p=Reader()
        p.feed(doc)
        raw=''.join(p.parts).replace('\xa0',' ').replace('\u200f','').replace('\u200e','')
        raw=raw.translate(str.maketrans('٠١٢٣٤٥٦٧٨٩','0123456789'))
        raw=re.sub(r'[ \t]+',' ',raw)
        raw=re.sub(r'\n[ \t]*\n+','\n',raw)
        matches=list(re.finditer(r'(?m)^[ \t]*المادة[ \t]*\(?([0-9]{1,2})\)?[ \t]*[:\-–—]?[ \t]*',raw))
        chosen=next((matches[i:i+50] for i in range(len(matches)-49) if [int(m.group(1)) for m in matches[i:i+50]]==list(range(1,51))),None)
        if not chosen: raise ValueError('Missing sequential headings: '+str([m.group(1) for m in matches]))
        articles={}
        for i,m in enumerate(chosen):
            end=chosen[i+1].start() if i<49 else len(raw)
            part=raw[m.end():end].strip()
            if i==49:
                part=re.split(r'(?m)^\s*(?:________________|المصدر|البروتوكول الاختياري|العودة إلى|حقوق النشر|وثيقة الأمم المتحدة|[*]+\s*وثيقة)',part)[0].strip()
                ending=re.search(r'(?:لهذه الاتفاقية|للاتفاقية)\s*[\u002e\u060c]?',part)
                if ending: part=part[:ending.end()]
            assert len(part)>30, f'Article {i+1} is incomplete'
            articles[str(i+1)]=part
        assert 'الغرض' in articles['1'] and 'حجية' in articles['50'] and 'تتساوى' in articles['50']
        output={'source':url,'official':'https://docs.un.org/ar/A/RES/61/106','articles':articles}
        pathlib.Path('rights/convention.json').write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf-8')
        print('Imported all 50 articles',url, sum(map(len,articles.values())))
        break
    except Exception as e:
        print(url,repr(e))
else:
    raise RuntimeError('No validated source available')
