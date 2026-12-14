"""Author Mercer's original body surface and deformation weights.
Run from the project: blender -b -t 4 --python tools/sculpt_mercer.py
Produces the compact matrix-skinned web mesh. Head is deliberately separate."""
import bpy, math, struct, json
from mathutils import Vector
from math import sin, cos, pi, sqrt, exp
from pathlib import Path
V=Vector
BODY=(0,.985,0)
bones=[{"name":"core","a":BODY,"b":(0,1.49,0)}]
for s in (-1,1):
    for name,a,b in [
        ('bicep',(s*.243,1.411,.008),(s*.434,1.147,.044)),
        ('forearm',(s*.434,1.147,.044),(s*.554,.882,.001)),
        ('hand',(s*.554,.882,.001),(s*.587,.786,.021)),
        ('thigh',(s*.135,.947,-.003),(s*.164,.525,.079)),
        ('calf',(s*.164,.525,.079),(s*.173,.092,.004)),
    ]:
        bones.append({"name":name+('L' if s<0 else 'R'),"a":a,"b":b})
P=[];faces=[]
def coords(a,b):
    u=(V(b)-V(a)).normalized()
    side=V((0,0,1)).cross(u).normalized()
    if side.length<.5: side=V((1,0,0))
    deep=u.cross(side).normalized()
    return side,deep
def loft(a,b,sections,sides=32,soft=None):
    a=V(a);b=V(b);d=b-a;side,deep=coords(a,b);start=len(P)
    for j,(t,w,h,dx,dz) in enumerate(sections):
        c=a+d*t+side*dx+deep*dz
        for i in range(sides):
            th=2*pi*i/sides; f=soft(th,t) if soft else 1
            p=c+side*(w*cos(th)*f)+deep*(h*sin(th)*f)
            P.append(tuple(p))
    for j in range(len(sections)-1):
        for i in range(sides):
            p=start+j*sides+i;q=start+j*sides+(i+1)%sides
            faces.append((p,q,q+sides,p+sides))
    faces.append(tuple(start+i for i in range(sides-1,-1,-1)))
    k=start+(len(sections)-1)*sides
    faces.append(tuple(k+i for i in range(sides)))
def chain_loft(a,b,c,sections,sides=36):
    a,b,c=V(a),V(b),V(c)
    d0=b-a;d1=c-b
    start=len(P)
    for t,w,h,front in sections:
        center=a+d0*(2*t) if t<=.5 else b+d1*(2*t-1)
        blend=max(0,min(1,(t-.39)/.22))
        tangent=d0.lerp(d1,blend).normalized()
        side=V((0,0,1)).cross(tangent).normalized()
        deep=tangent.cross(side).normalized()
        for k in range(sides):
            q=2*pi*k/sides
            n=center+side*(w*cos(q))+deep*(h*sin(q)+front)
            P.append(tuple(n))
    for j in range(len(sections)-1):
        for i in range(sides):
            p=start+j*sides+i;q=start+j*sides+(i+1)%sides
            faces.append((p,q,q+sides,p+sides))
    faces.append(tuple(start+i for i in range(sides-1,-1,-1)))
    k=start+(len(sections)-1)*sides
    faces.append(tuple(k+i for i in range(sides)))
def ellipsoid(c,w,h,d):
    x,y,z=c
    rings=[]
    for i in range(15):
        a=pi*i/14
        rr=max(.02,sin(a))
        rings.append(((1-cos(a))/2,w*rr,d*rr,0,0))
    loft((x,y-h,z),(x,y+h,z),rings,28)
# Sculpt core and shoulders; jersey covers most of the core.
loft((0,.80,0),(0,1.67,.022),[
    (0,.07,.055,0,0),(.08,.159,.115,0,0),(.16,.186,.126,0,0),(.24,.172,.121,0,0),
    (.36,.178,.116,0,0),(.47,.191,.117,0,-.005),(.59,.203,.128,0,-.008),
    (.70,.228,.131,0,-.008),(.82,.218,.125,0,0),(.90,.150,.100,0,0),
    (.94,.087,.068,0,0),(1,.061,.053,0,0)])
