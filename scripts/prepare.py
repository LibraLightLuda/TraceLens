from pathlib import Path
import pyarrow.parquet as pq, json, random, csv
root=Path('.lab')
r=random.Random(42)
groups={}
for batch in pq.ParquetFile(root/'en.parquet').iter_batches(2000,columns=['source','label','text','generator']):
 for row in batch.to_pylist():
  domain=row['source'].split(':')[-1]
  if domain not in ['arxiv','gutenberg','europarl','oasst2','docs-python','docs-k8s','piilo','asap2','taskmaster'] or len(row['text'].split())<85: continue
  groups.setdefault((domain,row['label']),[]).append(row)
data=[]
seen=set()
for domain in sorted(set(x[0] for x in groups)):
 count=min(1450,len(groups.get((domain,1),[])),len(groups.get((domain,0),[])))
 for label in [0,1]:
  for i,row in enumerate(r.sample(groups.get((domain,label),[]),count)):
   text=row['text'].strip()[:3600]
   if text in seen: continue
   seen.add(text)
   data.append([('test' if i%5==0 else 'train'),label,row['generator'],text])
print('english',len(data))
ko=pq.read_table(root/'ko.parquet',columns=['text_human','text_ai'])
ko_data=ko.to_pylist()
initial=r.sample(range(len(ko_data)),350)
remaining=sorted(set(range(len(ko_data)))-set(initial))
ko_rows=[ko_data[j] for j in initial+r.sample(remaining,1000)]
for i,row in enumerate(ko_rows):
 for l,k in enumerate(['text_human','text_ai']):
  data.append(['ko' if i<350 else 'hold',l,'unknown',row[k] or ''])
with (root/'mixed.csv').open(encoding='utf8') as f:
 for row in csv.DictReader(f):
  if row['split']=='test' and row['version'] in ('v0','v4','v8','0','4','8'):
   data.append(['hat'+row['version'][-1],int(row['version'][-1]!='0'),'qwen',row['text_clean']])
(root/'data.json').write_text(json.dumps(data,ensure_ascii=False),encoding='utf8')
print(len(data))


