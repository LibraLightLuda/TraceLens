"""Native ONNX check. PIL is only used for decoding and preprocessing detector inputs."""
import pyarrow.parquet as pq, numpy as np, onnxruntime as ort,io, json
from PIL import Image,ImageOps
from pathlib import Path
s=ort.InferenceSession('public/models/smaug.onnx',providers=['CPUExecutionProvider'])
root=Path('.lab')
def score(im):
 w,h=im.size
 scale=min(576,max(528,min(w,h)))/min(w,h)
 a=528/scale
 box=((w-a)/2,(h-a)/2,(w+a)/2,(h+a)/2)
 pixels=np.array(im.resize((528,528),Image.Resampling.BICUBIC,box),dtype=np.float32).transpose(2,0,1)[None]/255.
 return float(1/(1+np.exp(-s.run(None,{'pixels':pixels})[0].flatten()[0])))
out=[]
for src in ['dbreal','ddb','alit2i','alieditreal','aliedit','dailyedit']:
 rows=next(pq.ParquetFile(root/(src+'.parquet')).iter_batches(16,columns=['gen','image']))
 for i,row in enumerate(rows.to_pylist()):
  raw=row['image']
  im=ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert('RGB')
  if i==0:(root/(src+'.'+('jpg' if raw.startswith(b'\xff\xd8') else 'png'))).write_bytes(raw)
  out.append(dict(src=src,index=i,model=row['gen'],score=score(im)))
  (root/'vision.json').write_text(json.dumps(out))
 print(src,[round(x['score'],3) for x in out if x['src']==src],flush=True)
