import hashlib,json,math
from pathlib import Path
r=json.loads(Path('results/first/records.json').read_text());summary=json.loads(Path('results/first/summary.json').read_text());q=[];packs={}
for i in range(0,len(r),20):
 name=f'{i//20:02d}';b=(json.dumps(r[i:i+20],ensure_ascii=False,separators=(',',':'))+'\n').encode();Path(f'website/packs/{name}.json').write_bytes(b);packs[name]=hashlib.sha256(b).hexdigest()
 for j,c in enumerate(r[i:i+20],i):q.append({'id':c['id'],'ppi':c['ppi'],'pack':name,'ranks':{a:v['rank'] for a,v in c['arms'].items()}})
index={'queries':q,'packs':packs,'summary':summary};b=(json.dumps(index,ensure_ascii=False,separators=(',',':'))+'\n').encode();Path('website/index.json').write_bytes(b);Path('website/release.json').write_text(json.dumps({'index_sha256':hashlib.sha256(b).hexdigest()})+'\n')
