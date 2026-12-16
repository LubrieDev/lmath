// Local documentation/release gate. No network or repository mutations.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const walk = dir => fs.readdirSync(dir, {withFileTypes:true}).flatMap(e =>
  e.isDirectory() ? walk(path.join(dir,e.name)) : [path.join(dir,e.name)]);
const files = ['README.md', 'CONTRIBUTING.md', ...walk(path.join(root,'docs')),
  ...walk(path.join(root,'releases'))].filter(p=>p.endsWith('.md')).map(p=>path.resolve(root,p));
function prose(file) {
  let fence = null;
  return fs.readFileSync(file,'utf8').split(/\r?\n/).filter(line=> {
    const f=line.match(/^\s*(`{3,}|~{3,})/);
    if(f) { if(!fence) fence=f[1]; else if(f[1][0]===fence[0] && f[1].length>=fence.length) fence=null; return false; }
    return !fence;
  }).join('\n');
}
function anchors(file) {
  const out=new Set(), counts=new Map();
  for(const m of prose(file).matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
    const slug=m[1].toLowerCase().replace(/<[^>]*>/g,'').replace(/[^\p{L}\p{N}\p{M}\s_-]/gu,'').replace(/ /g,'-');
    const n=counts.get(slug)||0; counts.set(slug,n+1); out.add(slug+(n?'-'+n:''));
  }
  // Explicit anchors (`<a id="x"></a>`) let a collapsible section be a link target.
  for(const m of prose(file).matchAll(/<a\s[^>]*\b(?:id|name)="([^"]+)"/g)) out.add(m[1]);
  return out;
}
const errors=[], graph=new Map(); let links=0;
const scripts=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).scripts;
for(const file of files) {
  graph.set(file, new Set());
  if(!/^[A-Za-z0-9._-]+$/.test(path.basename(file))) errors.push(`${file}: use an English, space-free filename`);
  const text=prose(file);
  // Commands also occur inside examples. Do not execute them: some rewrite fixtures.
  for(const m of fs.readFileSync(file,'utf8').matchAll(/\bnpm run ([A-Za-z][A-Za-z0-9:_-]*)/g)) {
    if(!Object.hasOwn(scripts,m[1])) errors.push(`${file}: unknown npm script: ${m[1]}`);
  }
  const destinations=[...text.matchAll(/\[[^\]\r\n]*\]\((<[^>]+>|[^\s)]+)(?:\s+"[^"]*")?\)/g)].map(m=>m[1]);
  destinations.push(...[...text.matchAll(/<(?:img|a)\b[^>]*\b(?:src|href)="([^"]+)"/g)].map(m=>m[1]));
  for(const d of destinations) {
    const dest=d.replace(/^<|>$/g,'');
    if(/^(?:[a-z]+:|\/\/)/i.test(dest)) continue;
    const [rel,hash]=dest.split('#');
    const target=rel?path.resolve(path.dirname(file),decodeURIComponent(rel)):file;
    links++;
    if(!target.startsWith(root+path.sep)) errors.push(`${file}: link leaves the repository: ${dest}`);
    else if(/^(?:tmp|\.dev|3D)[\\/]/.test(path.relative(root,target))) errors.push(`${file}: private dependency: ${dest}`);
    else if(!fs.existsSync(target)) errors.push(`${file}: missing ${dest}`);
    else {
      if(target.endsWith('.md')) graph.get(file).add(target);
      if(hash && target.endsWith('.md') && !anchors(target).has(decodeURIComponent(hash))) errors.push(`${file}: missing heading ${dest}`);
    }
  }
}
// Every public guide/release must be discoverable from the project entry page.
// Cycles and self-links do not make an otherwise orphaned document reachable.
const reachable=new Set(), pending=[path.join(root,'README.md')];
while(pending.length) {
  const file=pending.pop();
  if(reachable.has(file)) continue;
  reachable.add(file);
  pending.push(...(graph.get(file) || []));
}
for(const file of files) {
  if(!reachable.has(file)) errors.push(`${file}: unreachable from README.md; link it from the documentation or release index`);
}
const json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const manifest=json('manifest.json'), pkg=json('package.json'), lock=json('package-lock.json'), versions=json('versions.json');
if([pkg.version,lock.version,lock.packages[''].version].some(v=>v!==manifest.version)) errors.push('Release versions differ across manifest/package/lockfile.');
if(versions[manifest.version]!==manifest.minAppVersion) errors.push('versions.json does not match the release minimum app version.');
if(!fs.existsSync(path.join(root,`releases/release-${manifest.version}.md`))) errors.push('Current release notes are missing.');
console.log(`${files.length} English-named Markdown files; ${links} local links; release ${manifest.version}.`);
if(errors.length) {console.error(errors.join('\n'));process.exitCode=1;}
else console.log('Documentation links, headings, navigation, npm scripts, filenames and release metadata passed.');
