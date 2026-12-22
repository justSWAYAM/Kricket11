"""Remove opaque backdrops from the local Cloudinary badge copies."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

root=Path("apps/web/public/badges")
source=Path("data/badge-originals")
source.mkdir(parents=True,exist_ok=True)
for code in "AFG AUS BAN DC ENG IND NZ SA SL WI".split():
    path=root/f"{code}.webp"
    original=source/path.name
    if not original.exists():
        if "A" in Image.open(path).getbands():
            continue
        original.write_bytes(path.read_bytes())
    rgb=np.asarray(Image.open(original).convert("RGB"),dtype=float)
    y,x=np.indices(rgb.shape[:2])
    if code=="AFG":
        # Checkerboard is baked into the source, including its shadow.
        alpha=np.clip(74.4-np.hypot(x-94,y-73.5),0,1)
    elif code=="WI":
        # Keep the gold outline, discard both the white and burgundy mats.
        alpha=np.clip((rgb[:,:,1]-48)/120,0,1)
        alpha[(x<30)|(x>200)|(y<25)|(y>205)]=0
        alpha[nd.binary_fill_holes(alpha>.65)]=1
        rgb=np.maximum(0,rgb-(1-alpha[:,:,None])*[133,41,54])
        rgb/=np.maximum(.01,alpha[:,:,None])
    else:
        # Remove only the exterior white matte, not lettering or shield details.
        distance=255-rgb.min(axis=2)
        coverage=np.clip((distance-12)/({"IND":99,"BAN":148,"SL":140}.get(code,195)),0,1)
        if code not in ("ENG","NZ"):
            mask=nd.binary_fill_holes(coverage>.6)
            coverage[mask]=1
        if code=="SA":
            coverage[12:69,68:163]=1
        if code=="SL":
            coverage[12:218,12:218]=1
        alpha=coverage
        rgb=255-(255-rgb)/np.maximum(alpha[:,:,None],.01)
        if code=="AUS":
            rgb[y>168]=[226,238,230]
    result=Image.fromarray(np.dstack((rgb,255*alpha)).clip(0,255).astype("uint8"))
    result=result.crop(result.getbbox()).convert("RGBA")
    assert result.getextrema()[3]==(0,255),code
    result.save(path,lossless=True)
