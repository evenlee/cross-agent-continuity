#!/usr/bin/env node
// Claude Code Stop / StopFailure hook: deterministic, best-effort metadata snapshot only.
// It deliberately does not call an LLM or alter the working tree.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const home = os.homedir();
const globalDir = path.join(home, '.cross-agent-continuity');
const input = await new Promise(resolve => { let s=''; process.stdin.setEncoding('utf8'); process.stdin.on('data', c => s += c); process.stdin.on('end', () => resolve(s)); });
let payload = {}; try { payload = JSON.parse(input || '{}'); } catch {}
const cwd = payload.cwd || process.cwd();
const git = (args) => { const r=spawnSync('git', args, {cwd, encoding:'utf8', stdio:['ignore','pipe','ignore']}); return r.status===0 ? r.stdout.trim() : null; };
const root = git(['rev-parse','--show-toplevel']) || cwd;
const key = crypto.createHash('sha256').update(path.resolve(root)).digest('hex').slice(0,20);
const dir = path.join(globalDir,'local',key,'hook-snapshots');
const id = new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'').replace('T','-').replace('Z','Z');
try {
  await fs.mkdir(dir,{recursive:true});
  const data = {schemaVersion:1,id,createdAt:new Date().toISOString(),projectRoot:root,hookEvent:payload.hook_event_name || 'unknown',git:{branch:git(['branch','--show-current']),head:git(['rev-parse','HEAD']),status:git(['status','--short','--branch'])}};
  await fs.writeFile(path.join(dir,`${id}.json`),JSON.stringify(data,null,2));
  const files=(await fs.readdir(dir)).filter(x=>x.endsWith('.json')).sort().reverse();
  for(const old of files.slice(30)) await fs.rm(path.join(dir,old),{force:true});
} catch { /* Hook must be non-blocking; failures are intentionally silent. */ }
