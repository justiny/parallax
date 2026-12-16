# Compile Mapzen elevation tiles into a packed elevation / sunlight / occlusion field.
from pathlib import Path
import subprocess, math, concurrent.futures
import numpy as np
from PIL import Image
import scipy.ndimage as ndi

cache=Path("scratch/terrain")
cache.mkdir(parents=True,exist_ok=True)
def tile(xy):
    x,y=xy
    f=cache/f"{x}_{y}.png"
    if not f.exists():
        subprocess.run(["curl","-fSsL","--retry","2",f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{x}/{y}.png","-o",str(f)],check=True)
    a=np.asarray(Image.open(f)).astype(np.float32)
    return a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768

x0,y0,n=2122,1454,9
with concurrent.futures.ThreadPoolExecutor(8) as ex:
    H=np.block([list(ex.map(tile,[(x,y) for x in range(x0,x0+n)])) for y in range(y0,y0+n)])
step=40075/4096*np.cos(np.deg2rad(45.9))*1000/256
print(H.min(),H.max(),step,flush=True)
np.save("scratch/heights",H)
# The light travels from east to west at dawn. Accumulate a horizon with a soft penumbra.
light=np.zeros_like(H)
for angle in [4,7,10,13]:
    fall=math.tan(math.radians(angle))*step
    ramp=np.arange(len(H))*fall
    peak=np.maximum.accumulate((H-ramp)[:,::-1],axis=1)[:,::-1]+ramp
    light+=np.exp((H-peak)/85)*.25
ao=np.zeros_like(H)
for s in [2,6,16,32,96]:
    ao+=np.clip((ndi.uniform_filter(H,s*2+1)-H)/(s*step),-1,1)
h=np.rint(H).astype("u2")
data=np.stack([h>>8,h&255,np.round(light*24)*10,np.round(np.clip(128-ao*115,0,255)/10)*10],2).astype('uint8')
Image.fromarray(data[384:1920,:1536]).save("public/maps/alps.png")

# Collision grid at 80 m spacing. A separate scalar grid avoids precision
# loss from browser alpha premultiplication in the packed lighting data.
def clearance_grid(heights):
    grid=ndi.maximum_filter(heights,3)[384:1920:3,:1536:3]
    np.rint(grid/20).astype("uint8").tofile("public/maps/clearance.bin")
clearance_grid(H)
