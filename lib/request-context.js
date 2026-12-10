const { AsyncLocalStorage } = require('async_hooks');

const storage = new AsyncLocalStorage();

function slugFromPath(pathName) {
  const pathOnly = String(pathName || '').split('?')[0];
  const match = pathOnly.match(/^\/(?:admin|s)\/([^/]+)/);
  if (!match) return undefined;
  const slug = decodeURIComponent(match[1]);
  if (!slug || slug === 'login' || slug === 'logout') return undefined;
  return slug;
}

function requestContextMiddleware(req, res, next) {
  const route = String((req.originalUrl || req.url || req.path) || '').split('?')[0];
  const context = {
    method: req.method,
    route,
    slug: slugFromPath(route),
  };
  storage.run(context, () => next());
}

function getRequestContext() {
  return storage.getStore() || null;
}

module.exports = {
  requestContextMiddleware,
  getRequestContext,
  slugFromPath,
};
