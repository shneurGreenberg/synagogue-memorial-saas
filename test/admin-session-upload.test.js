const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('fs');
const path = require('path');
const express = require('express');
const { translations } = require('../lib/admin-translations');

const SLUG = 'beit-shemesh';

function request(server, method, urlPath, headers) {
  return new Promise((resolve, reject) => {
    const address = server.address();
    const req = http.request({
      hostname: '127.0.0.1',
      port: address.port,
      method,
      path: urlPath,
      headers: headers || {},
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let data = null;
        try { data = JSON.parse(text); } catch { data = null; }
        resolve({
          status: res.statusCode,
          location: res.headers.location || '',
          text,
          data,
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

describe('expired admin session on slideshow upload', () => {
  let server;

  before(async () => {
    delete require.cache[require.resolve('../routes/admin.js')];
    const adminRoutes = require('../routes/admin');
    const app = express();
    app.use((req, res, next) => {
      req.session = {};
      next();
    });
    app.use('/admin', adminRoutes);
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  it('returns 401 JSON for an unauthenticated XHR upload', async () => {
    const res = await request(server, 'POST', `/admin/${SLUG}/slideshow/add`, {
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
      'Accept-Language': 'en',
    });
    assert.equal(res.status, 401);
    assert.equal(res.data && res.data.ok, false);
    assert.equal(res.data.code, 'session_expired');
    assert.match(res.data.error, /session expired/i);
    assert.equal(res.location, '');
  });

  it('still redirects a normal browser GET to the login page', async () => {
    const res = await request(server, 'GET', `/admin/${SLUG}/dashboard`, {
      Accept: 'text/html',
    });
    assert.equal(res.status, 302);
    assert.equal(res.location, '/admin/login');
    assert.equal(res.data, null);
  });
});

describe('upload size and session copy', () => {
  it('has 10 MB and session-expired strings in he, ru, and en', () => {
    for (const lang of ['he', 'ru', 'en']) {
      assert.match(translations[lang].upload_too_large, /10/);
      assert.ok(translations[lang].session_expired);
    }
    assert.match(translations.en.session_expired, /session expired/i);
    assert.match(translations.he.session_expired, /התחברות/);
    assert.match(translations.ru.session_expired, /Сессия/);
  });

  it('shrinks photos above 8 MB in the browser before upload', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'admin-slideshow.js'), 'utf8');
    assert.match(source, /8 \* 1024 \* 1024/);
    assert.match(source, /createImageBitmap/);
    assert.match(source, /imageOrientation:\s*'from-image'/);
    assert.match(source, /2560/);
    assert.match(source, /0\.85/);
    assert.match(source, /1920/);
    assert.match(source, /0\.7/);
    assert.match(source, /session_expired/);
    assert.match(source, /\/admin\/login/);
    assert.match(source, /status === 413/);
    assert.match(source, /file\.size > MAX_SLIDE_BYTES/);
  });
});
