// Retardio Banners — small server: serves the site and looks up NFT images by number.
// Needs Node 18+. Put SHYFT_KEY=your_key in a .env file next to this script, then: node server.js (open http://localhost:8080)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync, spawn } = require('child_process');
// Reads keys from a .env file next to this script (KEY=value per line), if present
try { for (const l of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; } } catch {}

const PORT = process.env.PORT || 8080;
const HELIUS_KEY = process.env.HELIUS_KEY || '';             // key from helius.dev, or
const SHYFT_KEY = process.env.SHYFT_KEY || '';               // free key from shyft.to (either one works for Retardio Classic)
const RPC_URL = process.env.RPC_URL || (SHYFT_KEY ? `https://rpc.shyft.to?api_key=${SHYFT_KEY}` : HELIUS_KEY ? `https://mainnet.helius-rpc.com/?api-key=${HELIUS_KEY}` : '');
const DIR = __dirname, CACHE = path.join(DIR, 'cache'), LOGS = path.join(DIR, 'logs'), BGS = path.join(DIR, 'backgrounds'), MUSIC = path.join(DIR, 'music'), HOLY = path.join(DIR, 'holy');
for (const d of [CACHE, LOGS, BGS, MUSIC, HOLY]) fs.mkdirSync(d, { recursive: true });
const log = (...a) => { const line = `[${new Date().toISOString()}] ${a.join(' ')}\n`; process.stdout.write(line); fs.appendFile(path.join(LOGS, 'server.log'), line, () => {}); };


// ===== Retardio FM: real songs with vocals — the album "Everything is Free" by Software-Entwicklungskit, CC0 (public domain) =====
// Downloaded once into music/, made lighter (128 kbps) if `lame` is installed, and served from here with Range support for phones.
const SONGS = JSON.parse(fs.readFileSync(path.join(DIR, 'songs.json'), 'utf8'));
const PL_FILE = path.join(MUSIC, 'playlist.json');
let SONG_BUSY = false;
const playlist = () => { try { return JSON.parse(fs.readFileSync(PL_FILE, 'utf8')); } catch { return []; } };
const getSong = async () => {
  if (SONG_BUSY) return; SONG_BUSY = true;
  try {
    let have = playlist(); const hasLame = (() => { try { execFileSync('which', ['lame']); return true; } catch { return false; } })();
    for (const t of SONGS) {
      const file = `track${t.n}.mp3`, out = path.join(MUSIC, file);
      if (have.some(h => h.n === t.n) && fs.existsSync(out)) continue;
      try {
        const r = await fetch(t.url); const buf = Buffer.from(await r.arrayBuffer());
        if (!r.ok || buf.length < 100000) { log('song failed', t.title, r.status); continue; }
        const raw = out + '-download'; fs.writeFileSync(raw, buf);
        if (hasLame) { try { execFileSync('lame', ['--quiet', '-b', '128', '--resample', '44.1', raw, out], { timeout: 300000 }); fs.unlinkSync(raw); } catch (e) { fs.renameSync(raw, out); } }
        else fs.renameSync(raw, out);
        have = have.filter(h => h.n !== t.n).concat({ n: t.n, title: t.title, artist: 'Software-Entwicklungskit', album: 'Everything is Free', license: 'CC0', src: '/music/' + file, lyrics: t.lyrics }).sort((a, b) => a.n - b.n);
        fs.writeFileSync(PL_FILE, JSON.stringify(have));
        log('song saved', t.title, fs.statSync(out).size, 'bytes', hasLame ? '(128k)' : '(original)');
      } catch (e) { log('song error', t.title, e.message); }
    }
  } finally { SONG_BUSY = false; }
};
getSong();

