from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
from json import loads
root=Path('.lab/site')
version=loads(Path('package.json').read_text())['version']
dest=Path('artifacts')
dest.mkdir(exist_ok=True)
target=dest/f'TraceLens-Web-{version}.zip'
with ZipFile(target,'w',ZIP_DEFLATED,compresslevel=1) as out:
 for path in sorted(root.rglob('*')):
  if path.is_file():
   rel=path.relative_to(root).as_posix()
   if rel.split('/')[0] not in {'index.html','assets','models','mark.svg','scene.svg','NOTICE.txt'}:
    raise ValueError('Unexpected file in static build: '+rel)
   out.write(path,rel)
with ZipFile(target) as package:
 assert package.testzip() is None
 assert sha256(b''.join(package.read('models/smaug.part'+str(i)) for i in range(3))).hexdigest()=='982222b91a85102fc7fadfce488c182afd9556f7166343f51606670724b951e6'
 package.extractall('.lab/deploy/dist')
checksum=sha256(target.read_bytes()).hexdigest()
Path(str(target)+'.sha256').write_bytes((checksum+'  '+target.name+'\n').encode('ascii'))
print(target,checksum)

