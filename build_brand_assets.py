from PIL import Image, ImageDraw, ImageFont, ImageOps
from pathlib import Path
p=Path('rights')
logo=Image.open(p/'logo.png').convert('RGBA')
# Preserve original wordmark, do not reconstruct it.
alpha=logo.getchannel('A')
bbox=alpha.getbbox()
if bbox: logo=logo.crop(bbox)
canvas=Image.new('RGB',(1200,630),'#e4f1fb')
d=ImageDraw.Draw(canvas)
d.rectangle((0,0,1200,16),fill='#10365a')
d.rectangle((0,614,1200,630),fill='#10365a')
for r in (250,300,350):
 d.ellipse((1040-r,-80-r,1040+r,-80+r),outline='#c8dfef',width=2)
d.rounded_rectangle((110,110,1090,455),radius=28,fill='white',outline='#d5e3ee',width=2)
mark=ImageOps.contain(logo,(850,290),Image.Resampling.LANCZOS)
canvas.paste(mark,((1200-mark.width)//2,110+(345-mark.height)//2),mark)
d.rectangle((540,480,660,486),fill='#b98a43')
font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
f=ImageFont.truetype(font,24)
d.text((600,534),'22 ARAB COUNTRIES  /  ONE SHARED FRAMEWORK OF RIGHTS',font=f,fill='#10365a',anchor='mm')
canvas.save(p/'social-card.png',optimize=True)
# Use the original logo as a whole inside a square icon, preserving its proportions.
icon=Image.new('RGBA',(192,192),'white')
m=ImageOps.contain(logo,(182,182),Image.Resampling.LANCZOS)
icon.alpha_composite(m,((192-m.width)//2,(192-m.height)//2))
icon.resize((64,64),Image.Resampling.LANCZOS).save(p/'favicon.png')
icon.save(p/'apple-touch-icon.png')
icon.save(p/'favicon.ico',sizes=[(16,16),(32,32),(48,48),(64,64)])
