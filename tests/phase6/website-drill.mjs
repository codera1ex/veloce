import { createServer } from 'node:https';
import { once } from 'node:events';
import { privateMarketingHandler } from '../../infrastructure/phase6/private-marketing.mjs';

// Server for the externally isolated, disposable Phase 6 browser drill only.
// No API router, DB, credentials or static directory is mounted on this listener.
export async function startPrivateLanding(gym, key, cert, registration=false) {
  const server = createServer({key,cert});
  server.listen(0,'127.0.0.2');
  await once(server,'listening');
  const origin='https://127.0.0.2:'+server.address().port;
  server.on('request', privateMarketingHandler({mode:'loopback-synthetic', marketing:origin, gym, registration}));
  return {origin,close:()=>new Promise((done,reject)=>{
    server.close(e=>e?reject(e):done());
    server.closeAllConnections();
  })};
}
