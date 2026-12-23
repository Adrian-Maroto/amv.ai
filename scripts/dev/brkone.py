import sys, io, subprocess, re, json
tree, listf = sys.argv[1], sys.argv[2]
B=json.load(open(listf))
for b in B:
    p=tree+'/'+b['f']; t=io.open(p,encoding='utf8').read(); c=t.count(b['a'])
    if c!=b.get('n',1): print('CANNOT', b['name'], 'found', c); continue
    io.open(p,'w',encoding='utf8').write(t.replace(b['a'],b['b']))
    try:
        r=subprocess.run(['node','build.mjs'],cwd=tree,capture_output=True,text=True)
        if r.returncode: print('NO BUILD',b['name'],r.stdout[-200:],r.stderr[-200:]); continue
        try: r=subprocess.run(['node','tests/%s.test.mjs'%b['s']],cwd=tree,capture_output=True,text=True,timeout=150); out=re.sub(r'\x1b\[[0-9;]*m','',r.stdout+r.stderr)
        except subprocess.TimeoutExpired as e: out='TIMED OUT '+str(e.stdout)[-300:]
        x=[l.strip()[:110] for l in out.split('\n') if '✗' in l]
        print(('NOTICED ' if x or 'Error' in out or 'TIMED' in out else 'MISSED  ')+b['name']+' -> '+(' | '.join(x[:3]) or ([l for l in out.split('\n') if 'Error' in l] or ['(nothing)'])[0][:160]))
    finally:
        io.open(p,'w',encoding='utf8').write(t)
    sys.stdout.flush()