// ===== Catholic art backgrounds: famous old paintings (public domain) from Wikimedia Commons =====
// Each one is checked: only files marked Public domain / CC0 are kept. Saved once into holy/ and served from here.
const HOLY_LIST = [
  ['creation-of-adam', 'The Creation of Adam', 'Michelangelo', 'Michelangelo Creation of Adam fresco'],
  ['calling-of-matthew', 'The Calling of Saint Matthew', 'Caravaggio', 'Caravaggio The Calling of Saint Matthew'],
  ['sistine-madonna', 'Sistine Madonna', 'Raphael', 'Raphael Sistine Madonna'],
  ['pantocrator', 'Christ Pantocrator', 'Sinai icon', 'Christ Pantocrator Saint Catherine Sinai icon'],
  ['sacred-heart', 'Sacred Heart of Jesus', 'Pompeo Batoni', 'Batoni Sacred Heart of Jesus'],
  ['sermon-on-the-mount', 'The Sermon on the Mount', 'Carl Bloch', 'Carl Bloch Sermon on the Mount'],
  ['transfiguration', 'The Transfiguration', 'Raphael', 'Raphael Transfiguration painting'],
  ['magnificat', 'Madonna of the Magnificat', 'Botticelli', 'Botticelli Madonna of the Magnificat'],
  ['empyrean', 'The Empyrean', 'Gustave Doré', 'Gustave Doré Paradiso Canto 31 rose'],
  ['last-supper', 'The Last Supper', 'Leonardo da Vinci', 'Leonardo da Vinci Last Supper restored'],
  ['lamentation', 'Lamentation', 'Giotto', 'Giotto Lamentation Scrovegni'],
  ['conversion-of-paul', 'Conversion of Saint Paul', 'Caravaggio', 'Caravaggio Conversion on the Way to Damascus'],
  ['immaculate', 'Immaculate Conception', 'Murillo', 'Murillo Immaculate Conception of Los Venerables'],
  ['mystic-lamb', 'Adoration of the Mystic Lamb', 'Van Eyck', 'Ghent Altarpiece Adoration of the Mystic Lamb'],
  ['annunciation', 'The Annunciation', 'Fra Angelico', 'Fra Angelico Annunciation Prado'],
  ['last-judgment', 'The Last Judgment', 'Michelangelo', 'Michelangelo Last Judgment Sistine Chapel'],
  ['assumption', 'Assumption of the Virgin', 'Titian', 'Titian Assunta Frari'],
  ['gethsemane', 'Christ in Gethsemane', 'Heinrich Hofmann', 'Heinrich Hofmann Christ in Gethsemane']
];
const HOLY_INFO = path.join(HOLY, 'holy.json');
let HOLY_BUSY = false;
const holyList = () => { try { return JSON.parse(fs.readFileSync(HOLY_INFO, 'utf8')); } catch { return []; } };
const getHoly = async () => {
  if (HOLY_BUSY) return; HOLY_BUSY = true;
  try {
    const have = holyList(), done = new Set(have.map(h => h.id)), UA = { 'user-agent': 'RetardioBanners/1.0 (personal banner maker; contact: site owner)' };
    for (const [id, title, artist, q] of HOLY_LIST) {
      if (done.has(id)) continue;
      try {
        const api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=8'
          + '&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap') + '&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1800';
        const j = await fetch(api, { headers: UA }).then(r => r.json());
        const pages = Object.values((j.query || {}).pages || {}).sort((a, b) => a.index - b.index);
        const ok = pages.map(p => ({ p, ii: (p.imageinfo || [])[0] })).find(({ ii }) => {
          if (!ii || ii.width < 900) return false;
          const m = ii.extmetadata || {}, lic = ((m.LicenseShortName || {}).value || '') + ' ' + ((m.License || {}).value || '');
          return /public domain|^\s*pd|\bpd-|cc0/i.test(lic) && ((m.Copyrighted || {}).value || 'False') !== 'True';
        });
        if (!ok) { log('holy: no public-domain file for', title); continue; }
        const buf = Buffer.from(await (await fetch(ok.ii.thumburl || ok.ii.url, { headers: UA })).arrayBuffer());
        const raw = path.join(HOLY, id + '-download'), out = path.join(HOLY, id + '.jpg');
        fs.writeFileSync(raw, buf);
        execFileSync('convert', [raw + '[0]', '-resize', '1800x1800>', '-quality', '86', 'jpg:' + out]);
        fs.unlinkSync(raw);
        const lic = ((ok.ii.extmetadata || {}).LicenseShortName || {}).value || 'Public domain';
        have.push({ id, file: id + '.jpg', title, artist, license: lic, page: ok.ii.descriptionurl });
        have.sort((a, b) => HOLY_LIST.findIndex(h => h[0] === a.id) - HOLY_LIST.findIndex(h => h[0] === b.id));
        fs.writeFileSync(HOLY_INFO, JSON.stringify(have, null, 1));
        log('holy saved', title, '—', lic);
      } catch (e) { log('holy error', title, e.message); }
      await new Promise(r => setTimeout(r, 4000));
    }
  } finally { HOLY_BUSY = false; }
};
setTimeout(getHoly, 3000);

