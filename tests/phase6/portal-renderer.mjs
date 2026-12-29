// One Next production runtime per worker. Never receive API requests or cookies.
import { parentPort, workerData } from 'node:worker_threads';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
const dir = resolve(workerData === 'gym' ? 'apps/gym-web' : 'apps/admin-web');
const app = createRequire(resolve(dir, 'package.json'))('next')({ dir, dev: false });
await app.prepare();
const server = createServer(app.getRequestHandler());
server.listen(0, '127.0.0.1', () => parentPort.postMessage(server.address().port));
