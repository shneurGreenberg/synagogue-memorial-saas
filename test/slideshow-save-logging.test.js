const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const {
  buildSlideshowAddImages,
  applySlideshowEdit,
  applySlideshowDelete,
} = require('../lib/slideshow-images');
const { logRouteError } = require('../lib/route-error-log');
const { requireSameOrigin } = require('../lib/same-origin');

const ROOT = path.join(__dirname, '..');

function captureError(fn) {
  const lines = [];
  const original = console.error;
  console.error = (...args) => {
    lines.push(args.map((part) => (typeof part === 'string' ? part : JSON.stringify(part))).join(' '));
  };
  try {
    fn();
  } finally {
    console.error = original;
  }
  return lines.join('\n');
}

describe('slideshow image updates ignore unrelated document fields', () => {
  it('add replaces slides with one new image and an id', () => {
    const images = buildSlideshowAddImages('slide-new.jpg');
    assert.equal(images.length, 1);
    assert.equal(images[0].url, 'slide-new.jpg');
    assert.equal(images[0].text, '');
    assert.ok(mongoose.Types.ObjectId.isValid(images[0]._id));
    assert.equal(Object.prototype.hasOwnProperty.call(images[0], 'adminUsers'), false);
  });

  it('edit updates text and optional url by id or slide-N', () => {
    const id = new mongoose.Types.ObjectId();
    const images = [
      { _id: id, url: 'a.jpg', text: 'old' },
      { id: 'legacy', url: 'b.jpg', text: 'keep' },
    ];
    const byId = applySlideshowEdit(images, String(id), { text: 'new', url: 'a2.jpg' });
    assert.equal(byId.found, true);
    assert.equal(byId.images[0].text, 'new');
    assert.equal(byId.images[0].url, 'a2.jpg');
    assert.equal(byId.images[1].text, 'keep');
    const byIndex = applySlideshowEdit(images, 'slide-1', { text: 'idx' });
    assert.equal(byIndex.found, true);
    assert.equal(byIndex.images[1].text, 'idx');
    assert.equal(byIndex.images[1].url, 'b.jpg');
    assert.equal(applySlideshowEdit(images, 'missing', { text: 'x' }).found, false);
  });

  it('delete removes by slide-N or id and leaves the rest', () => {
    const images = [
      { _id: 'a', url: 'a.jpg' },
      { _id: 'b', url: 'b.jpg' },
    ];
    const byIndex = applySlideshowDelete(images, 'slide-0');
    assert.equal(byIndex.found, true);
    assert.deepEqual(byIndex.images.map((slide) => slide._id), ['b']);
    const byId = applySlideshowDelete(images, 'b');
    assert.deepEqual(byId.images.map((slide) => slide._id), ['a']);
    assert.equal(applySlideshowDelete(images, 'nope').found, false);
  });

  it('slideshow handlers write with updateOne and do not call save()', () => {
    const source = fs.readFileSync(path.join(ROOT, 'routes', 'admin.js'), 'utf8');
    const start = source.indexOf("router.post('/:slug/slideshow/add'");
    const end = source.indexOf('// Community events', start);
    const handlers = source.slice(start, end);
    assert.ok(start > 0 && end > start);
    assert.match(handlers, /\$set: \{ 'slideshow\.images':/);
    assert.equal(handlers.includes('.save('), false);
    assert.equal(handlers.includes('markModified'), false);
  });
});

describe('route error logging', () => {
  it('logs ValidationError field paths and never the values or req.body', () => {
    const secret = 'private-username-value';
    const err = new Error('adminUsers.0.username: ' + secret);
    err.name = 'ValidationError';
    err.code = 'ERR_VALIDATE';
    err.errors = {
      'adminUsers.0.username': { message: 'required', value: secret },
      'contacts.0.role': { message: 'bad enum', value: 'not-a-role' },
    };
    const req = {
      method: 'POST',
      baseUrl: '/admin',
      path: '/beit-menachem/slideshow/add',
      body: { image: secret, note: 'do-not-print' },
    };
    const logged = captureError(() => logRouteError(req, err, { status: 500 }));
    assert.match(logged, /\[route-error\]/);
    assert.match(logged, /ValidationError/);
    assert.match(logged, /ERR_VALIDATE/);
    assert.match(logged, /adminUsers\.0\.username/);
    assert.match(logged, /contacts\.0\.role/);
    assert.equal(logged.includes(secret), false);
    assert.equal(logged.includes('not-a-role'), false);
    assert.equal(logged.includes('do-not-print'), false);
    assert.equal(logged.includes('req.body'), false);
  });
});

describe('requireSameOrigin rejection log', () => {
  it('logs hostnames only', () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const req = {
      method: 'POST',
      originalUrl: '/admin/beit-menachem/slideshow/add?token=secret-query',
      path: '/beit-menachem/slideshow/add',
      get(name) {
        const headers = {
          Host: 'board.example:443',
          Origin: 'https://evil.example/private/path?token=secret-query',
          'X-Forwarded-Host': 'board.example',
        };
        return headers[name];
      },
    };
    let status = 0;
    const res = {
      status(code) { status = code; return this; },
      send() { return this; },
    };
    let nextCalled = false;
    const logged = captureError(() => {
      requireSameOrigin(req, res, () => { nextCalled = true; });
    });
    process.env.NODE_ENV = previous;
    assert.equal(nextCalled, false);
    assert.equal(status, 403);
    assert.match(logged, /\[same-origin-reject\]/);
    assert.match(logged, /evil\.example/);
    assert.match(logged, /board\.example/);
    assert.equal(logged.includes('secret-query'), false);
    assert.equal(logged.includes('/private/path'), false);
    assert.equal(logged.includes('token'), false);
  });
});
