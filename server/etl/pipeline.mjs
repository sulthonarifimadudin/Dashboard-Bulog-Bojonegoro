import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { extractExcel } from '../adapters/excel.mjs';
import { extractGoogle } from '../adapters/google.mjs';
import { extractAndTransformMasterLive } from '../adapters/masterLive.mjs';
import { transform } from './transform.mjs';

export class Pipeline {
  constructor(config,store,extractor=null){this.config=config;this.store=store;this.extractor=extractor;this.busy=false;this.stage='idle';this.nextRun=null;this.lockPath=path.join(path.dirname(config.databasePath),'etl.lock');this.lockToken=null;}
  acquire(){
    if(this.config.isCloud)return;
    const token=randomUUID();
    for(let attempt=0;attempt<2;attempt++){
      try{const fd=fs.openSync(this.lockPath,'wx');fs.writeFileSync(fd,JSON.stringify({pid:process.pid,token,at:new Date().toISOString()}));fs.closeSync(fd);this.lockToken=token;return;}
      catch(e){
        if(e.code!=='EEXIST')throw e;
        let owner;try{owner=JSON.parse(fs.readFileSync(this.lockPath,'utf8'));}catch{throw new Error('Lock ETL rusak. Tutup aplikasi lalu hapus data/runtime/etl.lock.');}
        let alive=true;try{process.kill(owner.pid,0);}catch(err){if(err.code==='ESRCH')alive=false;}
        if(alive)throw new Error('ETL sedang berjalan pada proses lain. Tunggu proses tersebut selesai.');
        fs.unlinkSync(this.lockPath);
      }
    }
    throw new Error('Tidak dapat mengambil lock ETL.');
  }
  release(){if(!this.lockToken)return;try{const lock=JSON.parse(fs.readFileSync(this.lockPath,'utf8'));if(lock.token===this.lockToken)fs.unlinkSync(this.lockPath);}catch{}this.lockToken=null;}
  async run(trigger='manual'){
    if(this.busy)throw new Error('ETL sedang berjalan.');
    this.acquire();this.busy=true;this.stage='extract';const start=Date.now();let runId=null;
    const isSilentAuto=trigger==='auto'&&typeof this.store.currentHash==='function'&&typeof this.store.touchLastSuccess==='function';
    try{
      if(!isSilentAuto)runId=await this.store.beginRun(this.config.mode,trigger);
      let dataset;
      if(this.config.mode==='gsheets_live'){
        this.stage='extract';
        dataset=await extractAndTransformMasterLive(this.config);
      } else {
        const extract=this.extractor||(this.config.mode==='excel'?extractExcel:extractGoogle);
        const sources=await extract(this.config);this.stage='validate';
        dataset=transform(sources,this.config);
        if(!this.config.isCloud){
          const stagePath=path.join(path.dirname(this.config.databasePath),'staging-latest.json');
          fs.writeFileSync(stagePath+'.tmp',JSON.stringify({runId,mode:this.config.mode,extractedAt:new Date().toISOString(),sources}));
          fs.renameSync(stagePath+'.tmp',stagePath);
        }
      }
      this.stage='load';
      if(isSilentAuto){
        const prevHash=await this.store.currentHash();
        if(prevHash&&prevHash===dataset.contentHash){
          await this.store.touchLastSuccess();
          return{status:'unchanged',runId:null,partners:dataset.partners.length,issues:dataset.issues.length,durationMs:Date.now()-start,dataset};
        }
        runId=await this.store.beginRun(this.config.mode,trigger);
      }
      const status=await this.store.publish(dataset,runId,Date.now()-start);
      return{status,runId,partners:dataset.partners.length,issues:dataset.issues.length,durationMs:Date.now()-start,dataset};
    }catch(e){if(runId)await this.store.fail(runId,e.message,Date.now()-start);throw e;}
    finally{this.busy=false;this.stage='idle';this.release();}
  }
  formatStatus(runs,lastSuccessfulSync){
    const latest=runs[0]||null;
    const age=lastSuccessfulSync?Date.now()-Date.parse(lastSuccessfulSync):null;
    const stale=latest?.status==='failed'||(!this.config.isCloud&&['google_sheets','gsheets_live'].includes(this.config.mode)&&age!==null&&age>(this.config.interval*3+60)*1000);
    return{busy:this.busy,stage:this.stage,requestedMode:this.config.mode,lastSuccessfulSync,nextRun:this.nextRun,intervalSeconds:this.config.interval,stale:Boolean(stale),latest,runs};
  }
  status(){
    return this.formatStatus(this.store.runs(),this.store.lastSuccess());
  }
  async statusAsync(){
    const [runs,lastSuccessfulSync]=await Promise.all([this.store.runs(),this.store.lastSuccess()]);
    return this.formatStatus(runs,lastSuccessfulSync);
  }
}
