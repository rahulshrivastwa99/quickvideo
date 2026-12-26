# Original music and effects, generated from scratch, so there is no third-party licence to track.
import numpy as np, soundfile as sf, subprocess, sys
out=sys.argv[1];sr=48000;r=np.random.default_rng(3)
T=lambda d:np.arange(int(d*sr))/sr
def add(b,s,x):
    i=int(s*sr);x=x[:max(0,len(b)-i)];b[i:i+len(x)]+=x
dha=lambda v=1:v*np.sin(2*np.pi*(58*T(.32)+5*(1-np.exp(-T(.32)*30))))*np.exp(-T(.32)*11)
def na(v=1):x=T(.12);return v*(np.sin(2*np.pi*410*x)*.5+np.sin(2*np.pi*835*x)*.3+r.normal(0,.25,len(x))*np.exp(-x*160))*np.exp(-x*42)
def pl(h,v=.2,d=.7,k0=4,n=6):x=T(d);return v*sum(np.sin(2*np.pi*h*k*x)*np.exp(-x*(k0+3*k))/k for k in range(1,n))
def pad(h,d,v):x=T(d);e=np.minimum(1,np.minimum(x/.8,(d-x)/.8));return v*e*sum(np.sin(2*np.pi*h*f*x+f)for f in(1,1.003,2.001,1.5))/4
def save(n,b,q='128k'):
    b=b/np.abs(b).max()*.8;sf.write('/tmp/s.wav',b,sr);subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/s.wav','-c:a','aac','-b:a',q,f'{out}/{n}.m4a'],check=True)
def loop(name,bpm,scale,mel,bass,style,L=44):
    b=np.zeros(L*sr);e=60/bpm/2
    for i in range(int(L/e)):
        p=i%8;s=i*e
        if style=='bazaar':
            if p in(0,3,6):add(b,s,dha(.9 if p==0 else .6))
            if p in(2,4,7):add(b,s,na(.35))
            if p==4:add(b,s,na(.5))
        if style=='saaf':
            if p in(0,4):add(b,s,dha(.7))
            if p%2:add(b,s,.10*r.normal(0,1,2400)*np.exp(-T(.05)*90))
        if style=='shringar' and p in(0,5):add(b,s,dha(.35))
        m=mel[i%len(mel)]
        if m is not None:add(b,s,pl(scale[m],.2 if style!='shringar' else .26,.7 if style!='shringar' else 1.8,4 if style!='shringar' else 1.5))
        if p==0:
            add(b,s,pl(bass[(i//8)%len(bass)],.28,1.6))
            if style!='bazaar':add(b,s,pad(bass[(i//8)%len(bass)]*2,e*8,.16))
    f=np.clip((L-np.arange(len(b))/sr)/1.5,0,1);save(name,b*f)
D=[293.66,329.63,369.99,440,493.88,587.33]
loop('bazaar',104,D,[0,2,3,None,4,3,2,None,0,1,2,3,None,5,3,None],[146.83,146.83,196,220],'bazaar')
loop('shringar',72,[277.18,311.13,349.23,415.3,466.16,554.37],[0,None,2,None,3,4,None,None,5,None,4,3,None,2,None,None],[138.59,103.83,116.54,103.83],'shringar')
loop('saaf',96,[261.63,293.66,329.63,392,440,523.25],[0,None,3,None,2,None,4,None,1,None,3,None,5,None,3,None],[130.81,110,87.31,98],'saaf')
x=T(.42);z=np.convolve(r.normal(0,1,len(x)),np.ones(18)/18,'same')*np.sin(np.pi*x/.42)**2;save('whoosh',z,'64k')
x=T(.14);save('pop',np.sin(2*np.pi*(300*x+900*x*x))*np.exp(-x*32),'64k')
x=T(1.1);save('bell',sum(np.sin(2*np.pi*h*x)*np.exp(-x*5)for h in(1174.7,1760,2637)),'64k')