// ===== "Remove NFT background": AI cut-out with rembg (set up once with setup-cutout.sh) =====
const CUT_PY = process.env.CUT_PY || '/opt/rembg/bin/python', CUT_MODEL = process.env.CUT_MODEL || 'isnet-general-use';
let cutChain = Promise.resolve(), CW = null, cwIdle = 0;
// The AI stays loaded for 10 minutes after the last use, so only the first picture is slow.
const cutWorker = () => {
  if (CW && !CW.dead) return CW;
  const p = spawn(CUT_PY, [path.join(DIR, 'cutout.py'), '--serve', CUT_MODEL], { env: { ...process.env, U2NET_HOME: process.env.U2NET_HOME || '/opt/rembg/models' } });
  const w = { p, buf: '', wait: [], dead: false };
  p.stdout.on('data', d => { w.buf += d; let i; while ((i = w.buf.indexOf('\n')) >= 0) { const line = w.buf.slice(0, i); w.buf = w.buf.slice(i + 1); const cb = w.wait.shift(); if (cb) cb(line); } });
  p.stderr.on('data', () => {});
  p.on('exit', () => { w.dead = true; w.wait.splice(0).forEach(cb => cb('err AI worker stopped')); });
  p.on('error', () => { w.dead = true; });
  log('cutout: AI worker started'); return (CW = w);
};
const runCut = (inp, out) => (cutChain = cutChain.catch(() => {}).then(() => new Promise((ok, bad) => {
  const w = cutWorker(); clearTimeout(cwIdle);
  const to = setTimeout(() => { bad(new Error('timeout')); try { w.p.kill(); } catch {} }, 240000);
  w.wait.push(line => { clearTimeout(to); cwIdle = setTimeout(() => { try { w.p.kill(); log('cutout: AI worker resting'); } catch {} }, 600000); line.startsWith('ok') ? ok() : bad(new Error(line)); });
  w.p.stdin.write(inp + '\t' + out + '\n');
})));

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
// Builds "number -> image" from the collection's public metadata files (no key needed).
// Each file N.json has an image whose file name ends with the real NFT number, e.g. ...-2273.jpg
const RCC_META_BASE = process.env.RCC_META_BASE || 'https://pre.pinit.io/ipfs/QmREPG4azWSxRuWWKXry51rY6VW3WfLHqwp2g9Nfx7V4r6';
let building = null, PRICE = null;
async function rccIndex() {
  if (RCC && Object.keys(RCC).length) return RCC;
  if (building) return building;
  building = (async () => {
    const idx = {}; let misses = 0, i = 0; log('RCC index: building from metadata…');
    while (misses < 15 && i < 6000) {
      const batch = Array.from({ length: 12 }, (_, k) => i + k); i += 12;
      const res = await Promise.all(batch.map(async n => {
        for (let t = 0; t < 3; t++) {
          try { const r = await fetch(`${RCC_META_BASE}/${n}.json`); if (r.status === 404) return null; if (!r.ok) throw 0; return await r.json(); }
          catch { await new Promise(z => setTimeout(z, 800)); }
        }
        return undefined;
      }));
      for (const m of res) {
        if (m === null) { misses++; continue; }
        if (!m) continue;
        const img = m.image || '', num = (img.match(/-(\d+)\.\w+(\?.*)?$/) || (m.name || '').match(/#\s*(\d+)/) || [])[1];
        if (num && img) idx[String(+num)] = img;
      }
    }
    if (!Object.keys(idx).length) throw new Error('Could not read Retardio Classic metadata');
    RCC = idx; fs.writeFileSync(RCC_FILE, JSON.stringify(idx)); log('RCC index built:', Object.keys(idx).length, 'items');
    return idx;
  })();
  try { return await building; } finally { building = null; }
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
  if (coll === 'remilio') {
    const meta = await fetch(`https://remilio.org/remilio/json/${n}`).then(r => r.ok ? r.json() : null).catch(() => null);
    if (meta && meta.image) return meta.image.replace(/^ipfs:\/\//, 'https://ipfs.io/ipfs/');
    throw new Error('Remilio #' + n + ' not found');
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
    if (u.pathname === '/api/price') { // live token prices from DEX Screener, cached 60s
      if (!PRICE || Date.now() - PRICE.t > 60000) {
        const get = async (chain, pair) => { const j = await fetch(`https://api.dexscreener.com/latest/dex/pairs/${chain}/${pair}`).then(r => r.json()); const p = (j.pairs || [])[0] || {}; return { price: +p.priceUsd || 0, chg: (p.priceChange || {}).h24 ?? null, mcap: p.marketCap || p.fdv || 0, vol: (p.volume || {}).h24 || 0, url: p.url }; };
        const [retardio, cult] = await Promise.all([get('solana', '98ewlhskoxmu9g9ngumykjgufz2rc8wsrscxb67bmubh').catch(() => null), get('ethereum', '0xc4ce8e63921b8b6cbdb8fcb6bd64cc701fb926f2').catch(() => null)]);
        PRICE = { t: Date.now(), data: { retardio, cult } };
      }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(PRICE.data));
    }
    if (u.pathname === '/api/cutout' && req.method === 'POST') {
      const chunks = []; let size = 0;
      for await (const ch of req) { size += ch.length; if (size > 8e6) { res.writeHead(413); return res.end('Picture too big'); } chunks.push(ch); }
      const buf = Buffer.concat(chunks), h = crypto.createHash('sha1').update(buf).digest('hex'), out = path.join(CACHE, 'cut-' + h + '.png');
      if (!fs.existsSync(out)) {
        if (!fs.existsSync(CUT_PY)) { res.writeHead(503, { 'content-type': 'text/plain' }); return res.end('AI cut-out is not set up on this server yet'); }
        const inp = path.join(CACHE, 'cutin-' + h + '.png'); fs.writeFileSync(inp, buf);
        const t0 = Date.now();
        try { await runCut(inp, out); log('cutout ok', h.slice(0, 8), (Date.now() - t0) + 'ms'); }
        catch (e) { log('cutout error', e.message); res.writeHead(500, { 'content-type': 'text/plain' }); return res.end('Cut-out failed'); }
        finally { try { fs.unlinkSync(inp); } catch {} }
      }
      const ob = fs.readFileSync(out);
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': ob.length, 'cache-control': 'no-store' }); return res.end(ob);
    }
    if (u.pathname === '/api/holy') { if (holyList().length < HOLY_LIST.length) getHoly(); res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(holyList())); }
    const gm = u.pathname.match(/^\/glitchy\/([a-z]+-[a-z]+\.png)$/);
    if (gm) { const f = path.join(DIR, 'glitchy', gm[1]); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } const buf = fs.readFileSync(f); res.writeHead(200, { 'content-type': 'image/png', 'content-length': buf.length, 'cache-control': 'public, max-age=604800' }); return res.end(buf); }
    const hm = u.pathname.match(/^\/holy\/([a-z0-9-]+\.jpg)$/);
    if (hm) {
      const file = path.join(HOLY, hm[1]);
      if (!fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
      const buf = fs.readFileSync(file);
      res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': buf.length, 'cache-control': 'public, max-age=604800' }); return res.end(buf);
    }
    if (u.pathname === '/api/song') {
      const pl = playlist(); if (pl.length < SONGS.length) getSong();
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(pl));
    }
    const mm = u.pathname.match(/^\/music\/(track\d+\.mp3)$/);
    if (mm) {
      const SONG_FILE = path.join(MUSIC, mm[1]);
      if (!fs.existsSync(SONG_FILE)) { res.writeHead(404); return res.end('Not found'); }
      const size = fs.statSync(SONG_FILE).size, m = (req.headers.range || '').match(/bytes=(\d*)-(\d*)/);
      if (m) {
        let a = m[1] === '' ? size - +m[2] : +m[1], b = m[1] !== '' && m[2] !== '' ? +m[2] : size - 1;
        if (a < 0) a = 0; if (b >= size) b = size - 1;
        if (a > b) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
        res.writeHead(206, { 'content-type': 'audio/mpeg', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': b - a + 1, 'cache-control': 'public, max-age=86400' });
        return fs.createReadStream(SONG_FILE, { start: a, end: b }).pipe(res);
      }
      res.writeHead(200, { 'content-type': 'audio/mpeg', 'accept-ranges': 'bytes', 'content-length': size, 'cache-control': 'public, max-age=86400' });
      return fs.createReadStream(SONG_FILE).pipe(res);
    }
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
    const m = u.pathname.match(/^\/api\/(milady|rcc|remilio)\/(\d{1,5})$/);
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
}).listen(PORT, () => log(`Retardio Banners running on http://localhost:${PORT}`));
