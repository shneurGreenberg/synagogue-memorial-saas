const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('path');
const http = require('node:http');
const express = require('express');
const bodyParser = require('body-parser');
const Synagogue = require('../models/Synagogue');
const { corruptHydratedSynagogue, corruptSynagogueData } = require('./helpers/corrupt-document');
const { publicErrorMessage } = require('../lib/http-security');
const { requestContextMiddleware } = require('../lib/request-context');
const { httpErrorFinishMiddleware, wantsJsonError } = require('../lib/http-error-log');
const { installProcessGuards } = require('../lib/process-guards');

const ROOT = path.join(__dirname, '..');

function captureError(fn) {
  const lines = [];
  const original = console.error;
  console.error = (...args) => {
    lines.push(args.map((part) => (typeof part === 'string' ? part : JSON.stringify(part))).join(' '));
  };
  try {
    const result = fn();
    if (result && typeof result.then === 'function') {
      return result.finally(() => {
        console.error = original;
      }).then(() => lines.join('\n'));
    }
    console.error = original;
    return lines.join('\n');
  } catch (err) {
    console.error = original;
    throw err;
  }
}

function walkJs(dir) {
  return fs.readdirSync(dir)
    .filter((name) => name.endsWith('.js'))
    .map((name) => path.join(dir, name));
}

