/**
 * EvenBorders by Storitellah — server.js
 * Zero-dependency local server using only Node.js standard library.
 * Modules used: http, fs, path, child_process, crypto
 */

'use strict';

const http        = require('http');
const fs          = require('fs');
const path        = require('path');
const { execFile } = require('child_process');
const crypto      = require('crypto');

// ─── Config ───────────────────────────────────────────────────────────────────
const PORT        = 3737;
const OUTPUT_DIR  = path.join(__dirname, 'output');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

[OUTPUT_DIR, UPLOADS_DIR].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// ─── MIME map ─────────────────────────────────────────────────────────────────
function getMime(ext) {
  const m = {
    '.html':'text/html', '.js':'application/javascript', '.css':'text/css',
    '.json':'application/json', '.jpg':'image/jpeg', '.jpeg':'image/jpeg',
    '.png':'image/png', '.webp':'image/webp', '.tiff':'image/tiff',
    '.tif':'image/tiff', '.heic':'image/heic', '.gif':'image/gif',
    '.svg':'image/svg+xml', '.txt':'text/plain', '.csv':'text/csv',
    '.xml':'application/xml', '.webmanifest':'application/manifest+json',
  };
  return m[ext.toLowerCase()] || 'application/octet-stream';
}

// ─── Read full request body ───────────────────────────────────────────────────
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end',  () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// ─── Multipart parser ─────────────────────────────────────────────────────────
// Parses multipart/form-data into an array of { fieldname, filename, data, contentType }
function parseMultipart(buffer, boundary) {
  const results = [];
  const CRLF    = Buffer.from('\r\n');
  const dash2   = Buffer.from('--');
  const bound   = Buffer.from(boundary);

  // delimiter = \r\n--<boundary>
  const delim   = Buffer.concat([CRLF, dash2, bound]);
  // first part starts right after --<boundary>\r\n
  const start   = Buffer.concat([dash2, bound, CRLF]);

  let pos = bufIndexOf(buffer, start, 0);
  if (pos === -1) return results;
  pos += start.length;

  while (pos < buffer.length) {
    // find next delimiter
    const delimPos = bufIndexOf(buffer, delim, pos);
    const partEnd  = delimPos === -1 ? buffer.length : delimPos;

    // split headers from body at \r\n\r\n
    const headerEnd = bufIndexOf(buffer, Buffer.from('\r\n\r\n'), pos);
    if (headerEnd === -1 || headerEnd > partEnd) break;

    const headerStr = buffer.slice(pos, headerEnd).toString('latin1');
    const bodyStart = headerEnd + 4;
    const body      = buffer.slice(bodyStart, partEnd);

    // parse Content-Disposition
    const dispMatch = headerStr.match(/Content-Disposition:[^\r\n]*name="([^"]+)"/i);
    const fileMatch = headerStr.match(/filename="([^"]*)"/i);
    const ctMatch   = headerStr.match(/Content-Type:\s*([^\r\n]+)/i);

    if (dispMatch) {
      results.push({
        fieldname:   dispMatch[1],
        filename:    fileMatch ? fileMatch[1] : null,
        contentType: ctMatch  ? ctMatch[1].trim() : 'application/octet-stream',
        data:        body,
      });
    }

    if (delimPos === -1) break;
    pos = delimPos + delim.length;

    // check for closing --
    if (buffer.slice(pos, pos + 2).toString() === '--') break;
    pos += 2; // skip \r\n after delimiter
  }

  return results;
}

function bufIndexOf(buf, search, from) {
  from = from || 0;
  const sl = search.length;
  outer: for (let i = from; i <= buf.length - sl; i++) {
    for (let j = 0; j < sl; j++) {
      if (buf[i + j] !== search[j]) continue outer;
    }
    return i;
  }
  return -1;
}

