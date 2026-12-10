const { getTranslator } = require('./admin-translations');
const { normalizeAdminLang } = require('./admin-locale');
const { loadAdminSynagogue } = require('./admin-synagogue-load');
const { resolveCommunityDisplayName } = require('./community-display-name');
const { adminSlugMismatch, loginUrlForSlug } = require('./admin-session-slug');
const {
  isRoutableAdminCommunitySlug,
  normalizeAdminRouteSlugParam,
} = require('./admin-community-slug');

function wantsJson(req) {
  return req.get('X-Requested-With') === 'XMLHttpRequest' || req.query.ajax === '1';
}

async function resolveWrongCommunityLang(req) {
  const sessionSlug = req.session && req.session.adminSlug;
  if (!sessionSlug) {
    return 'he';
  }
  try {
    const synagogue = await loadAdminSynagogue(sessionSlug, 'context');
    if (!synagogue) {
      return 'he';
    }
    if (req.session.adminUsername) {
      const users = synagogue.adminUsers || [];
      const user = users.find((entry) => String(entry.username || '').toLowerCase()
        === String(req.session.adminUsername || '').toLowerCase());
      if (user && user.adminLanguage) {
        return normalizeAdminLang(user.adminLanguage);
      }
    }
    return normalizeAdminLang(synagogue.adminLanguage || synagogue.language || 'he');
  } catch (err) {
    console.error('[swallowed]', 'admin.wrongCommunity.lang', err && err.name, err && err.code, err && err.message);
    return 'he';
  }
}

async function renderAdminWrongCommunity(req, res) {
  const targetSlug = String(req.params.slug || '').trim();
  const sessionSlug = String(req.session.adminSlug || '').trim();
  const lang = await resolveWrongCommunityLang(req);
  const t = getTranslator(lang);
  const loginUrl = loginUrlForSlug(targetSlug);
  const loginAfterLogoutUrl = `/admin/logout?next=${encodeURIComponent(loginUrl)}`;
  const logoutUrl = loginAfterLogoutUrl;

  if (wantsJson(req)) {
    return res.status(403).json({
      ok: false,
      error: 'wrong_community',
      loginUrl: loginAfterLogoutUrl,
      logoutUrl,
    });
  }

  let targetCommunityName = targetSlug;
  try {
    const target = await loadAdminSynagogue(targetSlug, 'context');
    if (target) {
      targetCommunityName = resolveCommunityDisplayName(target, lang) || targetSlug;
    }
  } catch (err) {
    console.error('[swallowed]', 'admin.wrongCommunity.name', err && err.name, err && err.code, err && err.message);
  }

  return res.status(403).render('admin/wrong-community', {
    layout: false,
    lang,
    dir: lang === 'he' ? 'rtl' : 'ltr',
    targetSlug,
    targetCommunityName,
    sessionSlug,
    loginUrl: loginAfterLogoutUrl,
    logoutUrl,
    title: t('admin_wrong_community_title'),
    message: t('admin_wrong_community_message'),
    loginButton: t('admin_wrong_community_login'),
    logoutButton: t('admin_wrong_community_logout_first'),
    backToMyCommunity: t('admin_wrong_community_back'),
    myCommunityUrl: sessionSlug ? `/admin/${encodeURIComponent(sessionSlug)}/dashboard` : '/admin/login',
    t,
  });
}

async function handleAdminCommunitySlugGuard(req, res, next) {
  const routeSlug = normalizeAdminRouteSlugParam(req.params.slug);
  if (!isRoutableAdminCommunitySlug(routeSlug)) {
    return res.status(404).send('Not found');
  }

  const sessionSlug = normalizeAdminRouteSlugParam(req.session && req.session.adminSlug);
  if (!sessionSlug || routeSlug === sessionSlug || !adminSlugMismatch(req)) {
    return next();
  }

  try {
    const target = await loadAdminSynagogue(routeSlug, 'context');
    if (!target) {
      return res.status(404).send('Not found');
    }
  } catch (err) {
    return next(err);
  }

  return renderAdminWrongCommunity(req, res);
}

module.exports = {
  handleAdminCommunitySlugGuard,
  renderAdminWrongCommunity,
  wantsJson,
};
