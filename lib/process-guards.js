let installed = false;

function logUnhandled(err) {
  const error = err instanceof Error ? err : new Error(typeof err === 'string' ? err : 'unhandled');
  console.error('[unhandled]', error.name, error.code, error.message, error.stack);
}

function installProcessGuards() {
  if (installed) return;
  installed = true;
  process.on('unhandledRejection', (err) => {
    logUnhandled(err);
  });
  process.on('uncaughtException', (err) => {
    logUnhandled(err);
    process.exit(1);
  });
}

module.exports = {
  installProcessGuards,
  logUnhandled,
};
