# css-gone.py <commit> - which style rules of <commit> are gone from the sheet in hand, and still had a name in them that the
# source uses. Read every line of the second list: a shared list with one dead name in it is kept, only the name goes (LESSONS 802).
import re, subprocess, sys, glob, collections
def rules(t):
    t = re.sub(r'/\*.*?\*/', '', t, flags=re.S); out = []; stack = []; buf = ''; i = 0
    while i < len(t):
        c = t[i]
        if c == '{':
            sel = re.sub(r'\s+', ' ', buf).strip(); buf = ''
            if sel.startswith('@') and not re.match(r'@(font-face|page|property)', sel): stack.append(sel)
            else:
                j = t.index('}', i); out.append((' > '.join(stack), sel, re.sub(r'\s+', ' ', t[i + 1:j]).strip())); i = j
        elif c == '}':
            if stack: stack.pop()
            buf = ''
        elif c == ';' and buf.strip().startswith('@'): buf = ''
        else: buf += c
        i += 1
    return out
names = lambda s: set(re.findall(r'[.#]([A-Za-z_][\w-]*)', s))
old = rules(subprocess.run(['git', 'show', sys.argv[1] + ':styles.css'], capture_output=True, text=True, check=True).stdout)
new = rules(open('styles.css', encoding='utf-8').read())
page = re.sub(r'<style.*?</style>', '', open('index.html', encoding='utf-8').read(), flags=re.S)
words = set(re.findall(r'[A-Za-z_][\w-]*', page + ''.join(open(f, encoding='utf-8').read() for f in glob.glob('src/**/*.js', recursive=True) if '/i18n/' not in f)))
left, same = collections.Counter(new), collections.defaultdict(list)
for r in new: same[(r[0], r[2])].append(names(r[1]))
gone = 0
for r in old:
    if left[r] > 0: left[r] -= 1; continue
    gone += 1; live = {n for n in names(r[1]) if n in words}
    if live and not any(live & s for s in same[(r[0], r[2])]):
        print(('LIST  ' if ':is(' in r[1] or ',' in r[1] else 'one   ') + (r[0] + ' ' if r[0] else '') + r[1][:300], '{', r[2][:140], '}  still used:', ' '.join(sorted(live))[:160])
print(gone, 'rules are gone or changed')
