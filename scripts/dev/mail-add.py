import sys,io,re,json
root,files=sys.argv[1],sys.argv[2:]
L="en es zh hi ar pt fr de ja ru id bn ur tr vi it ko ta".split()
SC={'zh':r'[\u4e00-\u9fff]','hi':r'[\u0900-\u097f]','ar':r'[\u0600-\u06ff]','ja':r'[\u3040-\u30ff\u4e00-\u9fff]','ru':r'[\u0400-\u04ff]','bn':r'[\u0980-\u09ff]','ur':r'[\u0600-\u06ff]','ko':r'[\uac00-\ud7af]','ta':r'[\u0b80-\u0bff]'}
p=root+'/src/worker/76-email-words.js'; s=io.open(p,encoding='utf8').read()
rows=[]
for f in files:
    bl=io.open(f,encoding='utf8').read().strip('\n').split('\n@ '); bl[0]=bl[0][2:]
    for b in bl:
        r=b.split('\n'); key,t=r[0],r[1:]; assert len(t)==18,(key,len(t))
        ph=sorted(re.findall(r'\{\w+\}',t[0]))
        for l,x in zip(L,t):
            assert x.strip()==x and x,(key,l)
            assert sorted(re.findall(r'\{\w+\}',x))==ph,(key,l,x)
            if l in SC and not re.search(SC[l],x): print('no own letters',key,l,x)
            if l not in ('en','es','pt','fr','de','it','id','tr','vi') and re.search(r'\b[a-z]{4,}\b',re.sub(r'\{\w+\}','',x)): print('latin word',key,l,x)
        assert '"%s"'%key not in s,('there already',key)
        rows.append(' "%s": {\n'%key+',\n'.join('  "%s": %s'%(l,json.dumps(x,ensure_ascii=False)) for l,x in zip(L,t))+'\n }')
a='\n }\n};\nfunction _ew(lang, key, vars) {'; assert s.count(a)==1
s=s.replace(a,'\n },\n'+',\n'.join(rows)+'\n};\nfunction _ew(lang, key, vars) {')
io.open(p,'w',encoding='utf8').write(s); print(len(rows),'rows added')