for s in (-1,1):
    i=1 if s<0 else 6
    a,b,c=(bones[i]['a'],bones[i]['b'],bones[i+1]['b'])
    # Deltoid transitions over the upper arm instead of forming a seam.
    ellipsoid((s*.211,1.439,.008),.091,.076,.076)
    chain_loft(a,b,c,[
        (-.15,.060,.065,.004),(-.035,.072,.074,.004),(.05,.082,.080,.002),
        (.12,.085,.079,-.002),(.20,.082,.077,-.006),(.31,.070,.067,-.006),
        (.39,.061,.059,-.003),(.46,.052,.055,.002),(.50,.051,.052,.006),
        (.55,.054,.054,.006),(.62,.059,.057,.009),(.68,.058,.054,.007),
        (.76,.050,.046,.004),(.85,.041,.037,.001),(.94,.032,.029,0),
        (1.045,.030,.027,0)],40)
    hand=V(c);tip=V(bones[i+2]['b'])
    loft(hand,tip,[(-.10,.031,.026,0,0),(.22,.039,.026,0,0),(.48,.045,.026,0,.003),(.76,.045,.022,0,.005),(1.02,.035,.014,0,.004)])
    for j in range(4):
        off=(j-1.5)*.020
        start=tip+V((off*s,-.004,.005)); length=[.038,.050,.044,.031][j]
        end=start+V((s*.014,-length,.025))
        loft(start,end,[(-.18,.012,.012,0,0),(.22,.011,.011,0,0),(.61,.0095,.01,0,0),(.92,.008,.009,0,0),(1.02,.004,.004,0,0)],16)
    u=hand.lerp(tip,.47)+V((-s*.027,0,.011))
    k=u+V((-s*.030,-.035,.032))
    loft(u,k,[(-.2,.017,.014,0,0),(.30,.016,.014,0,0),(.75,.013,.012,0,0),(1,.008,.007,0,0)],18)
    h,j,m=(bones[i+3]['a'],bones[i+3]['b'],bones[i+4]['b'])
    chain_loft(h,j,m,[
        (-.055,.111,.110,0),(.04,.126,.116,0),(.14,.124,.111,-.006),
        (.25,.110,.102,-.006),(.35,.090,.085,-.005),(.44,.073,.070,-.003),
        (.50,.070,.068,.009),(.56,.071,.067,0),(.63,.075,.075,-.018),
        (.72,.073,.075,-.019),(.81,.061,.062,-.013),(.91,.044,.047,-.005),
        (1.045,.036,.034,0)])
# Blender voxel union closes the anatomical sections and smooths landmarks.
mesh=bpy.data.meshes.new('Mercer_07_original_anatomy')
mesh.from_pydata(P,[],faces);mesh.update()
o=bpy.data.objects.new('Mercer_07_original_anatomy',mesh);bpy.context.collection.objects.link(o)
bpy.context.view_layer.objects.active=o;o.select_set(True)
mesh.remesh_voxel_size=.0065;mesh.use_remesh_preserve_volume=True
bpy.ops.object.voxel_remesh()
sm=o.modifiers.new('smooth anatomy','SMOOTH');sm.factor=.84;sm.iterations=11
bpy.ops.object.modifier_apply(modifier=sm.name)
dec=o.modifiers.new('phone mesh budget','DECIMATE');dec.ratio=.221
bpy.ops.object.modifier_apply(modifier=dec.name)
for polygon in o.data.polygons:polygon.use_smooth=True
o.data.update();o.data.calc_loop_triangles()
def cl(x,a=0.,b=1.):return min(b,max(a,x))
def ease(a,b,x):
    x=cl((x-a)/(b-a));return x*x*(3-2*x)
