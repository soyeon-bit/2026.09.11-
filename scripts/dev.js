/* 로컬 시험 서버: public/ 정적 파일 + api/ 함수 (Vercel과 같은 모양)
 * MOCK_EXTERNAL=1 이면 카카오·토스를 흉내내서 키 없이 끝까지 눌러볼 수 있어요. */
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), pub = path.join(root, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) {
    const f = path.join(root, url.pathname.replace(/\/$/, '') + '.js');
    if (!f.startsWith(path.join(root, 'api')) || !fs.existsSync(f) || f.includes('/_lib/')) { res.statusCode = 404; return res.end('{}'); }
    try { await require(f)(req, res); } catch (e) { console.error(e); res.statusCode = 500; res.end('{"error":"server"}'); }
    return;
  }
  let p = path.join(pub, decodeURIComponent(url.pathname));
  if (!p.startsWith(pub)) { res.statusCode = 403; return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream');
  fs.createReadStream(p).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
