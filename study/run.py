import collections,csv,hashlib,io,json,math,re,sys,unicodedata,zipfile
from pathlib import Path
import numpy as np
pin=json.loads(Path('SOURCE_PIN.json').read_text());raw=Path('build/GroundTruth.csv').read_bytes();assert hashlib.sha256(raw).hexdigest()==pin['dataset_sha256'];source=list(csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))));manifest=json.loads(Path('STUDY_INPUTS.json').read_text());docs=sorted(source,key=lambda r:r['Set_No']);N=len(docs);texts=[' '.join(unicodedata.normalize('NFKC',r['abstract']).split()) for r in docs];hashes=[hashlib.sha256(t.encode()).hexdigest() for t in texts];expected={r['id']:r['abstract_sha256'] for r in manifest['corpus']};assert all(expected[r['Set_No']]==h for r,h in zip(docs,hashes));tokenize=lambda t:re.findall(r'[a-z0-9]+',t.lower());canonical=lambda t:re.sub(r'[^a-z0-9]','',t.lower());terms=[collections.Counter(tokenize(t)) for t in texts];lengths=np.array([sum(c.values()) for c in terms]);avg=float(lengths.mean());inverted={}
for i,c in enumerate(terms):
 for t,n in c.items():inverted.setdefault(t,[]).append((i,n))
entitysets=[{canonical(t) for t in re.findall(r'[a-z0-9]+(?:[-_/][a-z0-9]+)*',s.lower())} for s in texts];idpos={r['Set_No']:i for i,r in enumerate(docs)};queries=manifest['queries'];entityscores=[];fullscores=[];coverages=[];records=[]
def score(tokens):
 out=np.zeros(N)
 for t in sorted(set(tokens)):
  hits=inverted.get(t,[]);df=len(hits);idf=math.log(1+(N-df+.5)/(df+.5))
  for i,f in hits:out[i]+=idf*f*2.5/(f+1.5*(.25+.75*lengths[i]/avg))
 return out
for q in queries:
 proteins=q['ppi'].split('>');qt=tokenize(' '.join(proteins));entity=score(qt);full=score(tokenize('According to the abstract what biological functional or physical effects result from')+qt);names=[canonical(p) for p in proteins];coverage=np.array([sum(name in eset for name in names) for eset in entitysets],dtype=np.uint8);entityscores.append(entity);fullscores.append(full);coverages.append(coverage);positive={i for i,h in enumerate(hashes) if h==expected[q['reference']]};arms={}
 for name,scores in [('full_template',full),('entity_bm25',entity),('pair_coverage',entity)]:
  order=sorted(range(N),key=lambda i:(-int(coverage[i]),-float(scores[i]),docs[i]['Set_No']) if name=='pair_coverage' else (-float(scores[i]),docs[i]['Set_No']));rank=next(j+1 for j,i in enumerate(order) if i in positive);arms[name]={'rank':rank,'hit1':rank<=1,'hit5':rank<=5,'hit10':rank<=10,'rr10':1/rank if rank<=10 else 0.,'top10':[{'id':docs[i]['Set_No'],'ppi':docs[i]['PPI'],'score':float(scores[i]),'protein_coverage':int(coverage[i]),'assigned_reference':i in positive} for i in order[:10]]}
 records.append({'id':q['id'],'ppi':q['ppi'],'reference':q['reference'],'cluster':'|'.join(sorted(names)),'arms':arms})
clusters=sorted({r['cluster'] for r in records});grouped=[[r for r in records if r['cluster']==c] for c in clusters];counts=np.array([len(rs) for rs in grouped]);gains=np.array([sum(int(r['arms']['pair_coverage']['hit5'])-int(r['arms']['entity_bm25']['hit5']) for r in rs) for rs in grouped]);draws=np.random.default_rng(20261212).integers(0,len(clusters),size=(10000,len(clusters)));boots=gains[draws].sum(axis=1)/counts[draws].sum(axis=1);methods={name:{key:float(np.mean([r['arms'][name][key] for r in records])) for key in ['hit1','hit5','hit10','rr10']} for name in ['full_template','entity_bm25','pair_coverage']};fix=sum(r['arms']['pair_coverage']['hit5'] and not r['arms']['entity_bm25']['hit5'] for r in records);loss=sum(not r['arms']['pair_coverage']['hit5'] and r['arms']['entity_bm25']['hit5'] for r in records);summary={'queries':len(records),'documents':N,'pair_clusters':len(clusters),'methods':methods,'primary_hit5_gain':methods['pair_coverage']['hit5']-methods['entity_bm25']['hit5'],'primary_gain_ci':np.quantile(boots,[.025,.975]).tolist(),'fixes':fix,'regressions':loss,'ties':len(records)-fix-loss};out=Path(sys.argv[1] if len(sys.argv)>1 else 'results/first');out.mkdir(parents=True,exist_ok=True);(out/'records.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n');(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
# Stable ZIP metadata keeps full score-vector proof reproducible byte for byte.
with zipfile.ZipFile(out/'score-vectors.npz','w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for name,a in [('entity',np.array(entityscores)),('full',np.array(fullscores)),('coverage',np.array(coverages))]:
  b=io.BytesIO();np.save(b,a,allow_pickle=False);info=zipfile.ZipInfo(name+'.npy',date_time=(1980,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,b.getvalue(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
print(json.dumps(summary,indent=2))
