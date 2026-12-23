import json,sys,os,subprocess
p=subprocess.check_output(['git','rev-parse','--show-toplevel'],text=True).strip()+'/src/i18n/code-18.json'
d=json.load(open(p))
new=json.load(open(sys.argv[1] if len(sys.argv)>1 else os.path.join(os.environ.get('AMV_SCRATCH','/tmp/amv-dev'),'all.json')))
L="es zh hi ar pt fr de ja ru id bn ur tr vi it ko ta".split()
for k,v in new.items():
    miss=[l for l in L if l not in v]
    assert not miss,(k,miss)
    d[k]={l:v[l] for l in L}
open(p,'w').write(json.dumps(d,ensure_ascii=False,indent=1)+'\n')
print('added',len(new))
