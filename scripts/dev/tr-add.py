import glob,json,os,subprocess,sys
# A sentence that is there already is changed where it stands. A new one goes into the newest file, and a file
# that has reached a megabyte is followed by the next: one of six megabytes was more than AMV's own cloud
# computer takes in one piece (LESSONS 806).
root=subprocess.check_output(['git','rev-parse','--show-toplevel'],text=True).strip()+'/src/i18n/'
files={p:json.load(open(p)) for p in sorted(glob.glob(root+'code-*.json')) if os.path.basename(p)>='code-18'}
new=json.load(open(sys.argv[1] if len(sys.argv)>1 else os.path.join(os.environ.get('AMV_SCRATCH','/tmp/amv-dev'),'all.json')))
L="es zh hi ar pt fr de ja ru id bn ur tr vi it ko ta".split()
text=lambda d:json.dumps(d,ensure_ascii=False,indent=1)+'\n'
last=max(files); size=len(text(files[last]).encode()); touched=set()
for k,v in new.items():
    miss=[l for l in L if l not in v]
    assert not miss,(k,miss)
    p=next((f for f in files if k in files[f]),None)
    if p is None:
        if size>1_000_000:
            last=root+'code-%02d.json'%(int(last[-7:-5])+1); files[last]={}; size=0
        p=last; size+=len(text({k:v}).encode())
    files[p][k]={l:v[l] for l in L}; touched.add(p)
for p in sorted(touched): open(p,'w').write(text(files[p]))
print('added',len(new),'in',', '.join(os.path.basename(p) for p in sorted(touched)))
