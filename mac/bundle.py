"""Create a self-contained, hash-restricted local toolbar for WKWebView."""
import base64,hashlib,sys
from pathlib import Path
folder=Path(__file__).resolve().parents[1]/'browser'
def read(name):
    return (folder/name).read_text(encoding='utf-8')
def data(name):
    return 'data:image/svg+xml;base64,'+base64.b64encode((folder/name).read_bytes()).decode()
def digest(s):
    return "'sha256-"+base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()+"'"
html=read('index.html')
scripts=[]
for name in ['policy.js','browser.js']:
    html=html.replace(f'<script defer src="{name}"></script>','')
    scripts.append(read(name))
js='\n'.join(scripts).replace("location.protocol==='file:'&&window.webkit","window.webkit").replace("location.protocol === 'file:' && window.webkit","window.webkit").replace('compass.svg',data('compass.svg'))
for name in ['browser.css','policy.css']:
    html=html.replace(f'<link rel="stylesheet" href="{name}">','')
css=(read('browser.css')+read('policy.css')).replace('dusk.svg',data('dusk.svg'))
html=html.replace('compass.svg',data('compass.svg')).replace("script-src 'self'","script-src "+digest(js)).replace("style-src 'self'","style-src "+digest(css)).replace("img-src 'self'","img-src data:")
assert '</script' not in js.lower()
html=html.replace('</head>','<style>'+css+'</style></head>').replace('</body>','<script>'+js+'</script></body>')
Path(sys.argv[1]).write_text(html,encoding='utf-8')
