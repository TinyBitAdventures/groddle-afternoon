"""
The two pictures on the Make clothes and Make a map cards of /creations/ (Austin 2026-12-30: "illustrated cards, side
by side"), put together from art there is: Tiny Speck's CC0 decos and piggy, and the Clothing maker's own examples on
its guide figure. The box, the line and the pointer are how the map maker draws them.

  python3 tools/creations-cards/make.py      writes groddle-afternoon-site/maps/make-{clothes,map}.webp

Needs rsvg-convert and ImageMagick.
"""
import base64, os, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
S = tempfile.mkdtemp() + '/'; P = os.path.join(ROOT, 'public') + '/'; OUT = os.path.join(ROOT, '..', 'groddle-afternoon-site', 'maps') + '/'
D=P+'assets/decos/groddle/'
def img(path,x,y,w,extra='',flip=False):
    out=S+'_'+os.path.basename(path).replace('@','_')+'.png'
    if path.endswith('.svg'): subprocess.run(['rsvg-convert','-w',str(int(w*2)),path,'-o',out],check=True)
    else: subprocess.run(['magick',path,'-resize',f'{int(w*2)}x>',out],check=True)
    iw,ih=map(int,subprocess.check_output(['identify','-format','%w %h',out]).split()); h=w*ih/iw
    b=base64.b64encode(open(out,'rb').read()).decode()
    t=f'transform="translate({2*x+w} 0) scale(-1 1)"' if flip else ''
    return f'<image x="{x}" y="{y-h}" width="{w}" height="{h}" {t} {extra} href="data:image/png;base64,{b}"/>', h   # y: the bottom
W,H=1120,480
def d(n,x,y,w,**k): return img(D+n,x,y,w,**k)[0]
cy='#19e0c8'
def dot(x,y): return f'<circle cx="{x}" cy="{y}" r="6.5" fill="#fff" stroke="{cy}" stroke-width="3"/>'
# --- a map ---
house,hh=img(D+'door_asset_treehouse_08@1.5x.webp' if os.path.exists(D+'door_asset_treehouse_08@1.5x.webp') else D+'door_asset_treehouse_08.webp',120,296,220)
mush,mh=img(D+'mushroom_amanita_1.webp',700,240,150)
m=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0e4"/><stop offset=".62" stop-color="#d9f0dc"/><stop offset="1" stop-color="#f6f0c9"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#s)"/>
{d('cloud_5.webp',60,110,260,extra='opacity=".95"')}{d('cloud_4.webp',780,80,250,extra='opacity=".95"')}{d('cloud_6.webp',430,150,170,extra='opacity=".7"')}
{d('bck_hill_10.webp',470,500,430,extra='opacity=".55"')}{d('bck_hill_16.webp',-60,500,300)}{d('bck_hill_8.webp',300,520,280)}{d('bck_hill_16.webp',880,510,330)}{d('bck_hill_9.webp',640,520,420,extra='opacity=".8"')}
{d('floating_platform_grass_02.webp',30,440,520)}
{house}
{d('bush_2.webp',330,312,130)}{d('flower_bush_1.webp',60,304,92)}
{d('floating_platform_grass_01.webp',600,332,430)}
{d('flower_bush_5.webp',905,244,110)}
{mush}
{img(P+'assets/sprites/encyclopedia/npc_piggy@3x.webp',405,303,96)[0]}
<path d="M52 306 Q300 296 528 312" fill="none" stroke="{cy}" stroke-width="4"/>{dot(52,306)}{dot(290,301)}{dot(528,312)}
<g fill="none" stroke="#2b6fd6" stroke-width="3"><rect x="690" y="{230-mh}" width="170" height="{mh+20}" stroke-dasharray="10 7"/></g>
<g fill="#fff" stroke="#2b6fd6" stroke-width="3">{''.join(f'<rect x="{x-7}" y="{y-7}" width="14" height="14" rx="2"/>' for x in(690,775,860) for y in(230-mh,240-mh/2,250) if not(x==775 and abs(y-(240-mh/2))<1))}</g>
<g transform="translate(846 236) scale(1.7)"><path d="M0 0v26l6.5-6 4.4 10.4 5-2.2-4.4-10.2h8.6Z" fill="#fff" stroke="#22301f" stroke-width="2.2" stroke-linejoin="round"/></g>
</svg>'''
open(S+'map.svg','w').write(m)
# --- clothes: the maker's own examples on its guide figure, in a shop window ---
def fit(name,x,foot,h):
    f=S+f'fit-{name}.png'
    subprocess.run(['rsvg-convert','-w','1920',P+f'clothing-maker/examples/{name}.svg','-o',S+'t.png'],check=True)
    subprocess.run(['magick',S+'guide.png',S+'t.png','-composite','-crop','960x1480+0+0','+repage',f],check=True)
    b=base64.b64encode(open(f,'rb').read()).decode(); w=h*960/1480
    return f'<ellipse cx="{x+w/2}" cy="{foot}" rx="{w*.30}" ry="11" fill="#5d3b22" opacity=".28"/><image x="{x}" y="{foot-h*.94}" width="{w}" height="{h}" href="data:image/png;base64,{b}"/>'
names=['beekeeper','toadstool','cowboy','star-patrol']
subprocess.run(['rsvg-convert','-w','1920',P+'clothing-maker/guide.svg','-o',S+'guide.png'],check=True)
bx=''.join(fit(n,24+i*268,426,(424,412,434,424)[i]) for i,n in enumerate(names))
boards=''.join(f'<path d="M{x} 0V410" stroke="#e3b98a" stroke-width="3"/>' for x in range(70,1120,140))
c=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">
<defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7dcb4"/><stop offset="1" stop-color="#efc793"/></linearGradient><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8703f"/><stop offset="1" stop-color="#7d4e29"/></linearGradient><radialGradient id="g" cx=".5" cy="0" r=".9"><stop offset="0" stop-color="#fff6d8" stop-opacity=".9"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#w)"/>{boards}<rect width="{W}" height="{H}" fill="url(#g)"/>
<rect y="400" width="{W}" height="80" fill="url(#f)"/><path d="M0 402H{W}" stroke="#c98f57" stroke-width="6"/>
{bx}</svg>'''
open(S+'clothes.svg','w').write(c)
for n in('map','clothes'): subprocess.run(['rsvg-convert','--unlimited','-w','1120',S+n+'.svg','-o',S+n+'-card.png'],check=True); subprocess.run(['magick',S+n+'-card.png','-quality','84',f'{OUT}make-{n}.webp'],check=True)
