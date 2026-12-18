import os, re, subprocess, sys, glob, json
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUTD="/private/tmp/claude-501/s/069055864610/scratchpad/looks-shots"
PROJ="/Users/msponagle/code/EloRated/jits_web/design/native-screens/proposals/2026-12-15-signup-looks/project"
pat=sys.argv[1] if len(sys.argv)>1 else "L[34]-*"
chk='''<script>window.addEventListener("load",()=>setTimeout(()=>{const out=[];const R=document.querySelector("x-dc > div");const rb=R.getBoundingClientRect();
document.querySelectorAll("x-dc *").forEach(e=>{if(e.closest("svg")&&e.tagName!=="svg")return;const r=e.getBoundingClientRect();if(r.width&&(r.right>rb.right+1||r.bottom>rb.bottom+1||r.left<rb.left-1))out.push(e.tagName+":"+(e.textContent||"").trim().slice(0,20)+"@"+Math.round(r.right)+","+Math.round(r.bottom));
if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflowX!=="visible"&&e!==R)out.push("sw:"+e.tagName+":"+(e.textContent||"").trim().slice(0,20));});
document.body.setAttribute("data-of",out.slice(0,12).join(" | ")+" ::content="+Math.round(Math.max(...[...R.querySelectorAll("*")].map(x=>x.getBoundingClientRect().bottom))))},1500))</script></body>'''
for f in sorted(glob.glob(PROJ+"/"+pat+".dc.html")):
    s=open(f).read()
    m=re.search(r'"\$preview":\{"width":(\d+),"height":(\d+)\}',s); w,h=m.group(1),m.group(2)
    s=s.replace('<script src="./support.js"></script>','').replace('</body>',chk,1)
    tmp=OUTD+"/_tmp.html"; open(tmp,"w").write(s)
    name=os.path.basename(f).replace(".dc.html","")
    subprocess.run([CH,"--headless=new","--disable-gpu","--hide-scrollbars","--force-device-scale-factor=2",f"--window-size={w},{h}","--virtual-time-budget=8000",f"--screenshot={OUTD}/{name}.png","file://"+tmp],capture_output=True)
    o=subprocess.run([CH,"--headless=new","--disable-gpu",f"--window-size={w},{h}","--virtual-time-budget=8000","--dump-dom","file://"+tmp],capture_output=True,text=True).stdout
    m=re.search(r'data-of="([^"]*)"',o)
    print(name, w, h, len(open(f).read()), m.group(1) if m else "?")
