'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {worker,start}=require('../lib/studio-pending');

test('status worker stays off outside production and without provider access',()=>{
 for(const env of [{},{NODE_ENV:'production'},{MUSICAPI_API_KEY:'fixture'},{RENDER:'true',LAE_REVIEW_ENVIRONMENT:'1',MUSICAPI_API_KEY:'fixture'},{NODE_ENV:'production',STUDIO_PENDING_WORKER_ENABLED:'false',MUSICAPI_API_KEY:'fixture'}]){
  assert.equal(start({},env),undefined);
 }
 const timer=start({},{RENDER:'true',MUSICAPI_API_KEY:'fixture'});
 try{assert.equal(timer.hasRef(),false);}finally{clearInterval(timer);}
});

test('background checks do not overlap or let a full batch starve the next task',async()=>{
 const tasks=Array.from({length:7},(_,i)=>({task_id:'test_task_'+i}));
 const checked=[];
 const pool={query:async(sql,[cursor])=>({rows:tasks.filter(x=>x.task_id>cursor).slice(0,6)})};
 const tick=worker(pool,async(db,t)=>checked.push(t.task_id));
 await Promise.all([tick(),tick()]);
 assert.equal(checked.length,6);
 await tick();
 assert.deepEqual(checked,tasks.map(x=>x.task_id));
});
