from playwright.sync_api import sync_playwright
F='file:///home/claude/netcook/fonts/fraunces-latin-wght-normal.woff2'
HEAD=f"""<style>@font-face{{font-family:Fr;src:url('{F}') format('woff2');font-weight:100 900}}
@font-face{{font-family:In;src:local('Inter Bold');font-weight:700}}html,body{{margin:0;background:transparent}}</style>"""
def siegel(size, bg='#2F5641', fg='#FBF8F3', dot='#D9AE62', ring=True):
    return f"""<svg width="{size}" height="{size}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
<defs><path id="b" d="M50 50 m-35 0 a35 35 0 1 1 70 0 a35 35 0 1 1 -70 0"/></defs>
<circle cx="50" cy="50" r="48" fill="{bg}"/>
<circle cx="50" cy="50" r="27" fill="none" stroke="{dot}" stroke-width="0.8"/>
<text font-family="In" font-weight="700" font-size="7" fill="{fg}" letter-spacing="0.6"><textPath href="#b" textLength="216">NETCOOK · GEMEINSAM WERDEN WIR STÄRKER ·</textPath></text>
<text x="47" y="61" text-anchor="middle" font-family="Fr" font-weight="600" font-size="32" fill="{fg}">N</text>
<circle cx="62" cy="58" r="3.6" fill="{dot}"/></svg>"""
def icon(size, rund=False, safe=1.0, klein=False):
    rx = 50 if rund else 24
    s=safe
    if klein:
        inner='<text x="50" y="74" text-anchor="middle" font-family="Fr" font-weight="600" font-size="72" fill="#FBF8F3">N</text>'
    else:
        inner=f'<g transform="translate(50 50) scale({s}) translate(-50 -50)"><circle cx="50" cy="50" r="32" fill="none" stroke="#D9AE62" stroke-width="{2 if size>64 else 4}"/><text x="47" y="66" text-anchor="middle" font-family="Fr" font-weight="600" font-size="44" fill="#FBF8F3">N</text><circle cx="67" cy="62" r="5" fill="#D9AE62"/></g>'
    return f'<svg width="{size}" height="{size}" viewBox="0 0 100 100"><rect width="100" height="100" rx="{0 if safe<1 else rx}" fill="#2F5641"/>{inner}</svg>'
jobs=[('netcook-180.png',icon(180,safe=0.999),180),('netcook-192.png',icon(192),192),('netcook-512.png',icon(512),512),
      ('netcook-maskable-512.png',icon(512,safe=0.78),512),('favicon-32.png',icon(32),32),('favicon-16.png',icon(16,klein=True),16),
      ('logo-siegel-480.png',siegel(480),480),('logo-mark-96.png',icon(96,rund=True),96)]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    for name,svg,sz in jobs:
        pg.set_viewport_size({'width':sz,'height':sz})
        pg.set_content(HEAD+svg); pg.wait_for_timeout(250)
        pg.screenshot(path='/home/claude/netcook/icons/'+name, omit_background=True, clip={'x':0,'y':0,'width':sz,'height':sz})
    b.close()
print('ok')
