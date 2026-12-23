import json,re,sys,os
OUT=os.path.join(os.environ.get('AMV_SCRATCH','/tmp/amv-dev'),'all.json')
L="es zh hi ar pt fr de ja ru id bn ur tr vi it ko ta".split()
SCRIPT={'zh':r'[\u4e00-\u9fff]','hi':r'[\u0900-\u097f]','ar':r'[\u0600-\u06ff]','ja':r'[\u3040-\u30ff\u4e00-\u9fff]','ru':r'[\u0400-\u04ff]','bn':r'[\u0980-\u09ff]','ur':r'[\u0600-\u06ff]','ko':r'[\uac00-\ud7af]','ta':r'[\u0b80-\u0bff]'}
new={}
for f in sys.argv[1:]:
    blocks=open(f,encoding='utf8').read().split('\n@ ')
    blocks[0]=blocks[0][2:]
    for b in blocks:
        rows=[r for r in b.rstrip('\n').split('\n')]
        en,tr=rows[0],rows[1:]
        assert len(tr)==17,(f,en,len(tr))
        assert en not in new,('twice',en)
        ph=sorted(re.findall(r"\{[\w:]+\}",en))
        for l,t in zip(L,tr):
            assert t.strip()==t and t,(en,l,t)
            assert sorted(re.findall(r"\{[\w:]+\}",t))==ph,(en,l,t)
            if l in SCRIPT and not re.search(SCRIPT[l],t): print('no own letters',l,en,'=>',t)
            if '"' in t and '"' not in en: print('straight quote',l,t)
            ends=lambda s: s.rstrip()[-1] in '.?:!…。？：؟۔।।！；)'
            if ends(en)!=ends(t): print('ending differs',l,en,'=>',t)
        new[en]=dict(zip(L,tr))
print(len(new))
os.makedirs(os.path.dirname(OUT),exist_ok=True)
json.dump(new,open(OUT,'w'),ensure_ascii=False,indent=1)
