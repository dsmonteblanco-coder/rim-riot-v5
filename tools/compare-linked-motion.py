import json,sys,math
for o in json.load(open(sys.argv[1])):
 F=o['frames'];hz=o['hz']
 window=lambda a,b:[i for i,d in enumerate(F) if i>1 and a<=d["t"]<=b]
 w=['LeftHand','RightHand']
 d=lambda i,j,k:math.dist(F[i][k] if k=='ball' else F[i]['w'][k], F[j][k] if k=='ball' else F[j]['w'][k])
 jerk=lambda i,k:math.dist([v-y for v,y in zip(F[i]['w'][k],F[i-1]['w'][k])],[v-y for v,y in zip(F[i-1]['w'][k],F[i-2]['w'][k])])
 peak=lambda a,b,keys:max(100*d(i,i-1,k) for i in window(a,b) for k in keys)
 jk=lambda a,b:max(100*jerk(i,k) for i in window(a,b) for k in w)
 fits=[F[i] for i in window(1.585,1.657)]
 gap=max(100*min(math.dist(f["ball"],f['w'][h+'Middle1']) for h in w) for f in fits)
 ft=max(100*math.dist(F[i]['w'][k],F[j]['w'][k]) for i in window(1.379,1.412) for j in window(1.379,1.412) for k in ['LeftFoot','RightFoot'])
 print(o['side'],hz,*(round(x,1) for x in (peak(.16,1.02,['ball']),peak(.985,1.17,w),jk(.985,1.17),peak(1.20,1.67,['ball']),peak(1.30,1.67,w),jk(1.3,1.67),gap,peak(2.11,2.37,w),jk(2.11,2.37),ft)))