function saveCallIsNewDocument(source, index) {
  const window = source.slice(Math.max(0, index - 8000), index);
  return /new\s+[A-Za-z0-9_.]+\s*\(/.test(window);
}

function catchBodies(source) {
  const bodies = [];
  const re = /catch\s*(?:\([^)]*\))?\s*\{/g;
  let match = re.exec(source);
  while (match) {
    let depth = 1;
    let i = match.index + match[0].length;
    const start = i;
    while (i < source.length && depth > 0) {
      if (source[i] === '{') depth += 1;
      else if (source[i] === '}') depth -= 1;
      i += 1;
    }
    bodies.push(source.slice(start, i - 1));
    match = re.exec(source);
  }
  return bodies;
}

describe('validateModifiedOnly ignores unrelated corruption', () => {
  it('validates a changed slideshow, person, event, theme, and settings path', () => {
    const slideshow = corruptHydratedSynagogue();
    slideshow.set('slideshow.images', [{ url: 'slide-new.jpg', text: 'caption' }]);
    assert.equal(slideshow.validateSync(), undefined);

    const person = corruptHydratedSynagogue();
    person.set('people.0.name', 'Updated Person');
    assert.equal(person.validateSync(), undefined);

    const event = corruptHydratedSynagogue();
    event.set('communityEvents', [{ title: 'Community evening', text: 'Details' }]);
    assert.equal(event.validateSync(), undefined);

    const theme = corruptHydratedSynagogue();
    theme.set('theme.primaryColor', '#112233');
    assert.equal(theme.validateSync(), undefined);

    const settings = corruptHydratedSynagogue();
    settings.set('language', 'he');
    assert.equal(settings.validateSync(), undefined);
  });

  it('still rejects a new invalid value on the modified path', () => {
    const doc = corruptHydratedSynagogue();
    doc.set('theme.tileOpacity', 500);
    const err = doc.validateSync();
    assert.ok(err);
    assert.equal(err.name, 'ValidationError');
    assert.ok(err.errors['theme.tileOpacity']);
  });

  it('still fully validates a brand-new document', () => {
    const fresh = new Synagogue({
      name: 'New',
      slug: 'brand-new',
      adminUsers: [{ displayName: 'missing-username' }],
    });
    const err = fresh.validateSync();
    assert.ok(err);
    assert.ok(err.errors['adminUsers.0.username']);
  });
});

describe('save and empty-catch static scan', () => {
  it('routes and lib do not call .save() on a loaded document', () => {
    const files = [
      ...walkJs(path.join(ROOT, 'routes')),
      ...walkJs(path.join(ROOT, 'lib')),
    ];
    const loadedSaves = [];
    files.forEach((file) => {
      const source = fs.readFileSync(file, 'utf8');
      const re = /\.save\s*\(/g;
      let match = re.exec(source);
      while (match) {
        if (!saveCallIsNewDocument(source, match.index)) {
          loadedSaves.push(`${path.relative(ROOT, file)}:${source.slice(0, match.index).split('\n').length}`);
        }
        match = re.exec(source);
      }
    });
    assert.deepEqual(loadedSaves, []);
  });

  it('routes and app.js have no empty catch without a benign comment', () => {
    const files = [
      ...walkJs(path.join(ROOT, 'routes')),
      path.join(ROOT, 'app.js'),
    ];
    const empty = [];
    files.forEach((file) => {
      const source = fs.readFileSync(file, 'utf8');
      catchBodies(source).forEach((body, index) => {
        const code = body
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\/\/[^\n]*/g, '')
          .trim();
        if (!code && !body.includes('benign:')) {
          empty.push(`${path.relative(ROOT, file)}#${index}`);
        }
      });
    });
    assert.deepEqual(empty, []);
  });
});

describe('server error logging', () => {
  it('logs a thrown route error with name, code, message, and route, never body or cookie', async () => {
    const app = express();
    app.use(requestContextMiddleware);
    app.use(httpErrorFinishMiddleware);
    app.post('/admin/corrupt-fixture/explode', (req, res, next) => {
      const err = new Error('handler failed');
      err.name = 'BoomError';
      err.code = 'E_BOOM';
      next(err);
    });
    app.use((err, req, res, next) => {
      if (res.headersSent) return next(err);
      const message = publicErrorMessage(err);
      if (wantsJsonError(req)) return res.status(500).json({ ok: false, error: message });
      return res.status(500).type('text/plain').send(message);
    });

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const cookie = 'kaddish.sid=secret-session-cookie';
    const bodyText = 'note=do-not-print-body';
    const logged = await captureError(() => new Promise((resolve, reject) => {
      const address = server.address();
      const req = http.request({
        hostname: '127.0.0.1',
        port: address.port,
        method: 'POST',
        path: '/admin/corrupt-fixture/explode',
        headers: {
          Cookie: cookie,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(bodyText),
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      }, (res) => {
        res.resume();
        res.on('end', () => resolve());
      });
      req.on('error', reject);
      req.write(bodyText);
      req.end();
    }));
    await new Promise((resolve) => server.close(resolve));

    assert.match(logged, /\[route-error\]/);
    assert.match(logged, /BoomError/);
    assert.match(logged, /E_BOOM/);
    assert.match(logged, /handler failed/);
    assert.match(logged, /\/admin\/corrupt-fixture\/explode/);
    assert.match(logged, /\[http-error\]/);
    assert.match(logged, /"status":500/);
    assert.equal(logged.includes(cookie), false);
    assert.equal(logged.includes('do-not-print-body'), false);
    assert.equal(logged.includes('secret-session-cookie'), false);
  });

  it('logs ValidationError field paths only', () => {
    const secret = 'private-field-value';
    const err = new Error(`adminUsers.0.username: Path \`username\` is required. Value: ${secret}`);
    err.name = 'ValidationError';
    err.code = 'ERR_VALIDATE';
    err.errors = {
      'adminUsers.0.username': { message: 'required', value: secret },
    };
    const logged = captureError(() => publicErrorMessage(err));
    assert.match(logged, /adminUsers\.0\.username/);
    assert.equal(logged.includes(secret), false);
  });

  it('logs unhandledRejection without exiting', () => {
    installProcessGuards();
    const handlers = process.listeners('unhandledRejection');
    const handler = handlers[handlers.length - 1];
    const logged = captureError(() => {
      handler(Object.assign(new Error('rejected-task'), { code: 'E_REJECT' }));
    });
    assert.match(logged, /\[unhandled\]/);
    assert.match(logged, /Error/);
    assert.match(logged, /E_REJECT/);
    assert.match(logged, /rejected-task/);
  });
});

describe('admin writes succeed when unrelated fields are corrupt', () => {
  const SLUG = 'corrupt-fixture';
  let server;

  before(async () => {
    const synagogueLoad = require('../lib/admin-synagogue-load');
    const corrupt = corruptSynagogueData({ slug: SLUG, people: [{ id: 1, name: 'Legacy', gender: 'not-a-gender' }] });
    synagogueLoad.loadAdminSynagogue = async () => corrupt;
    synagogueLoad.invalidateAdminSynagogueCache = () => {};

    Synagogue.updateOne = async () => ({ acknowledged: true, modifiedCount: 1 });
    const loaded = {
      ...corrupt,
      people: [{ id: 1, name: 'Legacy', gender: 'not-a-gender' }],
      markModified() {},
      save: async () => {
        throw new Error('save() must not run');
      },
    };
    Synagogue.findOne = () => ({
      lean: async () => loaded,
      then: (resolve, reject) => Promise.resolve(loaded).then(resolve, reject),
    });

    const imageOptimize = require('../lib/image-optimize');
    imageOptimize.storeUploadedImageOriginal = () => 'slide-test.jpg';

    delete require.cache[require.resolve('../routes/admin.js')];
    const adminRoutes = require('../routes/admin');
    const app = express();
    app.use(bodyParser.urlencoded({ extended: true }));
    app.use((req, res, next) => {
      req.session = { adminSlug: SLUG, adminUsername: null };
      next();
    });
    app.use('/admin', adminRoutes);
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  function postFile(urlPath, file) {
    const boundary = '----corruptfile';
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="dot.png"\r\nContent-Type: image/png\r\n\r\n`),
      file,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    return new Promise((resolve, reject) => {
      const address = server.address();
      const req = http.request({
        hostname: '127.0.0.1',
        port: address.port,
        method: 'POST',
        path: urlPath,
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': body.length,
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json',
        },
      }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
      });
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }

  function post(urlPath, fields, asMultipart) {
    let body;
    let contentType;
    if (asMultipart) {
      const boundary = '----corruptpost';
      const chunks = Object.entries(fields).map(([name, value]) => Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ));
      chunks.push(Buffer.from(`--${boundary}--\r\n`));
      body = Buffer.concat(chunks);
      contentType = `multipart/form-data; boundary=${boundary}`;
    } else {
      body = new URLSearchParams(fields).toString();
      contentType = 'application/x-www-form-urlencoded';
    }
    return new Promise((resolve, reject) => {
      const address = server.address();
      const req = http.request({
        hostname: '127.0.0.1',
        port: address.port,
        method: 'POST',
        path: urlPath,
        headers: {
          'Content-Type': contentType,
          'Content-Length': Buffer.byteLength(body),
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json',
        },
      }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve({
          status: res.statusCode,
          body: Buffer.concat(chunks).toString('utf8'),
        }));
      });
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }

  it('settings, people, events, and slideshow do not 500', async () => {
    const settings = await post(`/admin/${SLUG}/settings`, {
      language: 'he',
      adminLanguage: 'he',
      primaryColor: '#112233',
    }, true);
    assert.ok(settings.status < 500, settings.body);

    const person = await post(`/admin/${SLUG}/people/add`, {
      surname: 'Cohen',
      givenName: 'Leah',
      gender: 'female',
      month: '1',
      date: '2',
      year: '2000',
    });
    assert.ok(person.status < 500, person.body);

    const edit = await post(`/admin/${SLUG}/people/edit`, {
      id: '1',
      surname: 'Cohen',
      givenName: 'Leah',
      gender: 'female',
      month: '1',
      date: '2',
      year: '2000',
    });
    assert.ok(edit.status < 500, edit.body);

    const event = await post(`/admin/${SLUG}/events/add`, {
      eventTitle: 'Evening',
      eventText: 'Details',
      publishNow: '1',
    });
    assert.equal(event.status, 200);

    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    const upload = await postFile(`/admin/${SLUG}/slideshow/add`, tinyPng);
    assert.equal(upload.status, 200);

    const slideshow = await post(`/admin/${SLUG}/slideshow/settings`, {
      slideshowMode: 'rotate',
      interval: '12',
      mainDuration: '25',
    });
    assert.equal(slideshow.status, 200);
  });
});
