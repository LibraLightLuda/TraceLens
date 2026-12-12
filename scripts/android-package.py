"""Verify embedded model and package explicit build sources, never signing material."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED,ZIP_STORED
from hashlib import sha256
import json
dest=Path("artifacts")
apk=dest/"TraceLens-Android-v1.0.0.apk"
with ZipFile(apk) as f:
 assert f.testzip() is None
 name="assets/models/smaug.onnx"
 assert f.getinfo(name).compress_type==ZIP_STORED
 assert sha256(f.read(name)).hexdigest()=="982222b91a85102fc7fadfce488c182afd9556f7166343f51606670724b951e6"
 assert b'TraceLens' in f.read('assets/index.html')
 assert any(i.endswith('.wasm') and 'c2pa' in i for i in f.namelist())
 assert all('lib/'+abi+'/libonnxruntime.so' in f.namelist() for abi in ('arm64-v8a','x86_64'))
 assert not any(n.endswith(('.p12','.keystore','.jks','.env','.parquet')) for n in f.namelist())
 print([(i.filename,i.compress_size) for i in sorted(f.infolist(),key=lambda i:i.compress_size,reverse=True)[:10]])
assert sha256(apk.read_bytes()).hexdigest()==(dest/(apk.name+'.sha256')).read_text().split()[0].lower()
import source
out=dest/'TraceLens-Android-Source-v1.0.0.zip'
with ZipFile(out,'w',ZIP_DEFLATED) as package,ZipFile(source.out) as web:
 for n in web.namelist():package.writestr(n,web.read(n))
 for name in ['.gitignore','build-apk.ps1','app/build.gradle','build.gradle','settings.gradle','gradle.properties','gradlew','gradlew.bat','gradle/wrapper/gradle-wrapper.properties','gradle/wrapper/gradle-wrapper.jar']:
  package.write(Path('android')/name)
 for p in Path('android/app/src').rglob('*'):
  if p.is_file() and p.suffix in {'.xml','.java'}:package.write(p)
 package.write('tests/CheckVision.java')
with ZipFile(out) as package:
 assert package.testzip() is None
 print(out,len(package.namelist()),out.stat().st_size)
