import{loadConfig}from'../server/config.mjs';import{Store}from'../server/store.mjs';import{Pipeline}from'../server/etl/pipeline.mjs';
const config=loadConfig(),store=new Store(config.databasePath),pipeline=new Pipeline(config,store);
try{console.log(await pipeline.run('cli'));}catch(e){console.error(e.message);process.exitCode=1;}finally{store.close();}
