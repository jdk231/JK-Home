import { createCombined } from './combined';
import { readConfig } from '../kitchen/server/config';
import { mkdirSync,existsSync,readdirSync,rmSync,renameSync } from 'node:fs';
import path from 'node:path';
process.umask(0o077);
const config=readConfig(),app=createCombined(config);
app.server.listen(config.port,config.host,()=>{
  console.log(`Home Planner ready at ${config.origin}`);
  if(app.setupCode)console.log(`FIRST-TIME SETUP CODE: ${app.setupCode}\nUse this code to create the owner account. It changes on restart until setup is finished.`);
  void app.syncFeeds().catch(()=>console.error('Calendar refresh failed. Retry in calendar settings.'));
});
// SQLite snapshots include accounts and private calendar links. Keep backups private.
function backup(){try{
  app.store.backup();
  const folder=path.join(config.dataDir,'backups');mkdirSync(folder,{recursive:true,mode:0o700});
  const date=new Date().toISOString().slice(0,10);
  for(const [name,db] of [['kitchen',app.store.db],['calendar',app.calendars.db]] as const){
    const target=path.join(folder,`${name}-${date}.sqlite`),temp=`${target}.tmp`;
    rmSync(temp,{force:true});db.prepare('VACUUM INTO ?').run(temp);
    if(existsSync(target))rmSync(target);renameSync(temp,target);
    for(const file of readdirSync(folder).filter(file=>file.startsWith(`${name}-`)&&file.endsWith('.sqlite')).sort().reverse().slice(30))rmSync(path.join(folder,file));
  }
  console.log('Household database backups saved.');
}catch{console.error('Backup failed. Check free space and data directory permissions.');}}
backup();
const backups=setInterval(backup,86400_000);backups.unref();
const sync=setInterval(()=>void app.syncFeeds().catch(()=>console.error('Calendar refresh failed.')),15*60_000);sync.unref();
for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>{
  clearInterval(backups);clearInterval(sync);
  app.server.close(()=>{backup();app.close();process.exit(0);});setTimeout(()=>process.exit(1),10_000).unref();
});
