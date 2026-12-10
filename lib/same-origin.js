const { logSameOriginReject } = require('./route-error-log');

function getRequestHost(req) {
  const forwarded = String(req.get('X-Forwarded-Host') || '')
    .split(',')[0]
    .trim();
  return forwarded || String(req.get('Host') || '').trim();
}

function hostnameFromHostHeader(hostHeader) {
  if (!hostHeader) {
    return '';
  }

  try {
    return new URL(`http://${hostHeader}`).hostname.toLowerCase();
  } catch {
    // benign: host header was not a URL; use the raw host
    return String(hostHeader).split(':')[0].toLowerCase();
  }
}

function hostFromUrl(value) {
  if (!value) return '';
  return new URL(value).hostname.toLowerCase();
}

function requireSameOrigin(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return next();
  }

  if (process.env.NODE_ENV !== 'production') {
    return next();
  }

  const hostHeader = getRequestHost(req);
  const expectedHost = hostnameFromHostHeader(hostHeader);
  if (!expectedHost) {
    return next();
  }

  const origin = req.get('Origin');
  const referer = req.get('Referer');
  const xForwardedHost = Boolean(String(req.get('X-Forwarded-Host') || '').trim());
  let originHost = '';
  let refererHost = '';
  let sourceHost = '';

  try {
    if (origin) {
      originHost = hostFromUrl(origin);
      sourceHost = originHost;
    } else if (referer) {
      refererHost = hostFromUrl(referer);
      sourceHost = refererHost;
    }
  } catch {
    logSameOriginReject(req, {
      originHost, refererHost, expectedHost, xForwardedHost,
    });
    return res.status(403).send('Forbidden');
  }

  if (!sourceHost) {
    logSameOriginReject(req, {
      originHost, refererHost, expectedHost, xForwardedHost,
    });
    return res.status(403).send('Forbidden');
  }

  if (sourceHost === expectedHost) {
    return next();
  }

  if (!originHost && referer) {
    try { refererHost = hostFromUrl(referer); } catch { refererHost = ''; /* benign: referer was not a URL */ }
  }

  logSameOriginReject(req, {
    originHost, refererHost, expectedHost, xForwardedHost,
  });
  return res.status(403).send('Forbidden');
}

module.exports = {
  requireSameOrigin,
  getRequestHost,
  hostnameFromHostHeader,
};