def weights(p):
    x,y,z=p; s=-1 if x<0 else 1;i=1 if s<0 else 6
    if y<.80 and abs(x)<.28:
        calf=1-ease(.454,.590,y);return [(i+3,1-calf),(i+4,calf)]
    # Smooth weights in the actual direction of the shoulder/elbow/wrist,
    # rather than switching vertex ownership at an axis-aligned box.
    wx=abs(x)
    threshold=.216+.31*max(0,1.41-y)
    arm_mix=ease(threshold-.040,threshold+.053,wx)*ease(.68,.775,y)
    arm_mix=max(arm_mix,ease(.369,.465,wx))
    def along(bone):
        a,b=V(bones[bone]['a']),V(bones[bone]['b'])
        d=(b-a).normalized()
        return (p-a).dot(d)
    shoulder=ease(-.040,.084,along(i))
    arm_mix*=.38+.62*shoulder
    fore=ease(-.066,.074,along(i+1))
    hand=ease(-.059,.059,along(i+2))*fore
    leg=(1-ease(.864,1.06,y))*ease(.06,.15,wx)
    return [(0,(1-arm_mix)*(1-leg)),(i+3,(1-arm_mix)*leg),
            (i,arm_mix*(1-fore)),(i+1,arm_mix*(fore-hand)),(i+2,arm_mix*hand)]
rnd=lambda n:(sin(n*13.713)*43758.545)%1
out=Path('dist/assets/mercer-03-body.bin')
v=o.data.vertices
def visible_skin(tri):
    x,y,z=sum((v[i].co for i in tri.vertices),V((0,0,0)))/3
    x=abs(x)
    # Culling the concealed skin is standard for fitted game garments:
    # shoulder opening, collar, shorts hem. Keeping the covered core in the
    # sculpt permits one continuous voxel union and stable normals at the seams.
    if y>=1.550:return x>.155 and y<1.585
    if y>=1.36:return x>.170+.038*(y-1.36)
    if y>=1.10:return x>.225+(1.36-y)*.300
    if y>=.73:return x>.331
    return True
f=[tri for tri in o.data.loop_triangles if visible_skin(tri)]
used=sorted({i for t in f for i in t.vertices})
reindex={i:n for n,i in enumerate(used)}
def bytes4(ws):
    ws=sorted((w,j) for j,w in ws if w>1e-6)[::-1][:4]
    norm=sum(w for w,_ in ws)
    ints=[round(w*255/norm) for w,_ in ws]
    ints[0]+=255-sum(ints)
    return bytes([j for w,j in ws]+[0]*(4-len(ws))),bytes(ints+[0]*(4-len(ws)))
with out.open('wb') as g:
    g.write(struct.pack('<4sII',b'VLT1',len(used),len(f)*3))
    for n,i in enumerate(used):
        x=v[i]; p=x.co; N=x.normal
        ti,tw=bytes4(weights(p))
        # Subtle pigmented variation, not lighting baked onto skin.
        d=rnd(n)*2-1
        knees=exp(-((p.y-.53)/.076)**2)*.029
        elbows=exp(-((p.y-1.148)/.076)**2)*ease(.30,.40,abs(p.x))*.055
        mottled=(sin(p.y*53+p.z*95)*sin(p.x*100+p.z*70))*.024+d*.018
        shade=1-knees-elbows+mottled
        rgb=[round(cl(z*shade,0,255)) for z in (151,102,74)]
        g.write(struct.pack('<fffhhhBBBB',*p,*[max(-32767,min(32767,round(q*32767))) for q in N],*rgb,0));g.write(ti);g.write(tw);g.write(b'\0\0')
    for t in f:g.write(struct.pack('<HHH',*(reindex[i] for i in t.vertices)))
Path('dist/assets/mercer-03-rig.json').write_text(json.dumps(bones,separators=(',',':')))
print('MERCER_MODEL',len(used),len(f),out.stat().st_size)
