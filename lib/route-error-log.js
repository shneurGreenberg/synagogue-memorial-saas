function validationMessage(err) {
  if (!err || err.name !== 'ValidationError' || !err.errors || typeof err.errors !== 'object') {
    return err && err.message ? String(err.message) : '';
  }
  return Object.keys(err.errors).join(', ');
}

function safeStack(err, message) {
  if (!err || !err.stack) return undefined;
  if (err.name !== 'ValidationError') return err.stack;
  const original = err.message ? String(err.message) : '';
  if (!original) return err.stack;
  return String(err.stack).split(original).join(message);
}

function logRouteError(req, err, extra) {
  const error = err || {};
  const message = validationMessage(error);
  const payload = {
    method: req && req.method,
    route: `${(req && req.baseUrl) || ''}${(req && req.path) || ''}`,
    status: extra && extra.status,
    name: error.name,
    code: error.code,
    message,
    stack: safeStack(error, message),
  };
  console.error('[route-error]', JSON.stringify(payload));
}

function logSameOriginReject(req, details) {
  const info = details || {};
  const pathOnly = String((req && (req.originalUrl || req.url || req.path)) || '').split('?')[0];
  console.error('[same-origin-reject]', {
    method: req && req.method,
    path: pathOnly,
    originHost: info.originHost || '',
    refererHost: info.refererHost || '',
    expectedHost: info.expectedHost || '',
    xForwardedHost: Boolean(info.xForwardedHost),
  });
}

module.exports = {
  logRouteError,
  logSameOriginReject,
  validationMessage,
  safeStack,
};
