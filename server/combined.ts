import { createApp as kitchenApp } from '../kitchen/server/app';
import { Store } from '../kitchen/server/store';
import { sessionToken } from '../kitchen/server/auth';
import type { Config } from '../kitchen/server/config';
// @ts-expect-error Existing JavaScript calendar backend.
import { createApp as calendarApp } from './app.js';
// @ts-expect-error Existing SQLite calendar store.
import { openStore } from './db.js';
import type { IncomingMessage,ServerResponse } from 'node:http';
import { dateKey,startOfWeek } from '../kitchen/lib/model';
export function createCombined(config:Config) {
  const store=new Store(config.dataDir),calendars=openStore(config.dataDir);
  const calendar=calendarApp(calendars,{authorize:(request:IncomingMessage)=>!!store.session(sessionToken(request,config))});
  if (!store.getMeta('calendar-shopping-imported')) {
    const cells=store.readCells(),weekStart=Number(cells['pref:weekStart']?.value ?? 1);
    const week=dateKey(startOfWeek(new Date(),weekStart));
    const changes=Object.fromEntries(calendars.items('list').filter((item:{done:boolean})=>!item.done).map((item:{id:string;title:string})=>
      [`grocery:${week}:calendar-${item.id}`,{value:{id:`calendar-${item.id}`,name:item.title.slice(0,160),original:item.title,quantity:1,unit:'each',price:0,category:'Other'},stamp:Date.now(),actor:'calendar-import'}]));
    store.writeCells(changes);store.setMeta('calendar-shopping-imported','1');
  }
  const app=kitchenApp(config,store,(request:IncomingMessage,response:ServerResponse)=>calendar.app(request,response));
  return {...app,calendars,syncFeeds:calendar.syncFeeds as ()=>Promise<void>,close:()=>{calendars.close();store.close();}};
}
