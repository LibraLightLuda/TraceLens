"""Bundle explicit project sources, without local data, credentials or weights."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
dest=Path('artifacts')
dest.mkdir(exist_ok=True)
out=dest/'TraceLens-Source-1.0.0.zip'
paths=[Path(p) for p in ('public/mark.svg','public/scene.svg','public/NOTICE.txt','public/models/LICENSE.txt','index.html','package-lock.json','package.json','tsconfig.json','vite.config.ts','Dockerfile','.dockerignore','.gitignore','.env.example','server.mjs','providers.mjs','Start-TraceLens.ps1','README.md')]
for folder in ('src','scripts','tests','docs'):
 paths.extend(p for p in Path(folder).iterdir() if p.is_file() and p.suffix in ('.ts','.js','.tsx','.json','.txt','.css','.ps1','.mjs','.md','.py'))
with ZipFile(out,'w',ZIP_DEFLATED) as package:
 for p in paths:
  package.write(p,p.as_posix())
with ZipFile(out) as package:
 assert package.testzip() is None
 for key in ['src/english.json','src/trust.txt','docs/VALIDATION.md','README.md','package-lock.json','public/models/LICENSE.txt']:
  assert key in package.namelist()
 print(out,len(package.namelist()),out.stat().st_size)
with ZipFile(dest/'TraceLens-Web-1.0.0.zip') as package:
 assert package.testzip() is None
 assert sha256(b''.join(package.read('models/smaug.part'+str(i)) for i in range(3))).hexdigest()=='982222b91a85102fc7fadfce488c182afd9556f7166343f51606670724b951e6'
 print('Model and static ZIP integrity OK')
