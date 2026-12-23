import re,sys,glob,collections
out=collections.OrderedDict()
for f in sorted(glob.glob(sys.argv[1]+'/suites*.txt')):
    h=''; L=open(f,encoding='utf8',errors='replace').read().split('\n')
    for i,l in enumerate(L):
        m=re.search(r'━━━ (\S+)',l)
        if m: h=m.group(1)
        if '✗' in l:
            m=re.search(r'✗\s+(\S+\.test\.mjs)',l)
            if m: out.setdefault(m.group(1),[]); continue
            t=l.strip(); g=L[i+1].strip()[:int(sys.argv[2]) if len(sys.argv)>2 else 260] if i+1<len(L) else ''
            if h: 
                v=out.setdefault(h,[])
                if t not in [x[0] for x in v]: v.append((t,g))
for k,v in out.items():
    print('==',k)
    for t,g in v: print('   ',t[:200]); print('        ',g)
