import { privateMarketingResponse } from '../../apps/marketing-web/src/private-integration/landing.mjs';

// Mount only on the isolated HTTPS listener. Both origins come from bound
// servers, never from request headers, query parameters or forwarded URLs.
export function privateMarketingHandler(config) {
  const { marketing } = config;
  return async (req, res) => {
    try {
      const url = new globalThis.URL(req.url || '/', marketing);
      if (url.origin !== marketing || !req.socket.encrypted ||
          req.socket.localAddress !== '127.0.0.2' ||
          marketing !== 'https://127.0.0.2:' + req.socket.localPort ||
          req.headers.host !== url.host) {
        res.writeHead(404);
        res.end();
        return;
      }
      if (url.pathname === '/') {
        if (req.method !== 'GET') {
          res.writeHead(405, { Allow: 'GET' });
          res.end();
          return;
        }
        url.pathname = '/private-website';
      }
      const request = new globalThis.Request(url, {
        headers: { host: req.headers.host },
        method: req.method
      });
      const response = privateMarketingResponse(request, config);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    } catch {
      res.writeHead(404);
      res.end();
    }
  };
}
