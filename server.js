// 微光同行 · 胶质瘤护理台 - 本地静态服务器（手机可通过局域网访问）
const http = require('http'), fs = require('fs'), path = require('path');
const root = __dirname;
const PORT = process.env.PORT || 8765;
const mime = { html:'text/html; charset=utf-8', css:'text/css; charset=utf-8', js:'text/javascript; charset=utf-8',
  json:'application/json; charset=utf-8', png:'image/png', jpg:'image/jpeg', svg:'image/svg+xml', ico:'image/x-icon', md:'text/plain; charset=utf-8' };
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  /* 测试辅助：保存页面提交的图片（base64 dataURL）到 test-data/ */
  if (req.method === 'POST' && p === '/__save') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 25e6) req.destroy(); });
    req.on('end', () => {
      try {
        const { name, data } = JSON.parse(body);
        const b64 = String(data).split(',')[1] || String(data);
        fs.mkdirSync(path.join(root, 'test-data'), { recursive: true });
        fs.writeFileSync(path.join(root, 'test-data', path.basename(name)), Buffer.from(b64, 'base64'));
        res.writeHead(200); res.end('saved');
      } catch (e) { res.writeHead(400); res.end('bad'); }
    });
    return;
  }
  if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('Not Found'); }
    res.writeHead(200, { 'Content-Type': mime[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(d);
  });
}).listen(PORT, () => {
  console.log('微光同行 · 胶质瘤护理台已启动');
  console.log('本机访问: http://localhost:' + PORT);
  require('os').networkInterfaces();
  const os = require('os'), nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) for (const n of nets[name] || [])
    if (n.family === 'IPv4' && !n.internal) console.log('手机访问(同一WiFi): http://' + n.address + ':' + PORT);
});
