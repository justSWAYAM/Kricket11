from PIL import Image
import numpy as np
rng=np.random.default_rng(72)
w,h=2048,1152
y,x=np.mgrid[0:h,0:w]/np.array([h,w])[:,None,None]
noise=np.zeros((h,w))
for j in range(9):
    n=2**j
    data=rng.normal(size=(7*n,4*n)).astype('float32')
    noise+=np.array(Image.fromarray(data).resize((w,h),Image.Resampling.BICUBIC))*.62**j
clouds=np.clip(noise*.38+.36,0,1)*np.exp(-((y-.38)/.22)**2)
rgb=np.array([[8,15,16],[19,39,44],[55,94,96],[128,195,174],[229,244,212]])
sky=np.stack([np.interp(y,[0,.22,.4,.52,.64],v) for v in rgb.T],axis=2)
sky+=clouds[:,:,None]*np.array([23,36,34])*(np.abs(x-.5)*2+.23)[:,:,None]
sky-=np.maximum(0,noise-.6)[:,:,None]*np.array([20,17,9])
sky+=rng.normal(size=(h,w,1))*1.8
Image.fromarray(sky.clip(0,255).astype('uint8')).save('apps/web/public/dusk.webp',quality=89)
