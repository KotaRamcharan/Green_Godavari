import os,json,subprocess
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src=Image.open('frontend/public/green_godavari_transparent.png').convert('RGBA'); A=np.array(src); W,H=src.size
lab,_=nd.label(A[:,:,3]>100)
plan={3:('wipe',0),2:('wipe',.5),10:('wipe',.6),13:('wipe',.6),11:('grow',.8),12:('grow',.9),8:('grow',1),9:('grow',1.1),16:('pop',2.4)}
plan.update({i:('drop',1.1+n*.08) for n,i in enumerate([1,4,5,6,7])})
plan.update({i:('rise',1.4+n*.09) for n,i in enumerate([15,17,14,18,21,19,20,22])})
os.makedirs('frontend/public/logo',exist_ok=True); parts=[]; S=1200/W
for i,(k,d) in sorted(plan.items(),key=lambda p:p[1][1]):
    m=nd.binary_dilation(lab==i,iterations=4)&((lab==i)|(lab==0))
    y,x=nd.find_objects(m.astype(int))[0]; c=A[y,x].copy(); c[:,:,3]*=m[y,x]
    im=Image.fromarray(c); im=im.resize((max(1,round(im.width*S)),max(1,round(im.height*S))),Image.LANCZOS)
    im.save(f'frontend/public/logo/{i}.png')
    parts.append(dict(i=i,k=k,d=round(d,2),x=round(x.start/W*100,3),y=round(y.start/H*100,3),w=round((x.stop-x.start)/W*100,3)))
open('frontend/src/components/ui/AnimatedLogo.tsx','w').write('''import type { CSSProperties } from 'react';
const parts = '''+json.dumps(parts)+''';
export default function AnimatedLogo({ style, className = '' }: { style?: CSSProperties; className?: string }) {
  return (
    <span role="img" aria-label="Green Godavari" className={`gg-logo ${className}`} style={style}>
      {parts.map((p) => (
        <img key={p.i} src={`/logo/${p.i}.png`} alt="" className={`gg-${p.k}`}
          style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${p.w}%`, animationDelay: `${p.d}s` }} />
      ))}
    </span>
  );
}
''')
ease=lambda t:1-(1-min(max(t,0),1))**3
def video(name,w,h):
    lw=960; s=lw/1200; lh=round(H/W*lw); ox,oy=(w-lw)//2,(h-lh)//2
    ims=[(p,Image.open(f"frontend/public/logo/{p['i']}.png")) for p in parts]
    ims=[(p,m.resize((max(1,round(m.width*s)),max(1,round(m.height*s))),Image.LANCZOS)) for p,m in ims]
    f=subprocess.Popen(f'ffmpeg -loglevel error -y -f rawvideo -pix_fmt rgb24 -s {w}x{h} -r 30 -i - -pix_fmt yuv420p brand/{name}'.split(),stdin=subprocess.PIPE)
    for n in range(150):
        frame=Image.new('RGB',(w,h),'white')
        for p,m in ims:
            t=ease((n/30-p['d'])/(1.2 if p['k']=='wipe' else .6))
            if t<=0: continue
            x=ox+round(p['x']/100*lw); y=oy+round(p['y']/100*lh); k=p['k']
            if k=='wipe': m=m.crop((0,0,max(1,int(m.width*t)),m.height))
            elif k=='grow': g=max(1,int(m.height*t)); y+=m.height-g; m=m.resize((m.width,g))
            else:
                y+=int((1-t)*{'drop':-60,'rise':60,'pop':-140}[k])
                a=m.getchannel('A').point(lambda v:int(v*t)); m=m.copy(); m.putalpha(a)
            frame.paste(m,(x,y),m)
        f.stdin.write(frame.tobytes())
    f.stdin.close(); f.wait()
video('logo-build-square.mp4',1080,1080); video('logo-build-vertical.mp4',1080,1920)
