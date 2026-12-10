const express = require('express');

const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'all', 'use', 'head', 'options'];

function wrapHandler(handler) {
  if (typeof handler !== 'function') return handler;
  if (handler.length >= 4) return handler;
  return function asyncRoute(req, res, next) {
    let result;
    try {
      result = handler(req, res, next);
    } catch (err) {
      next(err);
      return undefined;
    }
    if (result && typeof result.then === 'function') {
      result.catch(next);
    }
    return result;
  };
}

function createAsyncRouter(options) {
  const router = express.Router(options);
  METHODS.forEach((method) => {
    const original = router[method];
    if (typeof original !== 'function') return;
    router[method] = function wrappedMethod(...args) {
      return original.apply(this, args.map(wrapHandler));
    };
  });
  return router;
}

module.exports = {
  createAsyncRouter,
  wrapHandler,
};
