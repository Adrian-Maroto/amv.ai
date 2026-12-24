/* node scripts/dev/said.mjs file-with-one-sentence-a-line   (from the root, after a build): which are in all 17 packs (es shown), which are missing */
import { readFileSync } from 'fs';
const L='es zh hi ar pt fr de ja ru id bn ur tr vi it ko ta'.split(' '), R='public/i18n/';
const P=Object.fromEntries(L.map(l=>[l,JSON.parse(readFileSync(R+l+'.json','utf8'))]));
for(const en of readFileSync(process.argv[2],'utf8').split('\n').filter(Boolean)){
  const miss=L.filter(l=>P[l][en]===undefined);
  console.log((miss.length? (miss.length===17?'-- ':'!! '+miss.join(',')+' '):'ok ')+en+(miss.length?'':'  ['+P.es[en]+' | '+P.de[en]+']'));
}
