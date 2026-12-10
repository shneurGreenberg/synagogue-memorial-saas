const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('fs');
const path = require('path');
const express = require('express');
const { MAX_UPLOAD_BYTES } = require('../lib/upload-limits');

const SLUG = 'upload-fix-shul';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const HEIC = Buffer.from([
  0x00, 0x00, 0x00, 0x18,
  0x66, 0x74, 0x79, 0x70,
  0x68, 0x65, 0x69, 0x63,
  0x00, 0x00, 0x00, 0x00,
  0x6d, 0x69, 0x66, 0x31,
]);

function multipart(filename, contentType, body) {
  const boundary = '----uploadfixboundary';
  const typeLine = contentType == null ? '' : `Content-Type: ${contentType}\r\n`;
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${filename}"\r\n${typeLine}\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat([head, body, tail]),
  };
}

function request(server, headers, body) {
  return new Promise((resolve, reject) => {
    const address = server.address();
    const req = http.request({
      hostname: '127.0.0.1',
      port: address.port,
      method: 'POST',
      path: `/admin/${SLUG}/slideshow/add`,
      headers,
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let data = null;
        try { data = JSON.parse(text); } catch { data = null; }
        resolve({ status: res.statusCode, text, data });
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

describe('slideshow image upload errors', () => {
  let server;
  let previousEnv;

  before(async () => {
    previousEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    const synagogueLoad = require('../lib/admin-synagogue-load');
    synagogueLoad.loadAdminSynagogue = async () => ({
      slug: SLUG,
      adminLanguage: 'en',
      adminUsers: [],
      slideshow: { images: [] },
    });
    synagogueLoad.invalidateAdminSynagogueCache = () => {};

    const Synagogue = require('../models/Synagogue');
    Synagogue.findOne = async () => ({
      slug: SLUG,
      slideshow: { images: [] },
      markModified() {},
      save: async () => {},
    });
    Synagogue.updateOne = async () => ({ acknowledged: true, modifiedCount: 1 });

    const imageOptimize = require('../lib/image-optimize');
    imageOptimize.storeUploadedImageOriginal = (filePath) => {
      const name = path.basename(filePath || '');
      try { fs.unlinkSync(filePath); } catch { /* already moved */ }
      return name || 'slide.jpg';
    };

    delete require.cache[require.resolve('../routes/admin.js')];
    const adminRoutes = require('../routes/admin');
    const app = express();
    app.use((req, res, next) => {
      req.session = { adminSlug: SLUG, adminUsername: null };
      next();
    });
    app.use('/admin', adminRoutes);
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
  });

  after(async () => {
    process.env.NODE_ENV = previousEnv;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  function headers(contentType, length) {
    return {
      'Content-Type': contentType,
      'Content-Length': length,
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    };
  }

  it('accepts a JPEG labeled application/octet-stream', async () => {
    const part = multipart('photo.bin', 'application/octet-stream', JPEG);
    const res = await request(server, headers(part.contentType, part.body.length), part.body);
    assert.equal(res.status, 200);
    assert.equal(res.data && res.data.ok, true);
  });

  it('accepts a JPEG with an empty MIME type', async () => {
    const part = multipart('photo.jpg', null, JPEG);
    const res = await request(server, headers(part.contentType, part.body.length), part.body);
    assert.equal(res.status, 200);
    assert.equal(res.data && res.data.ok, true);
  });

  it('rejects HEIC with a readable 400 in production', async () => {
    const part = multipart('IMG.HEIC', 'image/heic', HEIC);
    const res = await request(server, headers(part.contentType, part.body.length), part.body);
    assert.equal(res.status, 400);
    assert.equal(res.data && res.data.ok, false);
    assert.match(res.data.error, /HEIC|JPEG|PNG/);
    assert.notEqual(res.data.error, 'Internal server error');
  });

  it('rejects a HEIC payload sent as octet-stream', async () => {
    const part = multipart('IMG.HEIC', 'application/octet-stream', HEIC);
    const res = await request(server, headers(part.contentType, part.body.length), part.body);
    assert.equal(res.status, 400);
    assert.match(res.data.error, /HEIC/);
  });

  it('rejects a text file with 400, not 500', async () => {
    const part = multipart('notes.txt', 'text/plain', Buffer.from('not an image'));
    const res = await request(server, headers(part.contentType, part.body.length), part.body);
    assert.equal(res.status, 400);
    assert.equal(res.data.ok, false);
    assert.match(res.data.error, /JPEG|PNG/);
    assert.notEqual(res.text, 'Internal server error');
  });

  it('rejects an oversize upload with 4xx and a readable message', async () => {
    const part = multipart('big.jpg', 'image/jpeg', Buffer.alloc(1024, 1));
    const oversized = Buffer.concat([
      part.body.subarray(0, part.body.length - 64),
      Buffer.alloc(MAX_UPLOAD_BYTES + 1, 0x61),
      part.body.subarray(part.body.length - 64),
    ]);
    const res = await request(server, headers(part.contentType, oversized.length), oversized);
    assert.ok(res.status >= 400 && res.status < 500, `status ${res.status} body ${res.text}`);
    assert.match(res.data.error, /50/);
    assert.notEqual(res.data.error, 'Internal server error');
  });
});

describe('slideshow upload client', () => {
  it('checks size and HEIC before upload and explains a non-JSON response', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'admin-slideshow.js'), 'utf8');
    assert.match(source, /file\.size > MAX_SLIDE_BYTES/);
    assert.match(source, /isHeicSlide/);
    assert.doesNotMatch(source, /Unexpected server response/);
    assert.match(source, /labels\.badResponse/);
  });
});
