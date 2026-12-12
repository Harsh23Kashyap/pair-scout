import collections,csv,hashlib,io,json,math,re,sys,unicodedata
from pathlib import Path
import numpy as np
out=Path(sys.argv[1] if len(sys.argv)>1 else 'results/first');records=json.loads((out/'records.json').read_text());summary=json.loads((out/'summary.json').read_text());arrays=np.load(out/'score-vectors.npz');manifest=json.loads(Path('STUDY_INPUTS.json').read_text());raw=Path('build/GroundTruth.csv').read_bytes();pin=json.loads(Path('SOURCE_PIN.json').read_text());assert hashlib.sha256(raw).hexdigest()==pin['dataset_sha256'];docs=sorted(csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))),key=lambda r:r['Set_No']);N=len(docs);texts=[' '.join(unicodedata.normalize('NFKC',d['abstract']).split()) for d in docs]
# Rebuild scalar frequencies directly, without importing runner or inverted index.
token_rx=re.compile('[a-z0-9]+');canon=lambda t:''.join(c for c in t.lower() if c in 'abcdefghijklmnopqrstuvwxyz0123456789');counts=[collections.Counter(m.group() for m in token_rx.finditer(t.lower())) for t in texts];lengths=[sum(c.values()) for c in counts];av=sum(lengths)/N;freq=collections.Counter(t for c in counts for t in c);labels=[{canon(m.group()) for m in re.finditer('[a-z0-9]+(?:[-_/][a-z0-9]+)*',t.lower())} for t in texts];hashes={d['Set_No']:hashlib.sha256(t.encode()).hexdigest() for d,t in zip(docs,texts)};assert all(hashes[d['id']]==d['abstract_sha256'] for d in manifest['corpus']);assert len(records)==len(manifest['queries'])==500;assert arrays['entity'].shape==arrays['full'].shape==(500,4220) and arrays['coverage'].shape==(500,4220)
for qi,(q,r) in enumerate(zip(manifest['queries'],records)):
 assert q['id']==r['id'] and q['ppi']==r['ppi'] and q['reference']==r['reference'];parts=q['ppi'].split('>');entity=set(token_rx.findall(' '.join(parts).lower()));full=entity|set(token_rx.findall('according to the abstract what biological functional or physical effects result from'));names=[canon(p) for p in parts];coverage=[sum(p in tokens for p in names) for tokens in labels];assert r['cluster']=='|'.join(sorted(names));assert coverage==arrays['coverage'][qi].tolist()
 scores={}
 for name,tokens in [('entity',entity),('full',full)]:
  coeff={t:math.log1p((N-freq[t]+.5)/(freq[t]+.5)) for t in tokens};values=[sum(coeff[t]*c.get(t,0)*2.5/(c.get(t,0)+1.5*(.25+.75*lengths[i]/av)) for t in sorted(tokens)) for i,c in enumerate(counts)];np.testing.assert_allclose(values,arrays[name][qi],rtol=1e-10,atol=1e-10);scores[name]=values
 for arm,key in [('full_template','full'),('entity_bm25','entity'),('pair_coverage','entity')]:
  order=list(range(N));order.sort(key=lambda i:docs[i]['Set_No']);order.sort(key=lambda i:scores[key][i],reverse=True)
  if arm=='pair_coverage':order.sort(key=lambda i:coverage[i],reverse=True)
  positives={i for i,d in enumerate(docs) if hashes[d['Set_No']]==hashes[q['reference']]};rank=next(i+1 for i,d in enumerate(order) if d in positives);a=r['arms'][arm];assert a['rank']==rank and a['hit1']==(rank<=1) and a['hit5']==(rank<=5) and a['hit10']==(rank<=10);assert a['rr10']==(1/rank if rank<=10 else 0.)
  assert [d['id'] for d in a['top10']]==[docs[i]['Set_No'] for i in order[:10]]
  for saved,i in zip(a['top10'],order[:10]):
   assert saved['ppi']==docs[i]['PPI'] and saved['protein_coverage']==coverage[i] and saved['assigned_reference']==(i in positives);assert abs(saved['score']-scores[key][i])<1e-10
clustered={}
for r in records:clustered.setdefault(r['cluster'],[]).append(r)
keys=sorted(clustered);cnt=np.array([len(clustered[k]) for k in keys]);g=np.array([sum(int(r['arms']['pair_coverage']['hit5'])-int(r['arms']['entity_bm25']['hit5']) for r in clustered[k]) for k in keys]);rng=np.random.Generator(np.random.PCG64(20261212));draws=rng.integers(0,len(keys),size=(10000,len(keys)));boot=g[draws].sum(axis=1)/cnt[draws].sum(axis=1);np.testing.assert_allclose(np.quantile(boot,[.025,.975]),summary['primary_gain_ci'],rtol=1e-12,atol=1e-12)
for arm in ['full_template','entity_bm25','pair_coverage']:
 for metric in ['hit1','hit5','hit10','rr10']:assert abs(sum(r['arms'][arm][metric] for r in records)/500-summary['methods'][arm][metric])<1e-12
fix=sum(r['arms']['pair_coverage']['hit5'] and not r['arms']['entity_bm25']['hit5'] for r in records);loss=sum(not r['arms']['pair_coverage']['hit5'] and r['arms']['entity_bm25']['hit5'] for r in records);assert (summary['queries'],summary['documents'],summary['pair_clusters'],summary['fixes'],summary['regressions'],summary['ties'])==(500,4220,len(keys),fix,loss,500-fix-loss);assert abs(summary['primary_hit5_gain']-(fix-loss)/500)<1e-12
print('Independent scalarBM25 checked4,220,000 scores,2,110,000 coveragevalues,1500fullranks/top10lists and clusterbootstrap')
