"""Read a .pptx with the standard library only and print what is in it as JSON:
every part parses, every relationship points at a part that exists, the
slide size, and per slide the picture and each text box with its words,
size, weight, slant, colour, alignment, font and box. Used by
tests/e2e/a-design-becomes-editable-slides.test.mjs."""
import json, sys, zipfile, posixpath
import xml.etree.ElementTree as ET
NS = {'a': 'http://schemas.openxmlformats.org/drawingml/2006/main', 'p': 'http://schemas.openxmlformats.org/presentationml/2006/main',
      'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'rel': 'http://schemas.openxmlformats.org/package/2006/relationships',
      'ct': 'http://schemas.openxmlformats.org/package/2006/content-types'}
z = zipfile.ZipFile(sys.argv[1])
names = set(z.namelist()); out = {'parts': len(names), 'bad_xml': [], 'broken_rels': [], 'slides': []}
for n in names:
    if n.endswith('.xml') or n.endswith('.rels'):
        try: ET.fromstring(z.read(n))
        except Exception as e: out['bad_xml'].append(n)
for n in names:
    if n.endswith('.rels'):
        base = posixpath.dirname(posixpath.dirname(n))
        for r in ET.fromstring(z.read(n)).findall('rel:Relationship', NS):
            t = posixpath.normpath(posixpath.join(base, r.get('Target')))
            if t not in names: out['broken_rels'].append(n + ' -> ' + t)
ct = ET.fromstring(z.read('[Content_Types].xml'))
out['png_type'] = any(d.get('Extension') == 'png' and d.get('ContentType') == 'image/png' for d in ct.findall('ct:Default', NS))
pres = ET.fromstring(z.read('ppt/presentation.xml')); sz = pres.find('p:sldSz', NS); out['size'] = [int(sz.get('cx')), int(sz.get('cy'))]
prels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('ppt/_rels/presentation.xml.rels')).findall('rel:Relationship', NS)}
for sid in pres.find('p:sldIdLst', NS):
    path = posixpath.join('ppt', prels[sid.get('{%s}id' % NS['r'])])
    s = ET.fromstring(z.read(path)); srels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read(posixpath.join(posixpath.dirname(path), '_rels', posixpath.basename(path) + '.rels'))).findall('rel:Relationship', NS)}
    pics = []
    for pic in s.iter('{%s}pic' % NS['p']):
        blip = pic.find('.//a:blip', NS); ext = pic.find('.//a:ext', NS); off = pic.find('.//a:off', NS)
        target = posixpath.normpath(posixpath.join(posixpath.dirname(path), srels[blip.get('{%s}embed' % NS['r'])]))
        pics.append({'media': target, 'png': z.read(target)[:8] == b'\x89PNG\r\n\x1a\n', 'box': [int(off.get('x')), int(off.get('y')), int(ext.get('cx')), int(ext.get('cy'))]})
    boxes = []
    for sp in s.iter('{%s}sp' % NS['p']):
        if sp.find('p:nvSpPr/p:cNvSpPr', NS).get('txBox') != '1': continue
        runs = sp.findall('.//a:r', NS); rp = runs[0].find('a:rPr', NS); fill = rp.find('a:solidFill/a:srgbClr', NS); latin = rp.find('a:latin', NS)
        off = sp.find('.//a:off', NS); ext = sp.find('.//a:ext', NS); algn = sp.find('.//a:pPr', NS)
        boxes.append({'text': '\n'.join(''.join(t.text or '' for t in p.findall('.//a:t', NS)) for p in sp.findall('.//a:p', NS)), 'sz': int(rp.get('sz')), 'b': rp.get('b') == '1', 'i': rp.get('i') == '1',
                      'color': fill.get('val') if fill is not None else None, 'font': latin.get('typeface') if latin is not None else None, 'algn': algn.get('algn') if algn is not None else None,
                      'box': [int(off.get('x')), int(off.get('y')), int(ext.get('cx')), int(ext.get('cy'))]})
    out['slides'].append({'pictures': pics, 'boxes': boxes})
print(json.dumps(out))
