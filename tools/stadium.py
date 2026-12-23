"""Render the night ground plate and tileable leather grain. Requires numpy and Pillow."""
from pathlib import Path
import math, random
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

dest=Path(__file__).resolve().parents[1]/"apps/web/public"
dest.mkdir(exist_ok=True)
random.seed(42)
rng=np.random.default_rng(17)
w,h=2560,1280
y,x=np.mgrid[0:h,0:w].astype('float32')

def noise(width,height):
    return np.asarray(Image.fromarray(rng.normal(size=(height,width)).astype('float32')).resize((w,h),Image.Resampling.BICUBIC))

clouds=sum(noise(6*2**i,4*2**i)*.64**i for i in range(8))
sky=np.exp(-((x-1780)/650)**2-((y-640)/570)**2)*(1+.17*clouds)
light=np.zeros_like(x)
stands=Image.new('L',(w,h))
d=ImageDraw.Draw(stands)
def horizon(u):
    return int(902-0.00023*(u-1750)**2)

for level in range(3):
    base=level*111
    points=[(u,horizon(u)+base) for u in range(800,w+12,6)]
    for k in range(10):
        d.line([(u,v+k*2) for u,v in points],random.randint(18,58),2)
    for i in range(16000):
        u=random.randrange(800,w)
        v=horizon(u)+base+random.randrange(20,110)
        r=random.choices([1,2,3,5],[65,25,8,2])[0]
        if u%210<14:continue
        d.ellipse((u-r,v-r,u+r,v+r),random.choice([13,18,25,27,31,38,42,61,98,135,210]))
    for u in range(810,w,24):
        v=horizon(u)+base
        d.line((u,v,u-3,v+17),9,3)
        if level==0:
            d.line((u,v,u+3,v-18),34,2)
            d.ellipse((u-2,v-3,u+3,v+3),220)
    if level:
        d.line(points,151,3)
for u,cy,k in [(1110,616,.59),(2430,372,1.12)]:
    direction=1 if u<1500 else -1
    for dx in [-13,13]:
        d.line((u+dx,cy,u+dx-direction*20,horizon(u)),24,9)
    bulbs=Image.new("L",(w,h))
    draw=ImageDraw.Draw(bulbs)
    for i in range(-7,8):
        for j in range(-2,3):
            a=i*16*k+(i//4)*5*k
            b=j*17*k
            X=u+a-direction*b*.27
            Y=cy+b+direction*a*.28
            r=k*random.uniform(4,7)
            draw.ellipse((X-r,Y-r,X+r,Y+r),random.randint(190,255))
    dist=np.hypot((x-u)/k,(y-cy)/k)
    rays=np.arctan2((y-cy),direction*(x-u))
    light+=np.exp(-dist/235)*108+np.exp(-dist/80)*28
    light+=np.exp(-dist/540)*np.exp(-((rays-.61)/.54)**2)*(50+12*clouds+8*np.sin(rays*38))
    light+=np.exp(-abs(y-cy)/6)*np.exp(-abs(x-u)/250)*25
    for blur,factor in [(1.9,2.9),(8,.38),(22,.37),(50,.39)]:
        light+=np.asarray(bulbs.filter(ImageFilter.GaussianBlur(blur)))*factor

stand=np.asarray(stands.filter(ImageFilter.GaussianBlur(3.5)))*.62
for i in range(380):
    a=random.randrange(860,w);b=horizon(a)+random.randrange(0,280)
    r=random.randrange(2,8)
    d.ellipse((a-r,b-r,a+r,b+r),random.randint(100,255))
stand+=np.asarray(stands.filter(ImageFilter.GaussianBlur(1.8)))*.38
intensity=stand*.73+light
grain=rng.normal(0,1.6,(h,w))
color=np.stack([6+sky*29+intensity*.75,9+sky*44+intensity*.91,12+sky*52+intensity],axis=2)
color+=grain[:,:,None]
Image.fromarray(color.clip(0,255).astype('uint8')).save(dest/"ground.webp",quality=91)

w=h=1024
leather=sum(noise(i,i)*v for i,v in [(16,6),(64,8),(240,16),(512,30),(1024,18)])
# The floating ball's drawing buffer is at most 250px wide.
Image.fromarray((128+leather).clip(0,255).astype('uint8')).resize((512,512),Image.Resampling.BOX).save(dest/"grain.webp",quality=77)
