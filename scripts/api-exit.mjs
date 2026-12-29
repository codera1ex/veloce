import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import process from 'node:process';
import {setTimeout,clearTimeout} from 'node:timers';

if (process.platform === 'win32') {
  process.stdout.write('SKIP real POSIX signal regression: run on isolated Linux CI\n');
  process.exit(0);
}

async function run(mode, audience, first, second) {
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import {bootstrapPlatformServer} from './packages/server/dist/platform.js';
    import {bootstrapGymServer} from './packages/server/dist/gym.js';
    const bootstrap = '${audience}' === 'admin' ? bootstrapPlatformServer : bootstrapGymServer;
    const mode = '${mode}';
    const running = await bootstrap({
      port: 0,
      drainTimeoutMs: mode === 'timeout' ? 250 : 1500,
      probePort: {async isDatabaseReady(){return true}, async isSchemaCompatible(){return true}},
      async closeResources(){
        console.log('FIXTURE_CLOSE_START');
        await new Promise(resolve=>setTimeout(resolve, mode==='timeout'?1000:300));
        if(mode==='close-error') throw Error('PRIVATE_API_FIXTURE_MARKER');
        console.log('FIXTURE_CLOSE_COMPLETE');
      }
    });
    const ready = await fetch((await running.app.getUrl())+'/api/v1/health?probe=ready');
    if(ready.status!==200)process.exit(2);
    console.log('FIXTURE_READY');
  `], {stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='',firstSent=false,secondSent=false,secondTimer;
  child.stdout.on('data', chunk=>{
    stdout += chunk;
    if(!firstSent && stdout.includes('FIXTURE_READY')){
      firstSent=true;
      child.kill(first);
    }
    if(!secondSent && stdout.includes('FIXTURE_CLOSE_START')){
      secondSent=true;
      secondTimer=setTimeout(()=>child.kill(second),50);
    }
  });
  child.stderr.on('data',chunk=>stderr+=chunk);
  let guard;
  const {code,signal} = await new Promise((resolve,reject)=>{
    guard=setTimeout(()=>{
      child.kill('SIGKILL');
      reject(Error('API signal fixture timed out: '+audience+' '+mode));
    },15000);
    child.once('error',reject);
    child.once('close',(code,signal)=>resolve({code,signal}));
  }).finally(()=>{clearTimeout(guard);clearTimeout(secondTimer)});
  assert.ok(firstSent && secondSent,'Both signals must be exercised');
  assert.equal(signal,null,audience+' '+mode+' terminated by default signal handler');
  assert.equal(code,mode==='clean'?0:1,audience+' '+mode);
  assert.equal((stdout.match(/FIXTURE_CLOSE_START/g)??[]).length,1);
  assert.equal((stdout.match(/FIXTURE_CLOSE_COMPLETE/g)??[]).length,mode==='clean'?1:0);
  assert.equal((stdout.match(/shutdown_initiated/g)??[]).length,1);
  assert.equal(stdout.includes('shutdown_completed'),mode==='clean');
  assert.equal(stdout.includes('shutdown_drain_timeout_exceeded'),mode==='timeout');
  assert.equal(stdout.includes('shutdown_error'),mode==='close-error');
  assert.doesNotMatch(stdout+stderr,/PRIVATE_API_FIXTURE_MARKER/);
}
for(const audience of ['admin','gym']){
  await run('clean',audience,'SIGTERM','SIGTERM');
  await run('close-error',audience,'SIGINT','SIGTERM');
  await run('timeout',audience,'SIGTERM','SIGINT');
}
process.stdout.write('Real API duplicate-signal exit regression: 6/6 passed\n');
