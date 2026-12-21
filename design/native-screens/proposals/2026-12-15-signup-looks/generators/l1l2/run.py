import json, os, re, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from common import OUT
import l1
try:
    import l2
except ImportError:
    l2 = None
CH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SHOTS = "/private/tmp/claude-501/s/069055864610/scratchpad/looks-shots"
which = sys.argv[1:] or ["L1", "L2"]
sizes = {}
lens = {}
if "L1" in which: lens.update(l1.build(sizes))
if "L2" in which and l2: lens.update(l2.build(sizes))
JS = """<script>window.addEventListener('load',()=>setTimeout(()=>{const r=[];const root=document.querySelector('x-dc > div');
root.querySelectorAll('*').forEach(e=>{const cs=getComputedStyle(e);if((cs.overflow.includes('hidden')||cs.overflow.includes('clip'))&&(e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1)){r.push(e.tagName+':'+(e.scrollHeight-e.clientHeight)+'x'+(e.scrollWidth-e.clientWidth))}});
const rb=root.getBoundingClientRect();let maxb=0;root.querySelectorAll('*').forEach(e=>{const b=e.getBoundingClientRect();if(b.width>0&&b.height>0){if(b.bottom>maxb)maxb=b.bottom;if(b.right>rb.right+0.5||b.bottom>rb.bottom+0.5)r.push('OUT:'+e.tagName+':'+(e.textContent||'').slice(0,24).trim()+':'+Math.round(b.right)+','+Math.round(b.bottom))}});
document.body.setAttribute('data-of',r.slice(0,8).join(' | '));document.body.setAttribute('data-maxb',Math.round(maxb))},1500))</script></body>"""
for name in sorted(lens):
    f = os.path.join(OUT, name + ".dc.html")
    w, h = sizes[name + ".dc.html"]["w"], sizes[name + ".dc.html"]["h"]
    s = open(f).read().replace('<script src="./support.js"></script>', '').replace('</body>', JS)
    with tempfile.TemporaryDirectory() as t:
        p = f"{t}/x.html"; open(p, "w").write(s)
        dom = subprocess.run([CH, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--virtual-time-budget=8000", "--dump-dom", f"file://{p}"], capture_output=True, text=True, timeout=120).stdout
        subprocess.run([CH, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--virtual-time-budget=8000", f"--window-size={w},{h}", f"--screenshot={SHOTS}/{name}.png", f"file://{p}"], capture_output=True, timeout=120)
    of = re.search(r'data-of="([^"]*)"', dom); mb = re.search(r'data-maxb="([^"]*)"', dom)
    print(f"{name:22s} {lens[name]:6d} chars  maxb={mb.group(1) if mb else '?'}  {of.group(1) if of and of.group(1) else 'ok'}")
json.dump(sizes, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sizes.json"), "w"), indent=1)