// ─── EXIF via macOS mdls ──────────────────────────────────────────────────────
function extractMetadata(filePath) {
  return new Promise(resolve => {
    execFile('mdls', [filePath], { timeout: 8000 }, (err, stdout) => {
      if (err) { resolve({}); return; }

      const get = key => {
        const re = new RegExp(`${key}\\s*=\\s*(.+)`);
        const m  = stdout.match(re);
        if (!m) return null;
        const v = m[1].trim().replace(/^"|"$/g, '');
        return (v === '(null)' || v === '') ? null : v;
      };

      const meta = {};
      const fields = {
        captureDate:   'kMDItemContentCreationDate',
        gpsLatitude:   'kMDItemLatitude',
        gpsLongitude:  'kMDItemLongitude',
        cameraMake:    'kMDItemAcquisitionMake',
        cameraModel:   'kMDItemAcquisitionModel',
        lensModel:     'kMDItemLensModel',
        pixelWidth:    'kMDItemPixelWidth',
        pixelHeight:   'kMDItemPixelHeight',
        focalLength:   'kMDItemFocalLength',
        isoSpeed:      'kMDItemISOSpeed',
        aperture:      'kMDItemAperture',
        exposureTime:  'kMDItemExposureTimeSeconds',
        colorSpace:    'kMDItemColorSpace',
        dpiResX:       'kMDItemResolutionWidthDPI',
        dpiResY:       'kMDItemResolutionHeightDPI',
      };

      for (const [k, v] of Object.entries(fields)) {
        const val = get(v);
        if (val) meta[k] = val;
      }

      try {
        const stat = fs.statSync(filePath);
        meta.fileSize     = stat.size;
        meta.fileCreated  = stat.birthtime.toISOString();
        meta.fileModified = stat.mtime.toISOString();
      } catch {}

      resolve(meta);
    });
  });
}

// ─── Safe filename ────────────────────────────────────────────────────────────
function safeName(original) {
  const ext  = path.extname(original);
  const base = path.basename(original, ext).replace(/[^a-zA-Z0-9_\-\.]/g, '_').slice(0, 120);
  const uid  = crypto.randomBytes(6).toString('hex');
  return `${uid}_${base}${ext}`;
}

