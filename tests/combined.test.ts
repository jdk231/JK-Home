import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createCombined } from '../server/combined';
import { readConfig } from '../kitchen/server/config';
import { STARTER_RECIPES } from '../kitchen/lib/recipes';
import { mealEvents } from '../kitchen/lib/calendar-meals';
import { groceries } from '../kitchen/lib/model';
import { backupValues } from '../kitchen/lib/backup';
// @ts-expect-error Existing JavaScript calendar database.
import { openStore } from '../server/db.js';

test('one household session protects both APIs; meal plans feed calendar and shopping',async()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'jk-home-test-'));
  const oldCalendar=openStore(dir);
  oldCalendar.db.prepare('INSERT INTO items VALUES (?,?,?)').run('legacy-item','list',JSON.stringify({title:'Paper towels',done:false}));oldCalendar.close();
  const config=readConfig({DATA_DIR:dir,APP_ORIGIN:'http://localhost:3131'}),app=createCombined(config);
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const port=(app.server.address() as import('node:net').AddressInfo).port;
  const call=(url:string,cookie='',method='GET',body?:unknown,origin=config.origin)=>fetch(`http://127.0.0.1:${port}${url}`,{method,headers:{cookie,Origin:origin,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  try{
    for(const url of ['/api/calendar/state','/api/calendar/auth','/api/calendar/events?from=2026-10-19&to=2026-10-26','/api/sync'])assert.equal((await call(url)).status,401);
    const setup=await call('/api/setup','','POST',{code:app.setupCode,name:'Owner',username:'owner',password:'test-only-password-12345'});
    assert.equal(setup.status,201);const cookie=setup.headers.get('set-cookie')!.split(';')[0];
    const state=await (await call('/api/calendar/state',cookie)).json();
    assert.equal(state.calendars[0].name,'Family');
    assert.equal((await call('/api/calendar/login',cookie,'POST',{password:'anything'})).status,404);
    assert.equal((await call('/api/calendar/settings',cookie,'PUT',state.settings,'https://attacker.example')).status,403);
    assert.equal((await call('/api/calendar/settings',cookie,'PUT',{...state.settings,household:'Combined home'})).status,200);
    const event=await call('/api/calendar/events',cookie,'POST',{calendarId:state.calendars[0].id,title:'Short appointment',start:'2026-10-20T10:00:00-05:00',end:'2026-10-20T10:15:00-05:00',allDay:false,recurrence:'none'});
    assert.equal(event.status,201,await event.text());
    const expanded=await (await call('/api/calendar/events?from=2026-10-19&to=2026-10-26',cookie)).json();
    assert.equal(expanded.errors.length,0);assert.equal(expanded.events[0].title,'Short appointment');
    const recipe=STARTER_RECIPES[0];
    assert.equal((await call('/api/sync',cookie,'POST',{'slot:2026-10-20:Dinner':{value:{recipeId:recipe.id,servings:recipe.servings},stamp:Date.now(),actor:'test'}})).status,200);
    const cells=(await(await call('/api/sync',cookie)).json()).cells;
    const imported=Object.entries(cells).filter(([key])=>key.startsWith('grocery:'));
    assert.equal(imported.length,1);assert.equal((imported[0][1] as {value:{name:string}}).value.name,'Paper towels');
    assert.ok(backupValues({app:'Meal Plan App',version:1,cells})['slot:2026-10-20:Dinner']);
    assert.ok(backupValues({app:'Home Planner',version:1,cells})['slot:2026-10-20:Dinner']);
    const meals=mealEvents(cells);assert.equal(meals.length,1);assert.equal(meals[0].title,`Dinner · ${recipe.title}`);assert.equal(meals[0].start,'2026-10-20');assert.equal(meals[0].end,'2026-10-21');
    assert.ok(groceries(cells,['2026-10-20'],STARTER_RECIPES,[],true).length>0);
    assert.equal(mealEvents({...cells,[`recipe:${recipe.id}`]:{value:null,stamp:Date.now(),actor:'test'}}).length,0);
    assert.equal((await call('/api/logout',cookie,'POST')).status,200);
    assert.equal((await call('/api/calendar/state',cookie)).status,401);
  }finally{await new Promise<void>(resolve=>app.server.close(()=>resolve()));app.close();rmSync(dir,{recursive:true,force:true});}
});
