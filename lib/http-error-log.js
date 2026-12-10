function routePath(req) {
  return String((req && (req.originalUrl || req.url || req.path)) || '').split('?')[0];
}

function isWatchedClientError(req, status) {
  if (status >= 500) return true;
  if (status < 400) return false;
  const route = routePath(req);
  if (route.startsWith('/admin') || route.startsWith('/master') || route.startsWith('/join')) {
    return true;
  }
  if (/^\/s\/[^/]+\/api(\/|$)/.test(route)) return true;
  if (req && req.method === 'POST' && /^\/s\/[^/]+\/(add-name|donation-setup)(\/|$)/.test(route)) {
    return true;
  }
  return false;
}

function httpErrorFinishMiddleware(req, res, next) {
  res.on('finish', () => {
    const status = res.statusCode;
    if (!isWatchedClientError(req, status)) return;
    const lengthHeader = res.getHeader('content-length');
    console.error('[http-error]', JSON.stringify({
      method: req.method,
      route: routePath(req),
      status,
      contentLength: lengthHeader == null ? undefined : String(lengthHeader),
    }));
  });
  next();
}

function wantsJsonError(req) {
  if (!req) return false;
  if (req.xhr) return true;
  const requestedWith = String(req.get ? (req.get('x-requested-with') || '') : '');
  if (requestedWith.toLowerCase() === 'xmlhttprequest') return true;
  const accept = String(req.get ? (req.get('accept') || '') : '');
  if (accept.includes('application/json')) return true;
  const contentType = String(req.get ? (req.get('content-type') || '') : '');
  return contentType.includes('application/json');
}

module.exports = {
  httpErrorFinishMiddleware,
  wantsJsonError,
  isWatchedClientError,
  routePath,
};
