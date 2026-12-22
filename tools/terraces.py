"""Offline stadium field recording synthesis. numpy scipy lameenc"""
import numpy as np
from scipy import signal
from pathlib import Path
import lameenc

rate=32000
length=36
n=rate*length
rng=np.random.default_rng(152)
def rand(a,b):return rng.uniform(a,b)
def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,[lo,hi],btype="band",fs=rate,output="sos"),x)
def unit(x):return x/np.std(x)
def sweep(t,speed):
    return np.interp(t,np.arange(0,t[-1]+speed,speed),rng.uniform(-1,1,int(t[-1]/speed)+2))

t=np.arange(n)/rate
surge=sum(np.exp(-((t-start)/width)**2) for start,width in [(3,2),(15,2),(26,3),(31,2)])
out=np.zeros((n,2))
for ch in range(2):
    bed=0
    for lo,hi,gain in [(61,212,.5),(210,430,.75),(450,870,1),(940,1370,.52),(1650,2800,.31),(3000,6700,.23)]:
        bed+=gain*unit(band(rng.normal(size=n),lo,hi))*(1+.27*sweep(t,.31)+.27*sweep(t,1.54))
    out[:,ch]=bed*(.4+.55*surge)

def add(x,at,pan):
    pos=int(rate*at)
    out[pos:pos+len(x)]+=x[:,None]*np.sqrt([1-pan,pan])

# Loose terraces, a rising two-note "oh-oh" refrain and a wave of scattered cheers.
for j in range(140):
    pan=rand(0,1)
    pitch=rand(.89,1.13)*rng.choice([1,1,1,1.48,2])
    for k,at in enumerate([6,6.85,8.6,9.4,20,20.85,22.6,23.4]):
        if rand(0,1)<.21:continue
        u=np.arange(int(rate*rand(.6,1.05)))/rate
        freq=(183 if k%2==0 else 149)*pitch*(1+.036*sweep(u,.11)-.09*u)
        phase=2*np.pi*np.cumsum(freq)/rate
        v=signal.sawtooth(phase,.17)+.09*rng.standard_normal(len(u))
        vowel=unit(band(v,435,650))+.67*unit(band(v,760,1060))+.18*unit(band(v,2350,3100))
        add(vowel*np.maximum(0,np.sin(np.pi*u/u[-1]))**.8*rand(.04,.15),at+rand(-.21,.19),pan)
for j in range(4900):
    at=rand(.3,length-.5)
    u=np.arange(2600)/rate
    clap=band(rng.normal(size=len(u)),rand(680,1300),rand(2300,6400))*np.exp(-u*rand(58,148))
    add(clap*rand(.2,2.1)*(.26+surge[int(at*rate)]),at,rand(0,1))
for at in [2.1,4,12.4,14.7,24.8,26,30,31.5]:
    u=np.arange(int(rate*rand(.32,.85)))/rate
    hz=rand(1560,2550)+160*np.sin(np.pi*u/u[-1])+28*sweep(u,.027)
    add(np.sin(np.cumsum(hz)*2*np.pi/rate)*np.hanning(len(u))*.37,at,rand(0,1))
for ch in range(2):
    decay=np.arange(2*rate)/rate
    impulse=band(rng.normal(size=len(decay)),120,5600)*np.exp(-decay*3.2)
    impulse[:int(rate*.068)]=0
    out[:,ch]+=signal.fftconvolve(out[:,ch],impulse/np.linalg.norm(impulse))[:n]*.74
    out[:,ch]=band(out[:,ch],72,8200)
fade=np.linspace(0,1,rate)
out[:rate]=np.sqrt(fade[:,None])*out[:rate]+np.sqrt(1-fade[:,None])*out[-rate:]
out=out[:-rate]
out=np.tanh(out/np.std(out)*.18)*.89
assert np.isfinite(out).all() and .1<out.std()<.25 and np.abs(out).max()<.99
encoder=lameenc.Encoder()
encoder.set_channels(2);encoder.set_in_sample_rate(rate);encoder.set_bit_rate(128);encoder.set_quality(2)
audio=encoder.encode((out*32767).astype("<i2").tobytes())+encoder.flush()
Path("apps/web/public/terraces.mp3").write_bytes(audio)
print("seconds",len(out)/rate,"RMS dB",20*np.log10(out.std()),"peak",np.abs(out).max())
