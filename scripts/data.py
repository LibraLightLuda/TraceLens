from pathlib import Path
import concurrent.futures as cf, urllib.request as u, shutil
root=Path('.lab')
root.mkdir(exist_ok=True)
base='https://huggingface.co/datasets/'
urls={'en.parquet':base+'nakas/gpttrace-text-train/resolve/3f31325869bfc5414c1e8c713a6a4fd75b3eebb7/permissive/train.parquet','ko.parquet':base+'ko-human-ai/ko-human-ai/resolve/c08966cc00ca2662e92baa74ae505dc3ec2bd3b7/data/train-00000-of-00001.parquet','mixed.csv':base+'HAT-Baselines/HAT-Bench/resolve/3a278fa232d2f9bc48d41863c95dad9d9706e83e/essays_qwen3-8b.csv','C.jpg':'https://raw.githubusercontent.com/contentauth/c2pa-rs/main/sdk/tests/fixtures/C.jpg'}
for src in ['dbreal','ddb','alieditreal','aliedit','dailyedit','alit2i']:
 urls[src+'.parquet']=base+'nakas/gpttrace-img-v2/resolve/8eaf7822767bf65b670880c8c824546e0d68e8f1/ext/'+src+'-0000.parquet'
def get(pair):
 path,url=pair
 if (root/path).exists():return
 with u.urlopen(url,timeout=100) as r, (root/(path+'.tmp')).open('wb') as f:shutil.copyfileobj(r,f)
 (root/(path+'.tmp')).replace(root/path)
 print(path,flush=True)
if __name__=='__main__':
 with cf.ThreadPoolExecutor(5) as pool:list(pool.map(get,urls.items()))
