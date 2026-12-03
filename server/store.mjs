import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export class Store {
  constructor(file) {
    fs.mkdirSync(path.dirname(file), {recursive:true});
    this.file=file;this.db=new DatabaseSync(file,{timeout:5000});
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS snapshots(id INTEGER PRIMARY KEY, content_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS current_snapshot(id INTEGER PRIMARY KEY CHECK(id=1), snapshot_id INTEGER NOT NULL REFERENCES snapshots(id), last_success TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS etl_runs(id INTEGER PRIMARY KEY, started_at TEXT NOT NULL, finished_at TEXT, mode TEXT NOT NULL, trigger_kind TEXT NOT NULL, status TEXT NOT NULL, message TEXT, duration_ms INTEGER, partner_count INTEGER, issue_count INTEGER);
    `);
  }
  beginRun(mode,trigger){return Number(this.db.prepare('INSERT INTO etl_runs(started_at,mode,trigger_kind,status) VALUES(?,?,?,?)').run(new Date().toISOString(),mode,trigger,'running').lastInsertRowid);}
  publish(dataset,runId,duration){
    const time=new Date().toISOString();
    const previous=this.db.prepare('SELECT s.content_hash FROM current_snapshot c JOIN snapshots s ON s.id=c.snapshot_id WHERE c.id=1').get();
    const unchanged=previous?.content_hash===dataset.contentHash;
    this.db.exec('BEGIN IMMEDIATE');
    try{
      this.db.prepare('INSERT INTO snapshots(content_hash,created_at,payload) VALUES(?,?,?) ON CONFLICT(content_hash) DO NOTHING').run(dataset.contentHash,time,JSON.stringify({...dataset,publishedAt:time}));
      const snapshot=this.db.prepare('SELECT id FROM snapshots WHERE content_hash=?').get(dataset.contentHash);
      this.db.prepare('INSERT INTO current_snapshot(id,snapshot_id,last_success) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET snapshot_id=excluded.snapshot_id,last_success=excluded.last_success').run(snapshot.id,time);
      this.db.prepare('UPDATE etl_runs SET finished_at=?,status=?,message=?,duration_ms=?,partner_count=?,issue_count=? WHERE id=?').run(time,unchanged?'unchanged':'published',unchanged?'Data tidak berubah; tidak membuat snapshot ganda.':'Snapshot tervalidasi dipublikasikan.',duration,dataset.partners.length,dataset.issues.length,runId);
      this.db.exec('DELETE FROM snapshots WHERE id NOT IN (SELECT id FROM snapshots ORDER BY id DESC LIMIT 20) AND id NOT IN (SELECT snapshot_id FROM current_snapshot); DELETE FROM etl_runs WHERE id NOT IN (SELECT id FROM etl_runs ORDER BY id DESC LIMIT 200);');
      this.db.exec('COMMIT');return unchanged?'unchanged':'published';
    }catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  fail(runId,message,duration){this.db.prepare('UPDATE etl_runs SET finished_at=?,status=?,message=?,duration_ms=? WHERE id=?').run(new Date().toISOString(),'failed',String(message).slice(0,1000),duration,runId);}
  getCurrent(){const row=this.db.prepare('SELECT s.payload FROM current_snapshot c JOIN snapshots s ON s.id=c.snapshot_id WHERE c.id=1').get();return row?JSON.parse(row.payload):null;}
  lastSuccess(){return this.db.prepare('SELECT last_success FROM current_snapshot WHERE id=1').get()?.last_success||null;}
  runs(){return this.db.prepare('SELECT * FROM etl_runs ORDER BY id DESC LIMIT 40').all();}
  snapshotCount(){return this.db.prepare('SELECT COUNT(*) AS n FROM snapshots').get().n;}
  close(){this.db.close();}
}
