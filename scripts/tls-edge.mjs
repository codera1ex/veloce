import assert from 'node:assert/strict';
import https from 'node:https';

const hosts = [
  ['marketing.localhost','Gym Management SaaS'],
  ['admin.localhost','Platform Admin Shell'],
  ['app.localhost','Gym Workforce Shell']
];

export function secureProbe({port,ca,hostname,servername=hostname,path='/',headers={}}) {
  return new Promise((resolve,reject)=>{
    const req=https.get({
      host:'127.0.0.1',port:Number(port),path,servername,ca,
      rejectUnauthorized:true,agent:false,
      headers:{Host:hostname,'X-Forwarded-Host':'admin.localhost',...headers}
    },r=>{
      const tlsSocket=r.socket;
      let body='';
      r.setEncoding('utf8');
      r.on('data',chunk=>{
        body+=chunk;
        if(body.length>4*1024*1024) req.destroy(new Error('Unexpected oversized fixture response'));
      });
      r.on('error',reject);
      r.on('end',()=>resolve({status:r.statusCode,headers:r.headers,body,
        authorized:tlsSocket.authorized,protocol:tlsSocket.getProtocol()}));
    });
    req.on('error',reject);
    req.setTimeout(5000,()=>req.destroy(new Error('HTTPS fixture request timed out')));
  });
}

export async function verifyTlsEdge({port,ca}) {
  assert.match(String(ca),/-----BEGIN CERTIFICATE-----/);
  for(const [hostname,title] of hosts){
    const homepage=await secureProbe({port,ca,hostname});
    assert.equal(homepage.status,200,hostname);
    assert.equal(homepage.authorized,true,hostname);
    assert.match(homepage.protocol,/^TLSv1\.[23]$/);
    assert.ok(homepage.body.includes(title),hostname+' must resolve its own shell');
    assert.equal(homepage.headers['x-content-type-options'],'nosniff');
    assert.equal(homepage.headers['x-frame-options'],'DENY');
    if(hostname==='marketing.localhost') {
      assert.ok(homepage.body.includes('href="https://app.localhost:'+port+'"'),'Marketing link must remain HTTPS');
    } else {
      assert.match(homepage.headers['cache-control']??'',/private/);
      assert.match(homepage.headers['cache-control']??'',/no-store/);
      // The foundation APIs expose only private health; a missing API route must still
      // originate from the correct API (its distinct configured browser-origin policy).
      const api=await secureProbe({port,ca,hostname,path:'/api/v1/phase1-unknown-route',
        headers:{Origin:'https://'+hostname+':'+port}});
      assert.equal(api.status,404);
      assert.equal(api.headers['access-control-allow-origin'],'https://'+hostname+':'+port);
      assert.match(api.headers['cache-control']??'',/no-store/);
    }
    for(const selector of ['live','ready']) {
      const probe=await secureProbe({port,ca,hostname,path:'/api/v1/health?probe='+selector});
      assert.equal(probe.status,404,hostname+' exposes private health');
    }
  }
  // Without specifically trusting the temporary CA, the certificate must fail validation.
  await assert.rejects(secureProbe({port,hostname:'marketing.localhost'}),error=>
    ['UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
      'SELF_SIGNED_CERT_IN_CHAIN','DEPTH_ZERO_SELF_SIGNED_CERT'].includes(error?.code));
  // A completely unconfigured SNI name must not receive a valid trusted certificate.
  await assert.rejects(secureProbe({port,ca,hostname:'unknown.localhost'}),error=>
    typeof error?.code==='string' && (/^(ERR_SSL_|ERR_TLS_)/.test(error.code) ||
      (error.code==='EPROTO' && /SSL routines:.*alert/i.test(error.message))));
  // A client cannot use valid marketing SNI to route to a different Host.
  const mismatch=await secureProbe({port,ca,hostname:'admin.localhost',servername:'marketing.localhost'});
  assert.equal(mismatch.status,421);
  // Prove the listener still works after both negative TLS attempts.
  assert.equal((await secureProbe({port,ca,hostname:'marketing.localhost'})).status,200);
}
