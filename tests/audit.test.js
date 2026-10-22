import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditLock } from '../scripts/audit.mjs';
const lock={packages:{'':{name:'home-planner',version:'1.0.0'},'node_modules/example':{version:'1.2.3'},'node_modules/outer/node_modules/@scope/inner':{version:'2.0.0'}}};
test('advisory scan covers exact nested/scoped versions and preserves npm findings',async()=>{
  const result=await auditLock(lock,async(url,body)=>{
    assert.match(url,/registry\.npmjs\.org/);assert.deepEqual(body,{'example':['1.2.3'],'@scope/inner':['2.0.0']});
    return {example:[{id:123,severity:'low'}]};
  });
  assert.equal(result.source,'npm');assert.equal(result.findings[0].id,'123');
});
test('npm outage falls back to a complete OSV scan and cannot hide reported vulnerabilities',async()=>{
  const request=async(url,body)=>{if(url.includes('npmjs'))throw new Error('timeout');assert.equal(body.queries[1].package.name,'@scope/inner');return {results:[{}, {vulns:[{id:'GHSA-test-only'}]}]};};
  const result=await auditLock(lock,request);assert.equal(result.source,'OSV');assert.equal(result.findings[0].id,'GHSA-test-only');
  assert.deepEqual((await auditLock(lock,async(url)=>{if(url.includes('npmjs'))throw new Error('timeout');return {results:[{},{}]};})).findings,[]);
});
test('advisory scan fails closed on unavailable, incomplete or paginated responses',async()=>{
  await assert.rejects(auditLock(lock,async()=>{throw new Error('unavailable');}));
  for(const results of [[{}],[{}, {next_page_token:'more'}],[{}, {error:'unavailable'}]])await assert.rejects(auditLock(lock,async(url)=>{if(url.includes('npmjs'))throw new Error('timeout');return {results};}));
  await assert.rejects(auditLock({packages:{}},async()=>({})));
});
