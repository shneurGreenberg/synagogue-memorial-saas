const { isHeicBuffer } = require('./upload-magic');

const RASTER_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
  'image/gif',
]);

const AMBIGUOUS_MIME = new Set([
  '',
  'application/octet-stream',
  'binary/octet-stream',
  'application/binary',
  // Busboy reports a missing part Content-Type as text/plain. Magic bytes still decide.
  'text/plain',
]);

const MESSAGES = {
  heic: {
    he: 'קובץ HEIC/HEIF אינו נתמך. המירו אותו ל-JPEG או PNG ובחרו שוב.',
    ru: 'Формат HEIC/HEIF не поддерживается. Конвертируйте файл в JPEG или PNG и выберите его снова.',
    en: 'HEIC/HEIF is not supported. Convert the photo to JPEG or PNG and choose it again.',
  },
  type: {
    he: 'אפשר להעלות רק תמונות JPEG, PNG, WebP או GIF.',
    ru: 'Можно загрузить только изображения JPEG, PNG, WebP или GIF.',
    en: 'Only JPEG, PNG, WebP, or GIF images can be uploaded.',
  },
  invalid: {
    he: 'הקובץ אינו תמונה תקינה. בחרו JPEG או PNG.',
    ru: 'Файл не является корректным изображением. Выберите JPEG или PNG.',
    en: 'This file is not a valid image. Choose a JPEG or PNG.',
  },
  tooBig: {
    he: 'הקובץ גדול מ-50MB. בחרו קובץ קטן יותר.',
    ru: 'Файл больше 50 МБ. Выберите файл меньшего размера.',
    en: 'The file is larger than 50 MB. Choose a smaller file.',
  },
};

function normalizeMime(file) {
  return String((file && file.mimetype) || '').toLowerCase().split(';')[0].trim();
}

function isHeicMime(mime) {
  return mime === 'image/heic'
    || mime === 'image/heif'
    || mime === 'image/heic-sequence'
    || mime === 'image/heif-sequence';
}

function normalizeUploadLang(value) {
  const lang = String(value || '').trim().toLowerCase();
  if (lang.startsWith('ru')) return 'ru';
  if (lang.startsWith('en')) return 'en';
  if (lang.startsWith('he') || lang.startsWith('iw')) return 'he';
  return '';
}

function resolveUploadLang(req) {
  const candidates = [
    req && req.adminLanguage,
    req && req.session && req.session.adminLanguage,
    req && req.body && (req.body.lang || req.body.adminLanguage),
    req && req.query && (req.query.lang || req.query.adminLanguage),
  ];
  for (const value of candidates) {
    const lang = normalizeUploadLang(value);
    if (lang) return lang;
  }
  const header = req && typeof req.get === 'function' ? req.get('Accept-Language') : '';
  if (header) {
    const first = String(header).split(',')[0];
    const lang = normalizeUploadLang(first);
    if (lang) return lang;
  }
  return '';
}

function uploadMessage(code, lang) {
  const pack = MESSAGES[code] || MESSAGES.invalid;
  if (lang === 'he' || lang === 'ru' || lang === 'en') return pack[lang];
  return `${pack.he} ${pack.ru}`;
}

function userFacingUploadError(code, req) {
  const err = new Error(uploadMessage(code, resolveUploadLang(req)));
  err.userFacing = true;
  err.status = code === 'tooBig' ? 413 : 400;
  err.code = code === 'tooBig' ? 'LIMIT_FILE_SIZE' : code;
  return err;
}

function classifyImageMime(file, { allowSvg = false } = {}) {
  const mime = normalizeMime(file);
  if (isHeicMime(mime)) return 'heic';
  if (RASTER_MIME.has(mime) || AMBIGUOUS_MIME.has(mime)) return 'ok';
  if (allowSvg && (mime === 'image/svg+xml' || mime === 'image/svg')) return 'ok';
  return 'type';
}

function imageFileFilter({ svgFields = [] } = {}) {
  const fields = Array.isArray(svgFields) ? svgFields : [];
  return function imageUploadFileFilter(req, file, cb) {
    const kind = classifyImageMime(file, { allowSvg: fields.includes(file.fieldname) });
    if (kind === 'ok') return cb(null, true);
    return cb(userFacingUploadError(kind, req));
  };
}

function normalizeUploadError(err, req) {
  if (!err) return err;
  if (err.userFacing) return err;
  if (err.code === 'LIMIT_FILE_SIZE') return userFacingUploadError('tooBig', req);
  if (err.name === 'MulterError' || err.code === 'LIMIT_UNEXPECTED_FILE') {
    return userFacingUploadError('type', req);
  }
  if (err.code === 'heic' || err.message === 'heic') return userFacingUploadError('heic', req);
  if (err.code === 'invalid' || err.message === 'invalid' || err.message === 'Invalid image file') {
    return userFacingUploadError('invalid', req);
  }
  if (err.code === 'type' || err.message === 'image_only') return userFacingUploadError('type', req);
  return err;
}

function wantsUploadJson(req) {
  return !!(
    req
    && (
      req.xhr
      || (typeof req.get === 'function' && (
        req.get('X-Requested-With') === 'XMLHttpRequest'
        || req.get('X-Onboarding-Submit') === '1'
        || String(req.get('Accept') || '').includes('json')
      ))
    )
  );
}

function sendUploadRejection(req, res, err) {
  const friendly = normalizeUploadError(err, req);
  const status = friendly.userFacing ? (friendly.status || 400) : 400;
  const message = friendly.message || uploadMessage('invalid', resolveUploadLang(req));
  if (wantsUploadJson(req)) {
    return res.status(status).json({ ok: false, error: message, message });
  }
  return res.status(status).type('text/plain').send(message);
}

function rejectHeicBuffer(req, res, buffer) {
  if (!isHeicBuffer(buffer)) return false;
  sendUploadRejection(req, res, userFacingUploadError('heic', req));
  return true;
}

module.exports = {
  AMBIGUOUS_MIME,
  RASTER_MIME,
  classifyImageMime,
  imageFileFilter,
  isHeicMime,
  normalizeUploadError,
  rejectHeicBuffer,
  resolveUploadLang,
  sendUploadRejection,
  uploadMessage,
  userFacingUploadError,
  wantsUploadJson,
};