// ─── JSON response helper ─────────────────────────────────────────────────────
function jsonRes(res, data, status) {
  status = status || 200;
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type':  'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

// ─── Static file helper ───────────────────────────────────────────────────────
function serveFile(res, filePath, download) {
  if (!fs.existsSync(filePath)) { res.writeHead(404); res.end('Not found'); return; }
  const ext  = path.extname(filePath);
  const stat = fs.statSync(filePath);
  const headers = {
    'Content-Type':   getMime(ext),
    'Content-Length': stat.size,
    'Cache-Control':  'no-store',
  };
  if (download) headers['Content-Disposition'] = `attachment; filename="${path.basename(filePath)}"`;
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

// ─── Route handler ────────────────────────────────────────────────────────────
async function handleRequest(req, res) {
  // CORS for same-origin localhost requests
  res.setHeader('Access-Control-Allow-Origin',  'http://localhost:' + PORT);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const url      = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  // ── GET / → index.html ──────────────────────────────────────────────────────
  if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
    serveFile(res, path.join(__dirname, 'index.html'));
    return;
  }

  // ── GET static app-shell files (PWA) ─────────────────────────────────────────
  const STATIC_FILES = ['/manifest.webmanifest', '/sw.js', '/icon-192.png', '/icon-512.png', '/robots.txt', '/sitemap.xml'];
  if (req.method === 'GET' && STATIC_FILES.includes(pathname)) {
    const fp = path.join(__dirname, pathname.slice(1));
    if (pathname === '/manifest.webmanifest' && fs.existsSync(fp)) {
      res.writeHead(200, {
        'Content-Type':  'application/manifest+json',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(fp).pipe(res);
    } else {
      serveFile(res, fp);
    }
    return;
  }

  // ── POST /api/upload ─────────────────────────────────────────────────────────
  // Accepts multipart/form-data with one or more "file" fields.
  if (req.method === 'POST' && pathname === '/api/upload') {
    const ct       = req.headers['content-type'] || '';
    const bmatch   = ct.match(/boundary=(?:"([^"]+)"|([^\s;]+))/);
    if (!bmatch) { jsonRes(res, { error: 'No multipart boundary' }, 400); return; }
    const boundary = bmatch[1] || bmatch[2];

    let body;
    try { body = await readBody(req); } catch { jsonRes(res, { error: 'Read error' }, 500); return; }

    const parts = parseMultipart(body, boundary);
    const files = parts.filter(p => p.filename);

    if (!files.length) { jsonRes(res, { error: 'No files in upload' }, 400); return; }

    const results = [];
    for (const part of files) {
      const name       = safeName(part.filename || 'upload.bin');
      const uploadPath = path.join(UPLOADS_DIR, name);
      fs.writeFileSync(uploadPath, part.data);
      const meta = await extractMetadata(uploadPath);
      results.push({ id: name, filename: part.filename, uploadPath, meta });
    }

    jsonRes(res, { files: results });
    return;
  }

  // ── POST /api/save ───────────────────────────────────────────────────────────
  // Saves a base64 data-URL as a file in the output folder.
  if (req.method === 'POST' && pathname === '/api/save') {
    let body;
    try { body = await readBody(req); } catch { jsonRes(res, { error: 'Read error' }, 500); return; }

    let data;
    try { data = JSON.parse(body.toString('utf8')); } catch { jsonRes(res, { error: 'Invalid JSON' }, 400); return; }

    const { filename, dataUrl } = data;
    if (!dataUrl || !filename) { jsonRes(res, { error: 'Missing filename or dataUrl' }, 400); return; }

    const base64  = dataUrl.replace(/^data:[^;]+;base64,/, '');
    const buf     = Buffer.from(base64, 'base64');
    const safeFN  = filename.replace(/[^a-zA-Z0-9_\-\.]/g, '_').slice(0, 200);
    const outPath = path.join(OUTPUT_DIR, safeFN);

    try {
      fs.writeFileSync(outPath, buf);
      jsonRes(res, { saved: true, path: outPath, size: buf.length, name: safeFN });
    } catch (e) {
      jsonRes(res, { error: e.message }, 500);
    }
    return;
  }

  // ── POST /api/manifest ───────────────────────────────────────────────────────
  if (req.method === 'POST' && pathname === '/api/manifest') {
    let body;
    try { body = await readBody(req); } catch { jsonRes(res, { error: 'Read error' }, 500); return; }
    let data;
    try { data = JSON.parse(body.toString('utf8')); } catch { jsonRes(res, { error: 'Invalid JSON' }, 400); return; }
    const ts   = new Date().toISOString().replace(/[:.]/g, '-');
    const mPath = path.join(OUTPUT_DIR, `manifest_${ts}.json`);
    fs.writeFileSync(mPath, JSON.stringify(data, null, 2));
    jsonRes(res, { saved: true, path: mPath });
    return;
  }

  // ── GET /api/outputs ─────────────────────────────────────────────────────────
  if (req.method === 'GET' && pathname === '/api/outputs') {
    const files = fs.existsSync(OUTPUT_DIR)
      ? fs.readdirSync(OUTPUT_DIR).map(f => {
          const fp   = path.join(OUTPUT_DIR, f);
          const stat = fs.statSync(fp);
          return { name: f, size: stat.size, modified: stat.mtime.toISOString() };
        })
      : [];
    jsonRes(res, { files });
    return;
  }

  // ── POST /api/clear-uploads ──────────────────────────────────────────────────
  if (req.method === 'POST' && pathname === '/api/clear-uploads') {
    try {
      fs.readdirSync(UPLOADS_DIR).forEach(f => {
        try { fs.unlinkSync(path.join(UPLOADS_DIR, f)); } catch {}
      });
    } catch {}
    jsonRes(res, { cleared: true });
    return;
  }

  // ── GET /uploads/<name> ──────────────────────────────────────────────────────
  if (req.method === 'GET' && pathname.startsWith('/uploads/')) {
    const fname = pathname.slice(9);
    serveFile(res, path.join(UPLOADS_DIR, fname));
    return;
  }

  // ── GET /output/<name> ───────────────────────────────────────────────────────
  if (req.method === 'GET' && pathname.startsWith('/output/')) {
    const fname = pathname.slice(8);
    serveFile(res, path.join(OUTPUT_DIR, fname), true);
    return;
  }

  res.writeHead(404);
  res.end('Not found');
}

// ─── Start server ─────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  handleRequest(req, res).catch(err => {
    console.error('Request error:', err);
    if (!res.headersSent) { res.writeHead(500); res.end('Internal error'); }
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  ┌──────────────────────────────────────────┐');
  console.log('  │   EvenBorders by Storitellah             │');
  console.log('  │   https://storitellah.com                │');
  console.log('  ├──────────────────────────────────────────┤');
  console.log(`  │   Open → http://localhost:${PORT}           │`);
  console.log(`  │   Output → ${OUTPUT_DIR.replace(process.env.HOME || '', '~')}    │`);
  console.log('  │   Press Ctrl+C to stop                   │');
  console.log('  └──────────────────────────────────────────┘');
  console.log('');
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n  ✗ Port ${PORT} is already in use.`);
    console.error(`    Stop the other process or change PORT in server.js\n`);
  } else {
    console.error('Server error:', err);
  }
  process.exit(1);
});
