// The real Code.js on fake Google services, to try the app without real data.
//   node backend/tests/mockServer.js      (PINs 1111 and 2222; person 3 still has an invite)
const http = require('node:http');
const { createContext } = require('./fakeAppsScript');
const gs = createContext(require('node:fs').existsSync(__dirname + '/../firstaid.js') ? ['firstaid.js'] : []);
gs.setup();
gs._props.PUSH_READY = '1'; // shows the notification card; nothing is really sent
for (const [u, pin] of [['1', '1111'], ['2', '2222']]) gs.post({ action: 'join', user: u, pin, code: gs._sheets.People._rows[u][2].split('-').pop() });
console.log('Unused invite: #join=' + gs._sheets.People._rows[3][2].split('#join=')[1]);
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') return res.end('mock ok');
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(gs.post(body))); });
}).listen(8788, () => console.log('Mock server on http://localhost:8788'));
