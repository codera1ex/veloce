import process from 'node:process';
import {createBoundedPool} from '../../packages/database/src/index.js';
import {migrateIdentityCandidate} from '../../packages/database/src/identity-store.js';
const {PH1_DB_PORT:port,PH1_DB_ID:id,APP_MIGRATOR_PASSWORD:secret}=process.env;
if(!port||!/^\d{4,5}$/.test(port)||Number(port)===5432||!id||!secret||! /^[a-f0-9]{48}$/.test(secret))throw Error('Disposable target required');
const pool=createBoundedPool({connectionString:`postgresql://app_migrator:${secret}@127.0.0.1:${port}/ph1_disposable`});
try {await migrateIdentityCandidate(pool,'packages/database/phase2',id);await migrateIdentityCandidate(pool,'packages/database/phase2',id);}
finally {await pool.end();}
