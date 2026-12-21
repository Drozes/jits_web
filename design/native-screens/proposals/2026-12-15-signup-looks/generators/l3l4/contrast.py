def L(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    c=[x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4 for x in c]
    return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]
def cr(a,b):
    x,y=sorted([L(a),L(b)],reverse=True); return (x+.05)/(y+.05)
pairs=[
 # L3
 ("L3 ink/ground","#221B14","#F3ECE0"),("L3 ink2/ground","#5A4E42","#F3ECE0"),("L3 ink3/ground","#6B5E51","#F3ECE0"),
 ("L3 ink3/board","#6B5E51","#FFFCF5"),("L3 blue/ground","#1D4F91","#F3ECE0"),("L3 blue/board","#1D4F91","#FFFCF5"),
 ("L3 redlabel","#140F0C","#E63946"),("L3 dim label","#5C1E23","#F2C2BF"),("L3 dim on ground","#F2C2BF","#F3ECE0"),
 ("L3 board label on ink btn","#FFFCF5","#221B14"),("L3 ink3/tape","#5A4E42","#E9D9A6"),("L3 checkbox border ink2/board","#5A4E42","#FFFCF5"),
 ("L3 field border","#A8987F","#FFFCF5"),("L3 kraft sel ink","#221B14","#EADFCB"),
 # L4
 ("L4 ink/white","#0B0B0C","#FFFFFF"),("L4 ink2/white","#55565D","#FFFFFF"),("L4 ink3/white","#6E6E73","#FFFFFF"),
 ("L4 ink3/fill","#6E6E73","#F4F4F6"),("L4 ink2/fill","#55565D","#F4F4F6"),("L4 redlabel","#0B0B0C","#E63946"),
 ("L4 dim label","#5E1A20","#F7CDD0"),("L4 box border","#86868B","#FFFFFF"),("L4 box border fill","#86868B","#F4F4F6"),
 ("kb key label","#000000","#FFFFFF"),("kb sub","#3C3C43","#FFFFFF"),
]
for n,a,b in pairs: print(f"{n:34s} {a} on {b}: {cr(a,b):.2f}")
