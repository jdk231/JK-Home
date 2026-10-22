import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

async function post(url, body) {
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new Error(`Advisory service returned HTTP ${response.status}.`);
  return response.json();
}

// Query exact lockfile versions, including development and optional packages.
// API contracts: docs.npmjs.com/cli/v11/commands/npm-audit and
// https://google.github.io/osv.dev/post-v1-querybatch/
export async function auditLock(lock, request=post) {
  const packages=new Map();
  for(const [location,entry] of Object.entries(lock.packages||{})) {
    if(!location||!entry.version)continue;
    const name=entry.name||location.split('node_modules/').at(-1);
    if(!name||!location.includes('node_modules/'))throw new Error('Unrecognized dependency in lockfile.');
    packages.set(`${name}@${entry.version}`,{name,version:entry.version});
  }
  const dependencies=[...packages.values()];
  if(!dependencies.length)throw new Error('No pinned dependencies were found.');
  const names=new Map();
  for(const {name,version} of dependencies){if(!names.has(name))names.set(name,new Set());names.get(name).add(version);}
  try {
    const result=await request('https://registry.npmjs.org/-/npm/v1/security/advisories/bulk',Object.fromEntries([...names].map(([name,versions])=>[name,[...versions]])));
    if(!result||Array.isArray(result)||typeof result!=='object')throw new Error('Invalid npm response.');
    const findings=[];
    for(const [name,advisories] of Object.entries(result)) {
      if(!names.has(name)||!Array.isArray(advisories))throw new Error('Incomplete npm response.');
      for(const advisory of advisories){if(!advisory||!advisory.id)throw new Error('Invalid advisory.');findings.push({name,id:String(advisory.id)});}
    }
    return {source:'npm',count:dependencies.length,findings};
  } catch {
    console.log('npm advisory service unavailable; checking exact versions with OSV.');
  }
  const result=await request('https://api.osv.dev/v1/querybatch',{queries:dependencies.map(({name,version})=>({package:{name,ecosystem:'npm'},version}))});
  if(!Array.isArray(result?.results)||result.results.length!==dependencies.length)throw new Error('Incomplete OSV scan; publication is blocked.');
  const findings=[];
  for(let i=0;i<result.results.length;i++){
    const entry=result.results[i];
    if(!entry||typeof entry!=='object'||entry.next_page_token||Object.keys(entry).some(key=>!['vulns','next_page_token'].includes(key)))throw new Error('Incomplete OSV scan; publication is blocked.');
    if(entry.vulns!==undefined&&!Array.isArray(entry.vulns))throw new Error('Invalid OSV response.');
    for(const advisory of entry.vulns||[]){if(typeof advisory?.id!=='string')throw new Error('Invalid OSV advisory.');findings.push({name:dependencies[i].name,id:advisory.id});}
  }
  return {source:'OSV',count:dependencies.length,findings};
}

if(path.resolve(process.argv[1]||'')===fileURLToPath(import.meta.url)) {
  try {
    const result=await auditLock(JSON.parse(readFileSync('package-lock.json','utf8')));
    if(result.findings.length){console.error('Dependency advisories found:',result.findings);process.exitCode=1;}
    else console.log(`Checked ${result.count} pinned dependency versions using ${result.source}: no advisories found.`);
  } catch(error){console.error(error.message);process.exitCode=1;}
}
