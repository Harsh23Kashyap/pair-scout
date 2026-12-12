import hashlib,json,urllib.request
from pathlib import Path
pin=json.loads(Path('SOURCE_PIN.json').read_text())
p=Path('build/GroundTruth.csv');p.parent.mkdir(exist_ok=True)
if not p.exists():
 url=f"https://huggingface.co/datasets/{pin['dataset']}/resolve/{pin['dataset_revision']}/{pin['dataset_file']}"
 with urllib.request.urlopen(url,timeout=120) as r: body=r.read()
 assert hashlib.sha256(body).hexdigest()==pin['dataset_sha256']
 p.write_bytes(body)
assert hashlib.sha256(p.read_bytes()).hexdigest()==pin['dataset_sha256']
print('Pinned public dataset verified; no authentication used')
