"""Letters of a wrong alphabet inside a translation."""
import json, re, sys
import os
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.environ.get('AMV_SCRATCH', '/tmp/amv-dev'), 'all.json')))
OWN = {'zh': r'\u4e00-\u9fff\u3400-\u4dbf', 'hi': r'\u0900-\u097f', 'ar': r'\u0600-\u06ff', 'ja': r'\u3040-\u30ff\u4e00-\u9fff\u30fc\u3005', 'ru': r'\u0400-\u04ff', 'bn': r'\u0980-\u09ff',
       'ur': r'\u0600-\u06ff', 'ko': r'\uac00-\ud7af\u1100-\u11ff\u3130-\u318f', 'ta': r'\u0b80-\u0bff'}
LAT = r'A-Za-z\u00c0-\u024f\u1e00-\u1eff'
ALL = ''.join(OWN.values())
n = 0
for en, tr in d.items():
    for l, t in tr.items():
        own = OWN.get(l, '')
        for ch in t:
            if re.match('[' + ALL + ']', ch) and not (own and re.match('[' + own + ']', ch)) and ch not in '।':
                print('FOREIGN', l, repr(ch), hex(ord(ch)), '|', t[:90]); n += 1; break
        if l == 'ru':
            for w in re.findall(r'[\w]+', t):
                if re.search('[' + LAT + ']', w) and re.search(r'[\u0400-\u04ff]', w): print('MIXED', l, w, '|', t[:80]); n += 1
            if re.search(r'[іїєґўћђ]', t): print('UKR?', t[:90]); n += 1
        if l in ('es', 'pt', 'fr', 'de', 'id', 'tr', 'vi', 'it'):
            if re.search(r'[\u0400-\u04ff\u0370-\u03ff]', t): print('NONLATIN', l, t[:90]); n += 1
        if '  ' in t: print('DOUBLE SPACE', l, t[:80]); n += 1
        if l == 'de' and re.search(r'\b(du|dein\w*|dir|dich|versuch es|melde dich|gib)\b', t): print('INFORMAL', t[:100]); n += 1
        if l == 'ru' and re.search(r'\b(ты|твой|твоя|тебя|тебе)\b', t): print('INFORMAL ru', t[:100]); n += 1
        if l == 'fr' and re.search(r'\b(tu|ton|ta|tes|toi)\b', t): print('INFORMAL fr', t[:100]); n += 1
print('slips:', n)
