// Cousin Air Banners — small server: serves the site and looks up NFT images by number.
// Needs Node 18+. Put SHYFT_KEY=your_key in a .env file next to this script, then: node server.js (open http://localhost:8080)
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
// Reads keys from a .env file next to this script (KEY=value per line), if present
try { for (const l of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; } } catch {}

const PORT = process.env.PORT || 8080;
const HELIUS_KEY = process.env.HELIUS_KEY || '';             // key from helius.dev, or
const SHYFT_KEY = process.env.SHYFT_KEY || '';               // free key from shyft.to (either one works for Retardio Classic)
const RPC_URL = process.env.RPC_URL || (SHYFT_KEY ? `https://rpc.shyft.to?api_key=${SHYFT_KEY}` : HELIUS_KEY ? `https://mainnet.helius-rpc.com/?api-key=${HELIUS_KEY}` : '');
const RCC_COLLECTION = process.env.RCC_COLLECTION || '';     // optional: collection address; found automatically if empty
const RCC_SEED_MINT = process.env.RCC_SEED_MINT || 'FzTuiB4A6iaNurBuMzcZubMfEkAJxfqtDs2B6xcyWKkb'; // one Retardio Cousins Classic mint
const DIR = __dirname, CACHE = path.join(DIR, 'cache'), LOGS = path.join(DIR, 'logs'), BGS = path.join(DIR, 'backgrounds');
for (const d of [CACHE, LOGS, BGS]) fs.mkdirSync(d, { recursive: true });
const log = (...a) => { const line = `[${new Date().toISOString()}] ${a.join(' ')}\n`; process.stdout.write(line); fs.appendFile(path.join(LOGS, 'server.log'), line, () => {}); };

const rpc = async (method, params) => {
  if (!RPC_URL) throw new Error('No Solana key yet: put SHYFT_KEY=... in the .env file');
  const r = await fetch(RPC_URL, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 'ca', method, params })
  });
  const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
};

// Retardio Cousins Classic: build a "number -> image url" index once, keep it in cache/rcc.json
let RCC = null;
const RCC_FILE = path.join(CACHE, 'rcc.json');
try { RCC = JSON.parse(fs.readFileSync(RCC_FILE, 'utf8')); } catch {}
async function rccIndex() {
  if (RCC && Object.keys(RCC).length) return RCC;
  let group = { key: 'collection', value: RCC_COLLECTION };
  if (!group.value) {
    const a = await rpc('getAsset', { id: RCC_SEED_MINT });
    const g = (a.grouping || []).find(x => x.group_key === 'collection');
    if (g) group.value = g.group_value;
    else { const cr = (a.creators || []).find(c => c.verified) || (a.creators || [])[0]; group = { key: 'creator', value: cr && cr.address }; }
    if (!group.value) throw new Error('Could not find the collection; set RCC_COLLECTION');
    log('RCC group', group.key, group.value);
  }
  const idx = {};
  for (let page = 1; page < 20; page++) {
    const res = group.key === 'collection'
      ? await rpc('getAssetsByGroup', { groupKey: 'collection', groupValue: group.value, page, limit: 1000 })
      : await rpc('getAssetsByCreator', { creatorAddress: group.value, onlyVerified: true, page, limit: 1000 });
    for (const it of res.items || []) {
      const name = it.content?.metadata?.name || '', m = name.match(/#\s*(\d+)\s*$/);
      const img = it.content?.links?.image || it.content?.files?.[0]?.cdn_uri || it.content?.files?.[0]?.uri;
      if (m && img) idx[m[1]] = img;
    }
    if (!res.items || res.items.length < 1000) break;
  }
  if (!Object.keys(idx).length) throw new Error('No items found for Retardio Classic');
  RCC = idx; fs.writeFileSync(RCC_FILE, JSON.stringify(idx)); log('RCC index built:', Object.keys(idx).length, 'items');
  return idx;
}

async function imageUrl(coll, n) {
  if (coll === 'milady') {
    const direct = `https://www.miladymaker.net/milady/${n}.png`;
    const h = await fetch(direct, { method: 'HEAD' }).catch(() => null);
    if (h && h.ok) return direct;
    const meta = await fetch(`https://www.miladymaker.net/milady/json/${n}`).then(r => r.ok ? r.json() : null).catch(() => null);
    if (meta && meta.image) return meta.image.replace(/^ipfs:\/\//, 'https://ipfs.io/ipfs/');
    throw new Error('Milady #' + n + ' not found');
  }
  if (coll === 'rcc') {
    const idx = await rccIndex(); if (!idx[n]) throw new Error('Retardio Classic #' + n + ' not found');
    return idx[n].replace(/^ipfs:\/\//, 'https://ipfs.io/ipfs/');
  }
  throw new Error('Unknown collection');
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/ping') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"ok":true}'); }
    if (u.pathname === '/api/backgrounds') {
      const list = fs.readdirSync(BGS).filter(f => /\.(png|jpe?g|webp|gif)$/i.test(f)).sort();
      res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(list));
    }
    const bg = u.pathname.match(/^\/backgrounds\/([^/]+)$/);
    if (bg) {
      const name = path.basename(decodeURIComponent(bg[1])), file = path.join(BGS, name);
      if (!/\.(png|jpe?g|webp|gif)$/i.test(name) || !fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
      const ext = name.split('.').pop().toLowerCase();
      const buf = fs.readFileSync(file);
      res.writeHead(200, { 'content-type': { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }[ext], 'content-length': buf.length });
      return res.end(buf);
    }
    const m = u.pathname.match(/^\/api\/(milady|rcc)\/(\d{1,5})$/);
    if (m) {
      const [, coll, n] = m, file = path.join(CACHE, `${coll}-${n}.img`);
      if (!fs.existsSync(file)) {
        const src = await imageUrl(coll, n);
        const r = await fetch(src); if (!r.ok) throw new Error('Image download failed (' + r.status + ')');
        const raw = file + '-download';
        fs.writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
        try { // shrink to 512px JPEG (needs ImageMagick); keeps downloads small
          execFileSync('convert', [raw + '[0]', '-resize', '512x512>', '-quality', '88', 'jpg:' + file], { timeout: 20000 });
          fs.writeFileSync(file + '.type', 'image/jpeg'); fs.unlinkSync(raw);
        } catch (e) {
          log('shrink failed', coll, n, String(e.message).slice(0, 120));
          fs.renameSync(raw, file); fs.writeFileSync(file + '.type', r.headers.get('content-type') || 'image/png');
        }
        log('cached', coll, n);
      }
      const buf = fs.readFileSync(file);
      res.writeHead(200, { 'content-type': fs.readFileSync(file + '.type', 'utf8').trim() || 'image/png', 'content-length': buf.length, 'cache-control': 'public, max-age=86400' });
      return res.end(buf);
    }
    if (u.pathname === '/' || u.pathname === '/index.html') {
      const buf = fs.readFileSync(path.join(DIR, 'index.html'));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': buf.length });
      return res.end(buf);
    }
    res.writeHead(404); res.end('Not found');
  } catch (e) {
    log('error', u.pathname, e.message);
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end(e.message);
  }
}).listen(PORT, () => log(`Cousin Air running on http://localhost:${PORT}`));
