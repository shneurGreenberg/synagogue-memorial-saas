const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const Synagogue = require('../models/Synagogue');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { verifyPassword, ensureHashed, hashPassword } = require('../lib/password');
const { sanitizeRichText } = require('../lib/sanitize');
const { enrichSynagogueForAdmin, normalizeTitles, sanitizeHexColor, resolveAdminColorMode } = require('../lib/admin-theme');
const { getTranslator } = require('../lib/admin-translations');
const { getAdminLocaleContext, normalizeAdminLang } = require('../lib/admin-locale');
const { BOARD_THEME_DEFAULTS } = require('../lib/board-defaults');
const { parsePhotoCropFromBody } = require('../lib/photo-crop');
const { parseBoardFeaturesFromBody } = require('../lib/board-features');
const { buildBoardSettingsUpdate } = require('../lib/admin-board-settings-save');
const { syncAutoDonationQrAfterUrlChange, syncAutoCommunityQrTargets } = require('../lib/default-community-qr');
const { communityPublicPath, resolveRuBaseUrl } = require('../lib/public-base-url');
const { invalidateBoardCache } = require('../lib/board-cache');
const { loadAdminSynagogue, invalidateAdminSynagogueCache } = require('../lib/admin-synagogue-load');
const { parsePermanentFromBody } = require('../lib/permanent-person');
const { prayerTimeRowsForAdmin, normalizeBoardMode } = require('../lib/board-mode');
const {
    parseOptionalDeathDate,
    parseDeathDateFields,
    countPeopleWithoutDeathDate,
} = require('../lib/death-date');
const {
    summarizeBoardScreens,
    resolvePublishedVersion,
    formatPublishedAt,
} = require('../lib/board-publish');
const { loadChangelog, currentCodeVersion, hasUnseenRelease } = require('../lib/changelog');
const { refreshCommunityDisplayScreens } = require('../lib/refresh-display-screens');
const {
  normalizeSnapshot,
  saveViewThumbnail,
  deleteScreenshot,
  buildApplyUpdate,
  designOnlySnapshot,
  findSavedView,
  normalizeSavedViews,
  repairSavedViewsInDb,
  savedViewsNeedRepair,
  serializeSavedViews,
} = require('../lib/saved-views');
const { adminSlugMismatch } = require('../lib/admin-session-slug');
const { handleAdminCommunitySlugGuard, renderAdminWrongCommunity } = require('../lib/admin-wrong-community');
const { parseMemorialQrPanelFromBody, memorialQrPanelToUpdate } = require('../lib/memorial-qr-panel');
const {
  parseBoardSubtitleFromBody,
  boardSubtitleToUpdate,
  parseBoardSubtitleThemeFromBody,
  boardSubtitleThemeToUpdate,
} = require('../lib/board-subtitle');
const { parseSlideshowSettingsBody, parseSlideshowScheduleFromBody, hasSlideshowSchedulePayload } = require('../lib/slideshow-admin-settings');
const {
  parseFontScalesFromBody,
  normalizeTileOpacity,
  normalizeLogoBorderRadius,
  normalizeLogoBackground,
} = require('../lib/theme-typography');
const { processCommunityLogoUpload } = require('../lib/community-logo-upload');
const {
  IMAGES_DIR,
  PHOTOS_DIR,
} = require('../lib/storage-paths');
const { optimizeUploadedImage, storeUploadedImageOriginal } = require('../lib/image-optimize');
const { resolveCommunityDisplayName } = require('../lib/community-display-name');
const {
  createLoginRateLimiter,
  regenerateSession,
  slugLockRemainingMs,
  recordLoginFailure,
  recordLoginSuccess,
  publicErrorMessage,
} = require('../lib/http-security');
const {
  buildCommunityEventPayload,
  categorizeCommunityEvents,
  nextCommunityEventSortOrder,
  reorderCommunityEvents,
} = require('../lib/community-events');
const loginRateLimiter = createLoginRateLimiter();
const {
  parseSlugAndUsername,
  normalizeAdminUsername,
  findAdminUser,
  isValidAdminUsername,
  resolveAdminPermissions,
  getDefaultLandingPath,
  applyUserDisplaySettings,
  parsePermissionsFromBody,
  permissionsForStorage,
  buildPermissionToggles,
  buildSettingsSectionToggles,
  serializeAdminUsers,
  FULL_ADMIN_PERMISSIONS,
  canSaveBoardSettings,
  permissionAllows,
} = require('../lib/admin-users');
const { parsePeopleListSearchParam, personMatchesPeopleSearch } = require('../lib/people-list-search');
const { parsePublicSubmissionFromBody, parseFormCheckbox } = require('../lib/public-submission');
const {
  buildSavedViewExport, buildExportContentDisposition,
  normalizeImportedSnapshot,
  readImportName,
} = require('../lib/saved-view-portable');
const {
    listPendingPersonAddRequests,
    normalizePersonAddRequest,
    findPendingPersonAddRequestIndex,
} = require('../lib/person-add-request');
const { findSimilarPeopleForSubmission } = require('../lib/person-name-similarity');
const { buildPersonFromAddRequest } = require('../lib/person-add-request-approve');
const { defaultPhonePlatformFor } = require('../lib/person-contact');
const { addMissingContactsToDirectory } = require('../lib/contact-directory');
const { parsePersonContactsFromBody, normalizePersonContact, personContactsToLegacyFields, getPersonContacts, hasContactDetails } = require('../lib/person-contact');
const { parseContactImportFile } = require('../lib/google-contacts-import');
const {
    mergeContactDirectories,
    normalizeContactDirectory,
    searchContactDirectory,
    filterContactDirectory,
    findDirectoryEntry,
    addDirectoryEntry,
    updateDirectoryEntry,
    removeDirectoryEntry,
} = require('../lib/contact-directory');
const {
  parseYahrzeitRemindersFromBody,
  buildYahrzeitPageEntries,
  buildYahrzeitWeekMissedEntries,
  buildContactMessageEntry,
} = require('../lib/yahrzeit-reminders');
const { resolveSynagogueTimezone } = require('../lib/yahrzeit');
const { computeHebrewDateOfDeath } = require('../lib/person-hebrew-death');
const { parseDiedAfterSunset } = require('../lib/died-after-sunset');
const { backfillPeopleHebrewDeathDates } = require('../lib/person-hebrew-backfill');
const { getCachedUpcomingHolidayNotice } = require('../lib/admin-holiday-notice-cache');
const { getCachedAdminYahrzeitBundle, getCachedYahrzeitTodayCount } = require('../lib/admin-yahrzeit-cache');
const { createAdminTiming } = require('../lib/admin-timing');
const {
    getWeeklyKaddishEntries, buildWeeklyKaddishMessage, buildWhatsappUrl, isWeekConfirmed,
} = require('../lib/weekly-kaddish');
const { buildFaviconPath, resolveFaviconLogoFilename } = require('../lib/favicon');
const { OFFICIAL_LOGO_FILENAME } = require('../lib/board-defaults');
const { CANDLE_PALETTE_KEYS, normalizeCandlePalette } = require('../lib/candle-palette');
const { normalizeBoardFeatures } = require('../lib/board-features');
const { BOARD_FONTS, normalizeBoardFont, buildAllBoardFontsGoogleHref } = require('../lib/board-fonts');
const { normalizeThemeBorders } = require('../lib/theme-borders');
const { scanPathForSlug, safeScanReturnPath } = require('../lib/grave-scan');
const { safeAdminNextPath, safeAdminLogoutNext, adminNextSlug } = require('../lib/admin-session-slug');

const BOARD_FEATURE_TOGGLE_META = [
  { key: 'dailyChumash', labelKey: 'feature_daily_chumash' },
  { key: 'dailyTehillim', labelKey: 'feature_daily_tehillim' },
  { key: 'dailyTanya', labelKey: 'feature_daily_tanya' },
  { key: 'dailyRambam', labelKey: 'feature_daily_rambam' },
  { key: 'hayomYom', labelKey: 'feature_hayom_yom' },
  { key: 'upcomingHolidays', labelKey: 'feature_upcoming_holidays' },
  { key: 'chabadDates', labelKey: 'feature_chabad_dates' },
  { key: 'communityEvents', labelKey: 'feature_community_events' },
  { key: 'kelMaleRachamim', labelKey: 'feature_kel_male_rachamim' },
  { key: 'izkor', labelKey: 'feature_izkor' },
  { key: 'weather', labelKey: 'feature_weather' },
  { key: 'officialLogo', labelKey: 'feature_official_logo' },
];

const BOARD_FEATURE_GROUPS = [
  {
    groupKey: 'board_features_candle_group',
    helpKey: 'board_features_candle_group_help',
    keys: [],
    special: 'candle',
  },
  {
    groupKey: 'board_features_prayers_group',
    helpKey: 'board_features_prayers_group_help',
    keys: ['kelMaleRachamim', 'izkor'],
  },
  {
    groupKey: 'board_features_sidebar_group',
    helpKey: 'board_features_sidebar_group_help',
    keys: ['officialLogo', 'upcomingHolidays', 'chabadDates', 'communityEvents', 'weather'],
  },
  {
    groupKey: 'board_features_learning_group',
    helpKey: 'board_features_learning_group_help',
    keys: ['dailyChumash', 'dailyTehillim', 'dailyTanya', 'dailyRambam', 'hayomYom'],
  },
  {
    groupKey: 'board_features_center_group',
    helpKey: 'board_features_center_group_help',
    keys: [],
    special: 'boardFooter',
  },
];

const FONT_SCALE_SLIDER_META = [
  { key: 'tileTitle', labelKey: 'font_scale_tile_title', helpKey: 'font_scale_tile_title_help' },
  { key: 'tileDate', labelKey: 'font_scale_tile_date', helpKey: 'font_scale_tile_date_help' },
  { key: 'boardHeader', labelKey: 'font_scale_board_header', helpKey: 'font_scale_board_header_help' },
  { key: 'boardSubtitle', labelKey: 'font_scale_board_subtitle', helpKey: 'font_scale_board_subtitle_help' },
  { key: 'sidebar', labelKey: 'font_scale_sidebar', helpKey: 'font_scale_sidebar_help' },
  { key: 'dailyStudy', labelKey: 'font_scale_daily_study', helpKey: 'font_scale_daily_study_help' },
  { key: 'hayomYom', labelKey: 'font_scale_hayom_yom', helpKey: 'font_scale_hayom_yom_help' },
  { key: 'clock', labelKey: 'font_scale_clock', helpKey: 'font_scale_clock_help' },
  { key: 'prayers', labelKey: 'font_scale_prayers', helpKey: 'font_scale_prayers_help' },
  { key: 'prayerOverlay', labelKey: 'font_scale_prayer_overlay', helpKey: 'font_scale_prayer_overlay_help' },
  { key: 'torahNames', labelKey: 'font_scale_torah_names', helpKey: 'font_scale_torah_names_help', min: 30, max: 400, step: 10 },
  { key: 'weather', labelKey: 'font_scale_weather', helpKey: 'font_scale_weather_help' },
  { key: 'shabbat', labelKey: 'font_scale_shabbat', helpKey: 'font_scale_shabbat_help' },
  { key: 'candle', labelKey: 'font_scale_candle', helpKey: 'font_scale_candle_help', min: 40, max: 150, step: 5 },
];

const TEXTS_FONT_SCALE_GROUPS = [
  {
    groupKey: 'typography_center_column',
    helpKey: 'typography_center_column_help',
    keys: ['tileTitle', 'tileDate', 'boardHeader', 'boardSubtitle', 'torahNames', 'prayerOverlay'],
  },
  {
    groupKey: 'typography_left_column',
    helpKey: 'typography_left_column_help',
    keys: ['prayers', 'dailyStudy', 'hayomYom'],
  },
  {
    groupKey: 'typography_right_column',
    helpKey: 'typography_right_column_help',
    keys: ['sidebar', 'clock', 'weather', 'shabbat'],
  },
];

function buildCandlePaletteOptions() {
  return CANDLE_PALETTE_KEYS.map((key) => ({
    key,
    labelKey: `candle_palette_${key}`,
  }));
}

function buildBoardFeatureToggles(boardFeatures) {
  const features = boardFeatures || {};
  const byKey = {};

  BOARD_FEATURE_TOGGLE_META.forEach((entry) => {
    byKey[entry.key] = {
      ...entry,
      enabled: features[entry.key] !== false,
    };
  });

  return byKey;
}

function buildBoardFeatureGroups(boardFeatures, theme, synagogue) {
  const togglesByKey = buildBoardFeatureToggles(boardFeatures);

  return BOARD_FEATURE_GROUPS.map((group) => ({
    groupKey: group.groupKey,
    helpKey: group.helpKey,
    special: group.special || '',
    toggles: group.keys.map((key) => togglesByKey[key]).filter(Boolean),
    synagogueSlug: synagogue?.slug || '',
    shabbatTimesEnabled: synagogue?.shabbatTimesEnabled === true,
    publicSubmissionEnabled: synagogue?.publicSubmission?.enabled === true,
    boardHideSearchAndPager: synagogue?.boardHideSearchAndPager === true,
  })).filter((group) => group.toggles.length > 0 || !!group.special);
}

function buildFontScaleSlider(entry, fontScales) {
  const scales = fontScales || {};

  return {
    ...entry,
    value: scales[entry.key] != null ? scales[entry.key] : 100,
  };
}

function buildFontScaleGroups(fontScales, groups) {
  const metaByKey = {};
  FONT_SCALE_SLIDER_META.forEach((entry) => {
    metaByKey[entry.key] = entry;
  });

  return groups.map((group) => ({
    groupKey: group.groupKey,
    helpKey: group.helpKey,
    sliders: group.keys.map((key) => buildFontScaleSlider(metaByKey[key], fontScales)).filter(Boolean),
  })).filter((group) => group.sliders.length > 0);
}

function buildTextsFontScaleGroups(fontScales) {
  return buildFontScaleGroups(fontScales, TEXTS_FONT_SCALE_GROUPS);
}

function canManageSavedViews(permissions) {
  return !!(
    permissions.settingsAppearance
    || permissions.settingsPreview
    || permissions.settingsSavedViews
  );
}

function canApplySavedViews(permissions) {
  return !!(
    permissions.settingsAppearance
    || permissions.settingsPreview
    || permissions.settingsSavedViews
  );
}

const MIME_EXT = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/pjpeg': '.jpg',
    'image/png': '.png',
    'image/x-png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
};

function ensureDir(dir) {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
}

// Configure Multer — absolute paths so uploads work regardless of process cwd
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        if (file.fieldname === 'photo') {
            ensureDir(PHOTOS_DIR);
            cb(null, PHOTOS_DIR);
        } else {
            ensureDir(IMAGES_DIR);
            cb(null, IMAGES_DIR);
        }
    },
    filename: function (req, file, cb) {
        // 1.33.0 audit #7: extension from MIME (re-checked against magic bytes after upload) + random suffix.
        const mime = String(file.mimetype || '').toLowerCase();
        const ext = MIME_EXT[mime] || (mime === 'image/svg+xml' ? '.svg' : '.jpg');
        cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);
    },
});

const { MAX_UPLOAD_BYTES } = require('../lib/upload-limits');
const { imageFileFilter, normalizeUploadError } = require('../lib/image-upload-policy');

const upload = multer({
    storage,
    limits: { fileSize: MAX_UPLOAD_BYTES },
    fileFilter: imageFileFilter({ svgFields: ['logo'] }),
});

// 1.33.0 audit #7: every disk upload is verified by magic bytes; bad files are deleted.
const { verifyRequestUploads } = require('../lib/upload-magic');
function withMagicCheck(mw) {
    return (req, res, next) => mw(req, res, (err) => {
        if (err) return next(normalizeUploadError(err, req));
        const bad = verifyRequestUploads(req);
        if (bad) {
            const error = normalizeUploadError({ message: bad, code: bad }, req);
            const wantsJson = req.xhr || String(req.get('Accept') || '').includes('json')
                || req.get('X-Requested-With') === 'XMLHttpRequest';
            return wantsJson
                ? res.status(error.status || 400).json({ ok: false, error: error.message })
                : res.status(error.status || 400).send(error.message);
        }
        return next();
    });
}
['single', 'fields', 'array', 'any'].forEach((m) => {
    const orig = upload[m].bind(upload);
    upload[m] = (...args) => withMagicCheck(orig(...args));
});

const contactImportUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: function (req, file, cb) {
        const name = String(file.originalname || '').toLowerCase();
        const allowed = name.endsWith('.csv')
            || name.endsWith('.vcf')
            || name.endsWith('.txt')
            || (file.mimetype && (
                file.mimetype.includes('text/')
                || file.mimetype.includes('csv')
                || file.mimetype.includes('vcard')
            ));
        if (!allowed) {
            return cb(new Error('Only CSV or vCard contact files are allowed'));
        }
        cb(null, true);
    },
});

const { createParseFormBody } = require('../lib/admin-parse-form-body');
const parseFormBody = createParseFormBody(upload);

function handleUpload(fields) {
    return (req, res, next) => {
        upload.fields(fields)(req, res, (err) => {
            if (err) {
                const slug = req.params.slug || req.session.adminSlug || '';
                return res.redirect(`/admin/${slug}/dashboard?error=upload`);
            }
            next();
        });
    };
}

function wantsJsonResponse(req) {
    if (req.xhr) {
        return true;
    }
    const requestedWith = String(req.get('X-Requested-With') || '').toLowerCase();
    if (requestedWith === 'xmlhttprequest') {
        return true;
    }
    const accept = String(req.get('Accept') || '').toLowerCase();
    return accept.includes('json');
}

function requestAdminLang(req) {
    if (req.adminLanguage) {
        return normalizeAdminLang(req.adminLanguage);
    }
    const header = String(req.get('Accept-Language') || '');
    const match = header.match(/\b(he|ru|en)\b/i);
    return match ? match[1].toLowerCase() : 'en';
}

function jsonGuardError(req, status, code) {
    const t = getTranslator(requestAdminLang(req));
    const body = { ok: false, error: t(code === 'session_expired' ? 'session_expired' : 'forbidden') };
    if (code) {
        body.code = code;
    }
    return resStatusJson(status, body);
}

function resStatusJson(status, body) {
    return { status, body };
}

function sendGuard(res, payload) {
    return res.status(payload.status).json(payload.body);
}

// Middleware to check auth
const requireAdmin = (req, res, next) => {
    if (req.session && req.session.adminSlug) {
        return next();
    }
    if (wantsJsonResponse(req)) {
        return sendGuard(res, jsonGuardError(req, 401, 'session_expired'));
    }
    return res.redirect('/admin/login');
};

const requireFullAdmin = (req, res, next) => {
    if (req.session && req.session.adminUsername) {
        if (wantsJsonResponse(req)) {
            return sendGuard(res, jsonGuardError(req, 403, 'forbidden'));
        }
        return res.status(403).send('Forbidden');
    }
    return next();
};

async function loadAdminContext(req, res, next) {
    const slug = req.params.slug || req.session.adminSlug;
    if (!req.session.adminSlug || slug !== req.session.adminSlug) {
        req.adminPermissions = null;
        req.adminUser = null;
        return next();
    }

    try {
        const synagogue = await loadAdminSynagogue(req.session.adminSlug, 'context');
        if (req.session.adminSlug && slug === req.session.adminSlug && synagogue && savedViewsNeedRepair(synagogue.savedViews)) {
            await repairSavedViewsInDb(slug);
        }
        req.adminPermissions = resolveAdminPermissions(req.session, synagogue);
        req.adminUser = req.session.adminUsername
            ? findAdminUser(synagogue, req.session.adminUsername)
            : null;
        req.adminLanguage = (req.adminUser && req.adminUser.adminLanguage)
            || (synagogue && synagogue.adminLanguage)
            || (synagogue && synagogue.language)
            || '';
        return next();
    } catch (err) {
        return next(err);
    }
}

function deleteSlideshowImageFiles(urls) {
    (urls || []).forEach((url) => {
        const filename = path.basename(String(url || '').trim());
        if (!filename) {
            return;
        }
        const filePath = path.join(IMAGES_DIR, filename);
        try {
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        } catch {
            /* ignore missing or locked files */
        }
        try {
            const { forgetNamedFile } = require('../lib/image-store');
            forgetNamedFile('images', filename);
        } catch {
            /* image store must not block slideshow cleanup */
        }
    });
}

async function fetchSlideshow(slug) {
    const doc = await loadAdminSynagogue(slug, 'settings');
    if (!doc || !doc.slideshow) {
        return null;
    }

    const enriched = enrichSynagogueForAdmin(doc);
    return enriched.slideshow;
}

async function getUpcomingHolidayNotice(synagogue) {
    try {
        const { getUpcomingHolidays } = require('../lib/jewish-feed');
        const lang = (synagogue && (synagogue.adminLanguage || synagogue.language)) || 'ru';
        const timezone = resolveSynagogueTimezone(synagogue);
        return await getCachedUpcomingHolidayNotice(async () => {
            const holidays = await getUpcomingHolidays(lang, 30, 5);
            return holidays && holidays.length ? holidays[0] : null;
        }, { lang, timezone });
    } catch (err) {
        console.warn('upcoming holiday notice failed:', err.message);
        return null;
    }
}

function normalizeInternalNotes(raw) {
    return String(raw || '').trim().slice(0, 4000);
}

function requirePermission(permission) {
    return (req, res, next) => {
        if (adminSlugMismatch(req)) {
            return void renderAdminWrongCommunity(req, res).catch(next);
        }

        const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
        if (!permissionAllows(permissions, permission)) {
            if (wantsJsonResponse(req)) {
                return sendGuard(res, jsonGuardError(req, 403, 'forbidden'));
            }
            return res.redirect(getDefaultLandingPath(req.params.slug, permissions));
        }

        return next();
    };
}

function requireAnyPermission(...permissionKeys) {
    return (req, res, next) => {
        if (adminSlugMismatch(req)) {
            return void renderAdminWrongCommunity(req, res).catch(next);
        }

        const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
        const allowed = permissionKeys.some((key) => permissionAllows(permissions, key));
        if (!allowed) {
            if (wantsJsonResponse(req)) {
                return sendGuard(res, jsonGuardError(req, 403, 'forbidden'));
            }
            return res.redirect(getDefaultLandingPath(req.params.slug, permissions));
        }

        return next();
    };
}

// 1.31.4 I32c: the installed admin app (PWA) starts at /admin/. Always land on a real page:
// the login screen when signed out, the community's admin landing page when signed in.
async function redirectAdminRoot(req, res) {
    const slug = req.session && req.session.adminSlug;
    if (!slug) {
        return res.redirect('/admin/login');
    }
    try {
        const synagogue = await Synagogue.findOne({ slug }).select('slug adminUsers').lean();
        if (!synagogue) {
            return res.redirect('/admin/login');
        }
        if (!req.session.adminUsername) {
            return res.redirect(`/admin/${slug}/dashboard`);
        }
        const permissions = resolveAdminPermissions(req.session, synagogue);
        return res.redirect(getDefaultLandingPath(slug, permissions));
    } catch (err) {
        return res.redirect('/admin/login');
    }
}
router.get('/', redirectAdminRoot);

router.get('/login', (req, res) => {
    const slugPrefill = String(req.query.slug || '').trim();
    res.render('admin/login', {
        layout: false,
        next: safeAdminNextPath(req.query.next) || safeScanReturnPath(req.query.next),
        slugPrefill,
    });
});

function redirectAfterAdminLogin(res, slug, permissions, nextUrl) {
    const scanPath = scanPathForSlug(nextUrl, slug);
    if (scanPath && permissionAllows(permissions, 'people')) {
        return res.redirect(scanPath);
    }
    const adminNext = safeAdminNextPath(nextUrl);
    if (adminNext && adminNextSlug(adminNext) === slug) {
        return res.redirect(adminNext.split('?')[0]);
    }
    if (!permissions) {
        return res.redirect(`/admin/${slug}/dashboard`);
    }
    return res.redirect(getDefaultLandingPath(slug, permissions));
}

router.post('/login', loginRateLimiter, async (req, res) => {
    const { slug: slugInput, password } = req.body;
    const { slug, username } = parseSlugAndUsername(slugInput);
    const nextUrl = req.body.next;
    if (slugLockRemainingMs(slug) > 0) {
        return res.status(429).render('admin/login', {
            error: 'Too many login attempts. Please try again later.',
            layout: false,
            next: scanPathForSlug(nextUrl, slug),
        });
    }
    try {
        const synagogue = await Synagogue.findOne({ slug }).select('+adminPassword');
        const namedUser = synagogue && username ? findAdminUser(synagogue, username) : null;
        if (namedUser && namedUser.passwordHash) {
            // Staff user with a personal code: only that code is accepted.
            if (await verifyPassword(password, namedUser.passwordHash)) {
                await regenerateSession(req);
                recordLoginSuccess(slug);
                req.session.adminSlug = slug;
                req.session.adminUsername = normalizeAdminUsername(username);
                const permissions = resolveAdminPermissions(req.session, synagogue);
                return redirectAfterAdminLogin(res, slug, permissions, nextUrl);
            }
        } else if (synagogue && await verifyPassword(password, synagogue.adminPassword)) {
            const hashed = await ensureHashed(password, synagogue.adminPassword);
            if (hashed) {
                await Synagogue.updateOne({ slug }, { $set: { adminPassword: hashed } });
            }

            await regenerateSession(req);
                recordLoginSuccess(slug);

            if (username) {
                const adminUser = findAdminUser(synagogue, username);
                if (!adminUser) {
                    return res.render('admin/login', {
                        error: 'Unknown user for this synagogue',
                        layout: false,
                        next: scanPathForSlug(nextUrl, slug),
                    });
                }
                req.session.adminSlug = slug;
                req.session.adminUsername = normalizeAdminUsername(username);
                const permissions = resolveAdminPermissions(req.session, synagogue);
                return redirectAfterAdminLogin(res, slug, permissions, nextUrl);
            }

            req.session.adminSlug = slug;
            req.session.adminUsername = null;
            return redirectAfterAdminLogin(res, slug, FULL_ADMIN_PERMISSIONS, nextUrl);
        }
        recordLoginFailure(slug);
        res.render('admin/login', {
            error: 'Invalid credentials',
            layout: false,
            next: scanPathForSlug(nextUrl, slug),
        });
    } catch (err) {
        console.error('Admin login error:', err);
        res.status(500).send(publicErrorMessage(err));
    }
});

router.get('/logout', (req, res) => {
    const nextRaw = String(req.query.next || '').trim();
    const nextUrl = safeAdminLogoutNext(nextRaw)
        || safeScanReturnPath(req.query.next)
        || '/admin/login';
    req.session.destroy(() => {
        res.redirect(nextUrl);
    });
});

router.use('/:slug', loadAdminContext);

router.use('/:slug', (req, res, next) => {
    void handleAdminCommunitySlugGuard(req, res, next);
});

function invalidateBoardOnMutation(req, res, next) {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        return next();
    }

    const slug = req.params.slug;
    if (!slug) {
        return next();
    }

    const end = res.end.bind(res);
    res.end = function endWithCacheInvalidation(...args) {
        if (res.statusCode < 400) {
            invalidateBoardCache(slug);
            invalidateAdminSynagogueCache(slug);
        }
        return end(...args);
    };

    return next();
}

router.use('/:slug', invalidateBoardOnMutation);

const getInitials = (name) => {
    if (!name) {
        return '?';
    }

    return name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase();
};

const ADMIN_PAGE_SCRIPTS = {
    'admin/dashboard': ['message-share.js'],
    'admin/people': ['admin-death-date.js', 'admin-deceased-name.js', 'admin-people.js', 'admin-person-card.js', 'contact-platform-ui.js', 'message-share.js'],
    'admin/contacts': ['admin-contact-directory.js', 'contact-platform-ui.js'],
    'admin/events': ['admin-events.js', 'admin-slideshow.js'],
    'admin/users': ['admin-users.js'],
    'admin/home': ['message-share.js'],
    'admin/yahrzeit': ['admin-person-card.js', 'admin-yahrzeit.js', 'admin-death-date.js', 'admin-tile-capture.js', 'admin-push.js', 'message-share.js'],
};

const ADMIN_NAV_BY_VIEW = {
    'admin/dashboard': 'settings',
    'admin/yahrzeit': 'yahrzeit',
    'admin/people': 'people',
    'admin/contacts': 'contact-directory',
    'admin/events': 'events',
    'admin/users': 'users',
};

function renderAdmin(res, view, options = {}) {
    const synagogue = options.synagogue;
    const adminUser = options.adminUser || null;
    const displaySynagogue = applyUserDisplaySettings(
        enrichSynagogueForAdmin(synagogue),
        adminUser,
    );
    if (displaySynagogue) {
        displaySynagogue.communityDisplayName = resolveCommunityDisplayName(
            displaySynagogue,
            displaySynagogue.adminLanguage,
        );
    }
    const locale = getAdminLocaleContext(displaySynagogue && displaySynagogue.adminLanguage);
    const yahrzeitTodayCount = getCachedYahrzeitTodayCount(displaySynagogue);
    const publishedVersion = resolvePublishedVersion(displaySynagogue && displaySynagogue.publishedVersion);
    const boardPublishSummary = summarizeBoardScreens(
        displaySynagogue && displaySynagogue.boardClients,
        publishedVersion,
    );
    const boardPublish = {
        ...boardPublishSummary,
        publishedAtLabel: formatPublishedAt(displaySynagogue && displaySynagogue.publishedAt, locale.adminLanguage),
        screens: boardPublishSummary.screens.slice(0, 12).map((screen) => ({
            ...screen,
            clientLabel: getTranslator(locale.adminLanguage)(`screen_client_${screen.client}`),
            lastSeenLabel: formatPublishedAt(screen.lastSeenAt, locale.adminLanguage),
        })),
    };

    res.render(view, {
        ...options,
        synagogue: displaySynagogue,
        adminUser,
        canManageUsers: options.canManageUsers !== undefined ? options.canManageUsers : !adminUser,
        adminPermissions: options.adminPermissions || FULL_ADMIN_PERMISSIONS,
        adminTranslate: getTranslator(locale.adminLanguage),
        adminDir: locale.adminDir,
        adminIsRtl: locale.adminIsRtl,
        yahrzeitTodayCount,
        undatedPeopleCount: countPeopleWithoutDeathDate(displaySynagogue && displaySynagogue.people),
        boardPublish,
        codeRelease: {
            version: currentCodeVersion(),
            unseen: hasUnseenRelease(displaySynagogue && displaySynagogue.lastRefreshedCodeVersion),
            changelog: loadChangelog(),
        },
        officialLogoUrl: `/images/${OFFICIAL_LOGO_FILENAME}`,
        faviconUrl: buildFaviconPath(displaySynagogue.slug, { badge: false }),
        faviconAlertUrl: buildFaviconPath(displaySynagogue.slug, { badge: true }),
        adminNavActive: options.adminNavActive || ADMIN_NAV_BY_VIEW[view] || '',
        adminPageScripts: ADMIN_PAGE_SCRIPTS[view] || [],
        impersonatedByMaster: !!(res.req && res.req.session && res.req.session.impersonatedByMaster),
        layout: options.layout === false ? false : (options.layout || 'admin'),
    });
}

function wantsJson(req) {
  return req.get('X-Requested-With') === 'XMLHttpRequest' || req.query.ajax === '1';
}

/**
 * 1.40.0 I86: upcoming yahrzeit rows get the WhatsApp-share data (tile PNG, board link and the
 * JSON endpoint that returns the prepared yahrzeit message for that person).
 */
function buildReminderShareRows(synagogue, rows, permissions) {
  if (!synagogue || !Array.isArray(rows) || !rows.length) {
    return [];
  }
  if (!permissions || !permissions.people) {
    return [];
  }
  const slug = synagogue.slug || '';
  if (!slug) {
    return [];
  }
  return rows.map((row) => ({
    ...row,
    tileImageUrl: row.tileImageUrl || `/admin/${slug}/yahrzeit/tile/${row.id}.png`,
    boardShareUrl: row.boardShareUrl || `/s/${slug}`,
    messageUrl: row.messageUrl || `/admin/${slug}/people/message/${row.id}.json`,
  }));
}

async function fetchCommunityEvents(slug) {
    const doc = await loadAdminSynagogue(slug, 'settings');
    return doc ? (doc.communityEvents || []) : [];
}

async function persistTitlesIfMissing(synagogue) {
    if (!synagogue || !synagogue.slug) {
        return synagogue;
    }

    const normalized = normalizeTitles(synagogue);
    const stored = synagogue.titles || {};
    const hasStoredTitles = ['ru', 'en', 'he'].some((lang) => String(stored[lang] || '').trim());

    if (!hasStoredTitles && normalized.ru) {
        await Synagogue.updateOne({ slug: synagogue.slug }, {
            $set: {
                'titles.ru': normalized.ru,
                'titles.en': normalized.en,
                'titles.he': normalized.he,
                title: normalized.ru,
            },
        });
        synagogue.titles = normalized;
    }

    return synagogue;
}

router.post('/:slug/settings', requireAdmin, requirePermission('settings'), handleUpload([
    { name: 'logo', maxCount: 1 },
    { name: 'backgroundImage', maxCount: 1 },
    { name: 'tilesBackground', maxCount: 1 },
    { name: 'middleBackground', maxCount: 1 },
    { name: 'donationQrImage', maxCount: 1 },
    { name: 'registrationQrImage', maxCount: 1 },
]), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        const updateData = buildBoardSettingsUpdate(req.body, synagogue, permissions);

        if (permissions.settingsBranding) {
            if (req.files['logo']) {
                const logoFile = req.files['logo'][0];
                updateData['theme.logo'] = await processCommunityLogoUpload(logoFile.path, logoFile.mimetype);
            }
        }
        if (permissions.settingsAppearance && req.files['backgroundImage']) {
            updateData['theme.backgroundImage'] = await optimizeUploadedImage(req.files['backgroundImage'][0].path, 'background');
        } else if (permissions.settingsAppearance && String(req.body.removeBackgroundImage || '') === '1') {
            // 1.31.4 I33: every background can be removed (back to the default image).
            updateData['theme.backgroundImage'] = '';
        }
        if (permissions.settingsAppearance && req.files['tilesBackground']) {
            updateData['theme.tilesBackground'] = await optimizeUploadedImage(req.files['tilesBackground'][0].path, 'tilesBackground');
        } else if (permissions.settingsAppearance && String(req.body.removeTilesBackground || '') === '1') {
            updateData['theme.tilesBackground'] = '';
        }
        if (permissions.settingsAppearance && req.files['middleBackground']) {
            updateData['theme.middleBackground'] = await optimizeUploadedImage(req.files['middleBackground'][0].path, 'tilesBackground');
        } else if (permissions.settingsAppearance && String(req.body.removeMiddleBackground || '') === '1') {
            updateData['theme.middleBackground'] = '';
        }
        if (permissions.settingsAppearance && req.files['donationQrImage']) {
            updateData['publicSubmission.donationQrImage'] = await optimizeUploadedImage(req.files['donationQrImage'][0].path, 'qr');
        }
        if (permissions.settingsAppearance && req.files['registrationQrImage']) {
            updateData['publicSubmission.registrationQrImage'] = await optimizeUploadedImage(req.files['registrationQrImage'][0].path, 'qr');
        }

        if (Object.keys(updateData).length > 0) {
            await Synagogue.updateOne({ slug: req.params.slug }, { $set: updateData });
        }
        if (Object.prototype.hasOwnProperty.call(updateData, 'publicLinkRegion')) {
            const fresh = await Synagogue.findOne({ slug: req.params.slug });
            if (fresh) {
                const qrPatch = await syncAutoCommunityQrTargets(fresh);
                if (Object.keys(qrPatch).length > 0) {
                    await Synagogue.updateOne({ slug: req.params.slug }, { $set: qrPatch });
                }
            }
        } else if (Object.prototype.hasOwnProperty.call(updateData, 'publicSubmission.donationUrl')) {
            const fresh = await Synagogue.findOne({ slug: req.params.slug });
            if (fresh) {
                const donationQrImage = await syncAutoDonationQrAfterUrlChange(fresh);
                const encoded = String(fresh.publicSubmission?.donationQrEncodedUrl || '');
                const previousImage = String(fresh.publicSubmission?.donationQrImage || '');
                const qrPatch = {};
                if (donationQrImage && donationQrImage !== previousImage) {
                    qrPatch['publicSubmission.donationQrImage'] = donationQrImage;
                }
                if (encoded) {
                    qrPatch['publicSubmission.donationQrEncodedUrl'] = encoded;
                }
                if (Object.keys(qrPatch).length > 0) {
                    await Synagogue.updateOne({ slug: req.params.slug }, { $set: qrPatch });
                }
            }
        }
        res.redirect(`/admin/${req.params.slug}/dashboard?saved=1`);
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/settings/saved-views', requireAdmin, requirePermission('settings'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
    if (!canManageSavedViews(permissions)) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }

    try {
        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const name = String(req.body.name || '').trim();
        if (!name) {
            return res.status(400).json({ ok: false, error: 'Name is required' });
        }

        const snapshot = designOnlySnapshot(normalizeSnapshot({
            ...req.body,
            logo: synagogue.theme?.logo || '',
            backgroundImage: synagogue.theme?.backgroundImage || '',
            tilesBackground: synagogue.theme?.tilesBackground || '',
            publicSubmission: {
                enabled: req.body.publicSubmissionEnabled,
                donationUrl: req.body.publicSubmissionDonationUrl,
                donationQrImage: synagogue.publicSubmission?.donationQrImage || '',
                registrationQrImage: synagogue.publicSubmission?.registrationQrImage || '',
            },
        }, synagogue));
        const screenshot = await saveViewThumbnail(req.body.screenshotDataUrl, '');
        const view = {
            id: require('crypto').randomUUID(),
            name,
            savedAt: new Date(),
            screenshot,
            snapshot,
        };

        const savedViews = normalizeSavedViews(synagogue.savedViews);
        savedViews.unshift(view);

        const themeUpdate = buildApplyUpdate(snapshot);
        await Synagogue.updateOne(
            { slug: req.params.slug },
            {
                $set: {
                    ...themeUpdate,
                    activeSavedViewId: view.id,
                    savedViews,
                },
            },
            { runValidators: false },
        );

        return res.json({ ok: true, view, resetTypography: true });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/settings/saved-views/:viewId/apply', requireAdmin, requirePermission('settings'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
    if (!canApplySavedViews(permissions)) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }

    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        const view = findSavedView(synagogue?.savedViews, req.params.viewId);
        if (!view) {
            return res.status(404).json({ ok: false, error: 'View not found' });
        }

        const update = buildApplyUpdate(view.snapshot);

        await Synagogue.updateOne({ slug: req.params.slug }, { $set: { ...update, activeSavedViewId: req.params.viewId } });
        return res.json({
            ok: true,
            activeSavedViewId: req.params.viewId,
            viewName: view.name,
            snapshot: view.snapshot,
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.put('/:slug/settings/saved-views/:viewId', requireAdmin, requirePermission('settings'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
    if (!canManageSavedViews(permissions)) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }

    try {
        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const normalizedViews = normalizeSavedViews(synagogue.savedViews);
        const viewIndex = normalizedViews.findIndex((entry) => entry.id === req.params.viewId);
        if (viewIndex === -1) {
            return res.status(404).json({ ok: false, error: 'View not found' });
        }

        const existing = normalizedViews[viewIndex];
        const snapshot = designOnlySnapshot(normalizeSnapshot({
            ...req.body,
            logo: synagogue.theme?.logo || existing.snapshot?.theme?.logo || '',
            backgroundImage: synagogue.theme?.backgroundImage || existing.snapshot?.theme?.backgroundImage || '',
            tilesBackground: synagogue.theme?.tilesBackground || existing.snapshot?.theme?.tilesBackground || '',
            publicSubmission: {
                enabled: req.body.publicSubmissionEnabled,
                donationUrl: req.body.publicSubmissionDonationUrl,
                donationQrImage: synagogue.publicSubmission?.donationQrImage
                    || existing.snapshot?.publicSubmission?.donationQrImage
                    || '',
                registrationQrImage: synagogue.publicSubmission?.registrationQrImage
                    || existing.snapshot?.publicSubmission?.registrationQrImage
                    || '',
            },
        }, synagogue));
        const screenshot = await saveViewThumbnail(req.body.screenshotDataUrl, existing.screenshot || '');
        if (existing.screenshot && existing.screenshot !== screenshot) {
            deleteScreenshot(existing.screenshot);
        }

        normalizedViews[viewIndex] = {
            ...existing,
            savedAt: new Date(),
            screenshot,
            snapshot,
        };

        const themeUpdate = buildApplyUpdate(snapshot);
        await Synagogue.updateOne(
            { slug: req.params.slug },
            {
                $set: {
                    ...themeUpdate,
                    activeSavedViewId: req.params.viewId,
                    savedViews: normalizedViews,
                },
            },
            { runValidators: false },
        );

        return res.json({ ok: true, view: normalizedViews[viewIndex], resetTypography: true });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.delete('/:slug/settings/saved-views/:viewId', requireAdmin, requirePermission('settings'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
    if (!canManageSavedViews(permissions)) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }

    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const view = findSavedView(synagogue.savedViews, req.params.viewId);
        if (view && view.screenshot) {
            deleteScreenshot(view.screenshot);
        }

        const savedViews = normalizeSavedViews(synagogue.savedViews)
            .filter((entry) => entry.id !== req.params.viewId);
        const update = { savedViews };
        if (synagogue.activeSavedViewId === req.params.viewId) {
            update.activeSavedViewId = '';
        }

        await Synagogue.updateOne({ slug: req.params.slug }, { $set: update }, { runValidators: false });
        invalidateAdminSynagogueCache(req.params.slug);
        return res.json({ ok: true });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.get('/:slug/settings/saved-views/:viewId/export', requireAdmin, requirePermission('settings'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
    if (!canManageSavedViews(permissions)) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }

    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        const view = findSavedView(synagogue?.savedViews, req.params.viewId);
        if (!view) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const payload = buildSavedViewExport(view);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', buildExportContentDisposition(view));
        return res.send(JSON.stringify(payload, null, 2));
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/settings/saved-views/import', requireAdmin, requirePermission('settings'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
    if (!canManageSavedViews(permissions)) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }

    try {
        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const imported = req.body && (req.body.export || req.body);
        const name = readImportName(imported, req.body?.name);
        if (!name) {
            return res.status(400).json({ ok: false, error: 'Name is required' });
        }

        const snapshot = normalizeImportedSnapshot(imported, synagogue);
        const screenshot = await saveViewThumbnail('', '');
        const view = {
            id: require('crypto').randomUUID(),
            name,
            savedAt: new Date(),
            screenshot,
            snapshot,
        };

        const savedViews = normalizeSavedViews(synagogue.savedViews);
        savedViews.unshift(view);

        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $set: { savedViews } },
            { runValidators: false },
        );
        invalidateAdminSynagogueCache(req.params.slug);

        return res.json({ ok: true, view });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/settings/saved-views/:viewId/preview-image', requireAdmin, requirePermission('settings'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
    if (!canManageSavedViews(permissions)) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }

    try {
        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const normalizedViews = normalizeSavedViews(synagogue.savedViews);
        const viewIndex = normalizedViews.findIndex((entry) => entry.id === req.params.viewId);
        if (viewIndex === -1) {
            return res.status(404).json({ ok: false, error: 'View not found' });
        }

        const { saveSavedViewPreviewFromDataUrl } = require('../lib/saved-view-preview-upload');
        const upload = await saveSavedViewPreviewFromDataUrl(req.body && req.body.imageDataUrl);
        if (!upload.ok) {
            return res.status(400).json(upload);
        }

        const existing = normalizedViews[viewIndex];
        if (existing.screenshot && existing.screenshot !== upload.screenshot) {
            deleteScreenshot(existing.screenshot);
        }

        normalizedViews[viewIndex] = {
            ...existing,
            screenshot: upload.screenshot,
            savedAt: new Date(),
        };

        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $set: { savedViews: normalizedViews } },
            { runValidators: false },
        );
        invalidateAdminSynagogueCache(req.params.slug);

        return res.json({
            ok: true,
            screenshot: upload.screenshot,
            view: normalizedViews[viewIndex],
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/settings/reset-theme', requireAdmin, requirePermission('settings'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
    if (!permissions.settingsAppearance) {
        return res.status(403).send('Forbidden');
    }
    try {
        await Synagogue.updateOne({ slug: req.params.slug }, {
            $set: {
                'theme.primaryColor': BOARD_THEME_DEFAULTS.primaryColor,
                'theme.textColor': BOARD_THEME_DEFAULTS.textColor,
                'theme.accentColor': BOARD_THEME_DEFAULTS.accentColor,
                'theme.tileColor': BOARD_THEME_DEFAULTS.tileColor,
                'theme.tileOpacity': BOARD_THEME_DEFAULTS.tileOpacity,
                // 1.37.0 I74: reset also turns the unified colors / gold effects off
                'theme.unifiedColors': false,
                'theme.goldPrimary': false,
                'theme.goldText': false,
                'theme.goldClock': false,
                'theme.goldStyle': 'subtle',
                'theme.fontScales.tileTitle': 100,
                'theme.fontScales.tileDate': 100,
                'theme.fontScales.clock': 100,
                'theme.fontScales.boardHeader': 100,
                'theme.fontScales.sidebar': 100,
                'theme.fontScales.prayers': 100,
                'theme.fontScales.prayerOverlay': 100,
                'theme.fontScales.torahNames': 100,
                'theme.fontScales.weather': 100,
                'theme.fontScales.shabbat': 100,
                'theme.fontScales.candle': 75,
                'theme.candlePalette': 'classic',
            },
            $unset: {
                'theme.backgroundImage': '',
                'theme.tilesBackground': '',
            },
        });
        res.redirect(`/admin/${req.params.slug}/dashboard?saved=1`);
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/my-preferences', requireAdmin, parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    const permissions = req.adminPermissions || FULL_ADMIN_PERMISSIONS;
    try {
        const { adminLanguage, colorMode } = req.body;
        const safeColorMode = colorMode === 'light' ? 'light' : 'dark';
        const safeLanguage = normalizeAdminLang(adminLanguage);

        if (req.session.adminUsername && req.adminUser) {
            await Synagogue.updateOne(
                {
                    slug: req.params.slug,
                    'adminUsers._id': req.adminUser._id,
                },
                {
                    $set: {
                        'adminUsers.$.adminLanguage': safeLanguage,
                        'adminUsers.$.adminTheme.colorMode': safeColorMode,
                    },
                },
            );
        } else {
            await Synagogue.updateOne({ slug: req.params.slug }, {
                $set: {
                    adminLanguage: safeLanguage,
                    'adminTheme.colorMode': safeColorMode,
                },
            });
        }

        invalidateAdminSynagogueCache(req.params.slug);

        if (wantsJson(req)) {
            return res.json({ ok: true, adminLanguage: safeLanguage, colorMode: safeColorMode });
        }

        const usersPath = `/admin/${req.params.slug}/users`;
        const referer = req.get('Referer') || usersPath;
        if (referer.includes(usersPath)) {
            return res.redirect(`${usersPath}?saved=1`);
        }
        return res.redirect(referer);
    } catch (err) {
        if (wantsJson(req)) {
            return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
        }
        return res.status(500).send(publicErrorMessage(err));
    }
});

// 1.32.0 I42: phone home screen (board preview + big tiles). Desktop keeps the top menu.
router.get('/:slug/home', requireAdmin, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'yahrzeit');
        const perms = req.adminPermissions || {};
        let yahrzeitWeekCount = 0;
        let missingGenderCount = 0;
        let upcomingReminders = [];
        if (perms.people) {
            try {
                const bundle = getCachedAdminYahrzeitBundle(enrichSynagogueForAdmin(synagogue), {
                    adminLanguage: synagogue && synagogue.adminLanguage,
                });
                yahrzeitWeekCount = Array.isArray(bundle.weekEntries) ? bundle.weekEntries.length : 0;
                // 1.40.0 I86: the dashboard lists the coming yahrzeits with a WhatsApp share button.
                upcomingReminders = buildReminderShareRows(synagogue, bundle.upcomingWeek, perms);
            } catch (e) { yahrzeitWeekCount = 0; }
            missingGenderCount = (synagogue.people || []).filter((p) => p && p.gender !== 'male' && p.gender !== 'female').length;
        }
        renderAdmin(res, 'admin/home', {
            synagogue,
            adminUser: req.adminUser,
            adminPermissions: perms,
            adminNavActive: 'home',
            canManageUsers: req.adminCanManageUsers,
            yahrzeitWeekCount,
            missingGenderCount,
            peopleCount: (synagogue.people || []).length,
            upcomingReminders,
        });
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});

router.get('/:slug/dashboard', requireAdmin, requirePermission('settings'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        let synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        await persistTitlesIfMissing(synagogue);
        if (synagogue && synagogue.slug) {
            invalidateAdminSynagogueCache(synagogue.slug);
            synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        }
        const enriched = enrichSynagogueForAdmin(synagogue);
        const activeSavedView = findSavedView(enriched.savedViews, enriched.activeSavedViewId);
        const combinedScales = require('../lib/combined-info-scales').resolveCombinedInfoScales(enriched);
        // 1.40.0 I86: the desktop dashboard also lists coming yahrzeits with a WhatsApp share button.
        let dashboardReminders = [];
        if (req.adminPermissions && req.adminPermissions.people) {
            try {
                const bundle = getCachedAdminYahrzeitBundle(enriched, {
                    adminLanguage: synagogue && synagogue.adminLanguage,
                });
                dashboardReminders = buildReminderShareRows(synagogue, bundle.upcomingWeek, req.adminPermissions);
            } catch (e) { dashboardReminders = []; }
        }
        renderAdmin(res, 'admin/dashboard', {
            synagogue: enriched,
            adminUser: req.adminUser,
            adminPermissions: req.adminPermissions,
            canSaveBoardSettings: canSaveBoardSettings(req.adminPermissions),
            boardTitleText: enriched.boardTitleText,
            boardSubtitle: enriched.boardSubtitle,
            boardFeatureGroups: buildBoardFeatureGroups(enriched.boardFeatures, enriched.theme, enriched),
            textsFontScaleGroups: buildTextsFontScaleGroups(enriched.theme.fontScales),
            candlePaletteOptions: buildCandlePaletteOptions(),
            candleSlider: buildFontScaleSlider(
                FONT_SCALE_SLIDER_META.find((entry) => entry.key === 'candle'),
                enriched.theme.fontScales,
            ),
            savedViews: serializeSavedViews(enriched.savedViews),
            activeSavedViewId: enriched.activeSavedViewId || '',
            activeSavedViewName: activeSavedView ? activeSavedView.name : '',
            memorialQrPanel: enriched.memorialQrPanel,
            boardMode: normalizeBoardMode(enriched.boardMode),
            boardCalendar: require('../lib/board-date-settings').resolveBoardCalendar(enriched),
            dateDisplay: require('../lib/board-date-settings').resolveDateDisplay(enriched),
            combinedInfoScale: combinedScales.combinedInfoScale,
            combinedZmanimScale: combinedScales.combinedZmanimScale,
            combinedPrayersScale: combinedScales.combinedPrayersScale,
            combinedAnnouncementScale: combinedScales.combinedAnnouncementScale,
            prayerTimeRows: prayerTimeRowsForAdmin(enriched),
            sectionTitles: require('../lib/board-mode').normalizeSectionTitles(enriched.boardSectionTitles),
            sectionTitleDefaults: require('../lib/board-mode').defaultSectionTitles(enriched.language),
            boardFontsGoogleHref: buildAllBoardFontsGoogleHref(),
            boardFontOptions: BOARD_FONTS.map((font) => ({
              id: font.id,
              labelKey: font.labelKey,
              family: font.family,
              previewSample: font.previewSample,
              selected: normalizeBoardFont(enriched.theme.boardFont) === font.id,
            })),
            upcomingReminders: dashboardReminders,
            showPublicLinkRegion: Boolean(resolveRuBaseUrl()),
            resolvedPublicBoardUrl: communityPublicPath(enriched.slug, '', process.env, enriched),
            saved: req.query.saved === '1',
            refreshed: req.query.refreshed === '1',
            error: req.query.error || null,
        });
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});


router.get('/:slug/preview-board', requireAdmin, requirePermission('settings'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    const query = new URLSearchParams(req.query).toString();
    const target = `/s/${req.params.slug}${query ? `?${query}` : ''}`;
    return res.redirect(target);
});

function normalizeImportedPerson(raw, fallbackId) {
    // 1.40.0 I88: the import can carry an optional separate surname (+ given name).
    // 1.41.0: the same three parts as the forms — surname, givenName (given-name words only) and
    // parentName + parentRelation (the בן/בת marker). `name` is the canonical stored name.
    const { composeAdminName, normalizeParentRelation, hasLegacyMarker } = require('../lib/person-name');
    const { stripSurname, cleanNamePart } = require('../lib/admin-deceased-name');
    const importedFull = String(raw.name || '').trim();
    const surname = cleanNamePart(raw.surname || raw.familyName, 120);
    const importedGiven = cleanNamePart(raw.givenName || raw.firstName, 200);
    const givenName = importedGiven || (surname ? stripSurname(importedFull, surname) : '');
    const importedParent = cleanNamePart(raw.parentName || raw.fatherName, 120);
    const parentName = givenName && !hasLegacyMarker(givenName) ? importedParent : '';
    const parentRelation = parentName
        ? (normalizeParentRelation(raw.parentRelation) || (raw.gender === 'female' ? 'bat' : 'ben'))
        : '';
    const person = {
        id: fallbackId,
        name: givenName
            ? (composeAdminName({ surname, givenName, parentName, parentRelation }, raw.lang) || importedFull)
            : importedFull,
        surname: givenName ? surname : '',
        givenName,
        parentName,
        parentRelation,
        text: sanitizeRichText(raw.text || ''),
        title: raw.title ? String(raw.title) : '',
        photo: raw.photo ? String(raw.photo) : '',
        gregorianDateOfDeath: parseOptionalDeathDate(raw.gregorianDateOfDeath || raw.dateOfDeath) || undefined,
        contact: normalizePersonContact(raw.contact || {
            name: raw.contactName,
            phone: raw.contactPhone,
            email: raw.contactEmail,
            platform: raw.contactPlatform,
        }),
        contacts: Array.isArray(raw.contacts)
            ? raw.contacts.map(normalizePersonContact).filter((entry) => entry.name || entry.phone || entry.email)
            : undefined,
    };

    const legacy = personContactsToLegacyFields(
        person.contacts && person.contacts.length
            ? person.contacts
            : (hasContactDetails(person.contact) ? [person.contact] : []),
    );
    person.contact = legacy.contact;
    person.contacts = legacy.contacts;
    const hebrew = computeHebrewDateOfDeath(person.gregorianDateOfDeath, {
      diedAfterSunset: person.diedAfterSunset,
    });
    if (hebrew) {
        person.hebrewDateOfDeath = hebrew;
    }
    return person;
}

// People Management
/**
 * 1.40.0 I88: the Name order selector on the people page. With no saved setting the detected
 * order is shown as preselected ('' when it cannot be told — then nothing is preselected).
 */
function buildNameOrderOptions(synagogue) {
    const { normalizeNameOrder, detectNameOrder } = require('../lib/person-name');
    const saved = normalizeNameOrder(synagogue && synagogue.nameOrder);
    const people = (synagogue && synagogue.people) || [];
    const detected = detectNameOrder(people.map((person) => (person && person.name) || ''));
    const selected = saved || detected;
    return {
        selected,
        saved,
        detected,
        isDetected: !saved && !!detected,
    };
}

router.post('/:slug/yahrzeit/settings', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        const weeklyEnabled = synagogue && synagogue.weeklyKaddishReminderEnabled === true;
        await Synagogue.updateOne({ slug: req.params.slug }, {
            $set: {
                ...(weeklyEnabled && 'weeklyKaddishWhatsapp' in req.body
                    ? { weeklyKaddishWhatsapp: String(req.body.weeklyKaddishWhatsapp || '').trim().slice(0, 30) }
                    : {}),
            },
        });
        invalidateAdminSynagogueCache(req.params.slug);
        if (req.get('X-Requested-With') === 'fetch') {
            return res.json({ ok: true });
        }
        return res.redirect(`/admin/${req.params.slug}/yahrzeit?saved=1`);
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
});

/* 1.34.0 I53: phone push subscriptions for the installed admin app.
 * The browser subscribes only after an explicit click; these routes just store/remove it. */
router.get('/:slug/push/config', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false });
    try {
        const { getPublicKey, isWebPushConfigured } = require('../lib/web-push');
        const { normalizeYahrzeitPush } = require('../lib/yahrzeit-push');
        const synagogue = await Synagogue.findOne(
            { slug: req.params.slug },
            { yahrzeitPush: 1, pushSubscriptions: 1 },
        ).lean();
        return res.json({
            ok: true,
            supported: isWebPushConfigured(),
            publicKey: getPublicKey(),
            settings: normalizeYahrzeitPush(synagogue && synagogue.yahrzeitPush),
            subscribers: (synagogue && synagogue.pushSubscriptions ? synagogue.pushSubscriptions.length : 0),
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/push/subscribe', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false });
    try {
        const { normalizeSubscriptionPayload, upsertPushSubscription, isWebPushConfigured } = require('../lib/web-push');
        if (!isWebPushConfigured()) {
            return res.status(503).json({ ok: false, error: 'push_not_configured' });
        }
        const entry = normalizeSubscriptionPayload({
            endpoint: req.body && req.body.endpoint,
            keys: req.body && req.body.keys,
            userAgent: req.get('user-agent') || '',
        });
        if (!entry) {
            return res.status(400).json({ ok: false, error: 'invalid_subscription' });
        }
        const synagogue = await Synagogue.findOne({ slug: req.params.slug }, { pushSubscriptions: 1 }).lean();
        const next = upsertPushSubscription(synagogue && synagogue.pushSubscriptions, entry);
        await Synagogue.updateOne({ slug: req.params.slug }, { $set: { pushSubscriptions: next } });
        invalidateAdminSynagogueCache(req.params.slug);
        return res.json({ ok: true, count: next.length });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/push/unsubscribe', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false });
    try {
        const { removePushSubscription } = require('../lib/web-push');
        const endpoint = String((req.body && req.body.endpoint) || '').trim();
        if (!endpoint) {
            return res.status(400).json({ ok: false, error: 'missing_endpoint' });
        }
        const synagogue = await Synagogue.findOne({ slug: req.params.slug }, { pushSubscriptions: 1 }).lean();
        const next = removePushSubscription(synagogue && synagogue.pushSubscriptions, endpoint);
        await Synagogue.updateOne({ slug: req.params.slug }, { $set: { pushSubscriptions: next } });
        invalidateAdminSynagogueCache(req.params.slug);
        return res.json({ ok: true, count: next.length });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

/* 1.34.0 I53: send a test notification to this community's devices (explicit button only). */
router.post('/:slug/push/test', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false });
    try {
        const { isWebPushConfigured, sendPushToSubscriptions } = require('../lib/web-push');
        if (!isWebPushConfigured()) {
            return res.status(503).json({ ok: false, error: 'push_not_configured' });
        }
        const synagogue = await Synagogue.findOne({ slug: req.params.slug }, { pushSubscriptions: 1 }).lean();
        const result = await sendPushToSubscriptions(synagogue && synagogue.pushSubscriptions, {
            title: 'Kaddish',
            body: 'התראת בדיקה — ההתראות עובדות.',
            url: `/admin/${req.params.slug}/yahrzeit`,
            tag: 'yahrzeit-test',
            dir: 'rtl',
            lang: 'he',
        });
        if (result.dropped && result.dropped.length) {
            const { removePushSubscription } = require('../lib/web-push');
            let remaining = (synagogue && synagogue.pushSubscriptions) || [];
            result.dropped.forEach((endpoint) => { remaining = removePushSubscription(remaining, endpoint); });
            await Synagogue.updateOne({ slug: req.params.slug }, { $set: { pushSubscriptions: remaining } });
        }
        return res.json({ ok: true, sent: result.sent, removed: result.removed || 0 });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

/* 1.34.0 I53: the yahrzeit-push switch + how many days ahead, saved from the yahrzeit page. */
router.post('/:slug/push/settings', requireAdmin, requirePermission('people'), parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { parseYahrzeitPushFromBody } = require('../lib/yahrzeit-push');
        const parsed = parseYahrzeitPushFromBody(req.body);
        await Synagogue.updateOne({ slug: req.params.slug }, {
            $set: {
                'yahrzeitPush.enabled': parsed.enabled,
                'yahrzeitPush.daysBefore': parsed.daysBefore,
            },
        });
        invalidateAdminSynagogueCache(req.params.slug);
        if (req.get('X-Requested-With') === 'fetch' || wantsJson(req)) {
            return res.json({ ok: true, settings: parsed });
        }
        return res.redirect(`/admin/${req.params.slug}/yahrzeit?saved=1`);
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
});

router.get('/:slug/yahrzeit', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    const timing = createAdminTiming(res, `GET /admin/${req.params.slug}/yahrzeit`);
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'yahrzeit');
        timing.mark('db');
        void backfillPeopleHebrewDeathDates(req.params.slug, synagogue && synagogue.people);
        const enriched = enrichSynagogueForAdmin(synagogue);
        const displaySynagogue = applyUserDisplaySettings(enriched, req.adminUser);
        const now = new Date();
        const bundle = getCachedAdminYahrzeitBundle(enriched, {
            now,
            adminLanguage: displaySynagogue.adminLanguage,
        });
        const {
            entries,
            weekEntries,
            upcomingWeek,
            upcomingMonth,
            weeklyKaddish: weeklyKaddishBase,
            dayKey: todayLabel,
        } = bundle;
        timing.mark('compute');
        const personIdKey = (id) => String(id);
        const entryIds = new Set(entries.map((entry) => personIdKey(entry.id)));
        const weekIds = new Set(weekEntries.map((entry) => personIdKey(entry.id)));
        upcomingWeek.forEach((row) => entryIds.add(personIdKey(row.id)));
        upcomingMonth.forEach((row) => entryIds.add(personIdKey(row.id)));
        const yahrzeitPeople = (enriched.people || []).filter((person) => (
            entryIds.has(personIdKey(person.id)) || weekIds.has(personIdKey(person.id))
        ));

        const upcomingHolidayNotice = await getUpcomingHolidayNotice(enriched);
        timing.mark('holiday');
        const timezone = resolveSynagogueTimezone(enriched);
        const weeklyKaddishReminderEnabled = enriched.weeklyKaddishReminderEnabled === true;
        const weeklyKaddish = weeklyKaddishReminderEnabled ? weeklyKaddishBase : { ...weeklyKaddishBase, entries: [] };
        if (weeklyKaddish.entries.length) {
            const message = buildWeeklyKaddishMessage(weeklyKaddish.entries);
            const confirmation = synagogue.weeklyKaddishConfirmation || {};
            weeklyKaddish.message = message;
            weeklyKaddish.whatsappUrl = buildWhatsappUrl(synagogue.weeklyKaddishWhatsapp, message);
            weeklyKaddish.confirmed = isWeekConfirmed(synagogue, weeklyKaddish.weekKey);
            weeklyKaddish.confirmedBy = weeklyKaddish.confirmed ? confirmation.confirmedBy : '';
            weeklyKaddish.confirmedAtLabel = weeklyKaddish.confirmed
                ? new Date(confirmation.confirmedAt).toLocaleString('he-IL', { timeZone: timezone })
                : '';
        }

        // 1.34.0 I53: the phone-push settings block on the yahrzeit page.
        const { normalizeYahrzeitPush } = require('../lib/yahrzeit-push');
        const { isWebPushConfigured } = require('../lib/web-push');

        renderAdmin(res, 'admin/yahrzeit', {
            weeklyKaddish: weeklyKaddish.entries.length ? weeklyKaddish : null,
            weeklyKaddishReminderEnabled,
            weeklyKaddishWhatsapp: weeklyKaddishReminderEnabled ? (synagogue.weeklyKaddishWhatsapp || '') : '',
            yahrzeitPush: normalizeYahrzeitPush(synagogue.yahrzeitPush),
            yahrzeitPushSupported: isWebPushConfigured(),
            yahrzeitPushPublicKey: require('../lib/web-push').getPublicKey(),
            yahrzeitPushSubscribers: Array.isArray(synagogue.pushSubscriptions)
                ? synagogue.pushSubscriptions.length
                : 0,
            synagogue: enriched,
            adminUser: req.adminUser,
            adminPermissions: req.adminPermissions,
            entries,
            weekEntries,
            upcomingWeek,
            upcomingMonth,
            yahrzeitPeople,
            todayLabel,
            upcomingHolidayNotice,
            saved: req.query.saved === '1',
        });
        timing.mark('render');
        timing.finish();
    } catch (err) {
        timing.finish();
        res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/yahrzeit/weekly-confirm', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        if (!synagogue) return res.status(404).send('Not found');
        if (synagogue.weeklyKaddishReminderEnabled !== true) {
            return res.redirect(`/admin/${req.params.slug}/yahrzeit`);
        }
        const { weekKey } = getWeeklyKaddishEntries(synagogue, new Date());
        const confirmedBy = (req.adminUser && (req.adminUser.displayName || req.adminUser.username))
            || req.session.adminUsername || 'admin';
        await Synagogue.updateOne({ slug: req.params.slug }, {
            $set: { weeklyKaddishConfirmation: { weekKey, confirmedBy, confirmedAt: new Date() } },
        });
        return res.redirect(`/admin/${req.params.slug}/yahrzeit#weekly-kaddish`);
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
});

// Yahrzeit tile image for sharing
router.get('/:slug/yahrzeit/tile/:personId.png', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'people');
        if (!synagogue) {
            return res.status(404).send('Not found');
        }

        const personId = Number(req.params.personId);
        const person = (synagogue.people || []).find((entry) => entry.id === personId);
        if (!person) {
            return res.status(404).send('Not found');
        }

        const enriched = enrichSynagogueForAdmin(synagogue);
        const entries = buildYahrzeitPageEntries(enriched, new Date(), synagogue.adminLanguage);
        const entry = entries.find((item) => item.id === personId);
        const datesLine = entry
          ? [entry.gregorianDateLabel, entry.hebrewDateLabel].filter(Boolean).join(' · ')
          : '';

        const { renderYahrzeitTilePng } = require('../lib/yahrzeit-tile-image');
        const buffer = await renderYahrzeitTilePng({
            name: person.name,
            datesLine,
            photoFilename: person.photo,
            photoCrop: person.photoCrop,
            theme: synagogue.theme,
        });

        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'private, max-age=300');
        return res.send(buffer);
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/yahrzeit/message-template', requireAdmin, requirePermission('people'), express.json({ limit: '64kb' }), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const tplLib = require('../lib/yahrzeit-message-template');
        const { normalizePublicSubmission } = require('../lib/public-submission');
        const { buildTemplatedYahrzeitMessage, normalizeLang } = require('../lib/yahrzeit-messages');
        const { buildContactActionLink } = require('../lib/contact-links');
        const synagogue = await Synagogue.findOne({ slug: req.params.slug }).lean();
        if (!synagogue) return res.status(404).json({ ok: false });
        const person = (synagogue.people || []).find((p) => p.id === Number(req.body.personId));
        if (!person) return res.status(404).json({ ok: false });
        const message = String(req.body.message || '').slice(0, 4000);
        if (!message.trim()) return res.status(400).json({ ok: false });
        const contacts = getPersonContacts(person);
        const idx = Number.parseInt(req.body.contactIndex, 10);
        const contact = contacts[Number.isFinite(idx) && idx >= 0 ? idx : 0] || {};
        const lang = normalizeLang(synagogue.language || 'ru');
        const publicSubmission = normalizePublicSubmission(synagogue.publicSubmission, synagogue.provisioning);
        const synagogueName = (synagogue.titles && synagogue.titles[lang]) || synagogue.name || synagogue.title || '';
        const built = buildTemplatedYahrzeitMessage({ synagogue, person, synagogueName, contact, donationUrl: publicSubmission.donationUrl, lang, missed: !!req.body.missed });
        const template = tplLib.toTemplate(message, { lang, vars: built.vars, gender: built.gender });
        const kind = req.body.missed ? 'missed' : 'regular';
        await Synagogue.updateOne({ slug: req.params.slug }, { $set: { [`yahrzeitMessageTemplates.${lang}.${kind}`]: template } });
        const normalized = normalizePersonContact(contact);
        return res.json({ ok: true, template, contactLink: buildContactActionLink(normalized, message, message.split('\n')[0]) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.get('/:slug/people/message/:personId.json', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'people');
        if (!synagogue) {
            return res.status(404).json({ ok: false });
        }

        const personId = Number(req.params.personId);
        const person = (synagogue.people || []).find((entry) => entry.id === personId);
        if (!person) {
            return res.status(404).json({ ok: false });
        }

        const enriched = enrichSynagogueForAdmin(synagogue);
        const displaySynagogue = applyUserDisplaySettings(enriched, req.adminUser);
        const contactIndex = Number.parseInt(req.query.contactIndex, 10);
        const contacts = getPersonContacts(person);
        const selectedContact = Number.isFinite(contactIndex) && contactIndex >= 0
            ? contacts[contactIndex]
            : contacts[0];

        // 1.40.0 I86: a person without contacts still gets the share text (only the send link needs one).
        const entry = buildContactMessageEntry(enriched, {
            ...person,
            contact: selectedContact || {},
            contacts,
        }, {
            adminLanguage: displaySynagogue.adminLanguage,
            missed: req.query.missed === '1',
        });

        return res.json({
            ok: true,
            preparedMessage: entry.preparedMessage,
            contactLink: selectedContact ? entry.contactLink : '',
            tileUrl: entry.tileUrl,
            canSend: !!(selectedContact && entry.contactLink),
            contactIndex: Number.isFinite(contactIndex) ? contactIndex : 0,
            contactName: (selectedContact && selectedContact.name) || '',
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.get('/:slug/people/list', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'people');
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const query = parsePeopleListSearchParam(req.query.q).toLowerCase();
        void backfillPeopleHebrewDeathDates(req.params.slug, synagogue.people);
        let people = synagogue.people || [];
        if (query) {
            people = people.filter((person) => personMatchesPeopleSearch(person, query));
        }

        return res.json({
            ok: true,
            people,
            total: (synagogue.people || []).length,
            undatedCount: countPeopleWithoutDeathDate(synagogue.people),
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.get('/:slug/people', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'people');
        const enriched = enrichSynagogueForAdmin(synagogue);
        enriched.contactDirectoryCount = normalizeContactDirectory(enriched.contactDirectory).length;
        const pendingBase = listPendingPersonAddRequests(enriched.personAddRequests);
        const pendingPersonAddRequests = await Promise.all(pendingBase.map(async (request) => {
            const similarPeople = (await findSimilarPeopleForSubmission(
                Synagogue,
                req.params.slug,
                request.deceasedName,
            )).map((person) => ({
                ...person,
                searchQuery: encodeURIComponent(person.name || ''),
            }));
            return { ...request, similarPeople };
        }));
        renderAdmin(res, 'admin/people', {
            synagogue: enriched,
            adminUser: req.adminUser,
            adminPermissions: req.adminPermissions,
            nameOrderOptions: buildNameOrderOptions(enriched),
            imported: req.query.imported === '1',
            importError: req.query.importError === '1',
            dateError: req.query.dateError === '1',
            saved: req.query.saved === '1',
            undatedOnly: req.query.undated === '1',
            peopleSearchQuery: parsePeopleListSearchParam(req.query.q),
            pendingPersonAddRequests,
        });
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/person-add-requests/:requestId/dismiss', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        if (!synagogue) {
            return res.status(404).send('Not found');
        }
        const requests = synagogue.personAddRequests || [];
        const index = findPendingPersonAddRequestIndex(requests, req.params.requestId);
        if (index < 0) {
            return res.status(404).send('Not found');
        }
        const publicId = normalizePersonAddRequest(requests[index], { index }).id;
        const result = await Synagogue.updateOne(
            { slug: req.params.slug },
            {
                $set: {
                    [`personAddRequests.${index}.status`]: 'dismissed',
                    [`personAddRequests.${index}.id`]: publicId,
                },
            },
        );
        if (!result.matchedCount) {
            return res.status(404).send('Not found');
        }
        invalidateAdminSynagogueCache(req.params.slug);
        return res.redirect(`/admin/${req.params.slug}/people`);
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/person-add-requests/:requestId/approve', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        if (!synagogue) {
            return res.status(404).send('Not found');
        }
        const requests = synagogue.personAddRequests || [];
        const index = findPendingPersonAddRequestIndex(requests, req.params.requestId);
        if (index < 0) {
            return res.status(404).send('Not found');
        }
        const rawRequest = requests[index];
        const request = normalizePersonAddRequest(rawRequest, { index });
        const lang = synagogue.language || 'ru';
        // 1.41.0: the approved person keeps the submitted surname + given name + parent apart.
        const personPayload = buildPersonFromAddRequest(request, lang);
        const maxId = (synagogue.people || []).reduce((max, person) => (
            person.id > max ? person.id : max
        ), 0);
        const newPerson = { id: maxId + 1, ...personPayload };

        await Synagogue.updateOne(
            { slug: req.params.slug },
            {
                $push: { people: newPerson },
                $set: {
                    [`personAddRequests.${index}.status`]: 'dismissed',
                    [`personAddRequests.${index}.id`]: request.id,
                },
            },
        );
        invalidateAdminSynagogueCache(req.params.slug);
        invalidateBoardCache(req.params.slug);
        return res.redirect(`/admin/${req.params.slug}/people`);
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
});

router.get('/:slug/contact-directory', requireAdmin, requirePermission('contactDirectory'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        const enriched = enrichSynagogueForAdmin(synagogue);
        enriched.contactDirectoryCount = normalizeContactDirectory(enriched.contactDirectory).length;
        renderAdmin(res, 'admin/contacts', {
            synagogue: enriched,
            adminUser: req.adminUser,
            adminPermissions: req.adminPermissions,
            contactsImported: req.query.contactsImported === '1',
            contactsImportError: req.query.contactsImportError === '1',
        });
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});

router.get('/:slug/contacts/search', requireAdmin, requireAnyPermission('people', 'contactDirectory'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const results = searchContactDirectory(synagogue.contactDirectory, req.query.q, 12);
        return res.json({ ok: true, results });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.get('/:slug/contacts', requireAdmin, requirePermission('contactDirectory'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const contacts = filterContactDirectory(synagogue.contactDirectory, req.query.q);
        const total = normalizeContactDirectory(synagogue.contactDirectory).length;
        return res.json({ ok: true, contacts, total });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/contacts', requireAdmin, requirePermission('contactDirectory'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const synagogue = await Synagogue.findOne({ slug: req.params.slug })
            .select('contactDirectory')
            .lean();
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const before = normalizeContactDirectory(synagogue.contactDirectory);
        const contactDirectory = addDirectoryEntry(synagogue.contactDirectory, req.body || {});
        const after = normalizeContactDirectory(contactDirectory);
        const added = after.find((entry) => !before.some((item) => item.id === entry.id))
            || after[after.length - 1];

        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $set: { contactDirectory: after } },
            { runValidators: false },
        );
        invalidateAdminSynagogueCache(req.params.slug);

        return res.json({ ok: true, contact: added, total: after.length });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

router.put('/:slug/contacts/:contactId', requireAdmin, requirePermission('contactDirectory'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const synagogue = await Synagogue.findOne({ slug: req.params.slug })
            .select('contactDirectory')
            .lean();
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const contactDirectory = updateDirectoryEntry(
            synagogue.contactDirectory,
            req.params.contactId,
            req.body || {},
        );
        const contact = findDirectoryEntry(contactDirectory, req.params.contactId);

        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $set: { contactDirectory } },
            { runValidators: false },
        );
        invalidateAdminSynagogueCache(req.params.slug);

        return res.json({ ok: true, contact, total: contactDirectory.length });
    } catch (err) {
        const status = /not found/i.test(err.message) ? 404 : 400;
        return res.status(status).json({ ok: false, error: err.message });
    }
});

router.delete('/:slug/contacts/:contactId', requireAdmin, requirePermission('contactDirectory'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const synagogue = await Synagogue.findOne({ slug: req.params.slug })
            .select('contactDirectory')
            .lean();
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        const contactDirectory = removeDirectoryEntry(synagogue.contactDirectory, req.params.contactId);
        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $set: { contactDirectory } },
            { runValidators: false },
        );
        invalidateAdminSynagogueCache(req.params.slug);

        return res.json({ ok: true, total: contactDirectory.length });
    } catch (err) {
        const status = /not found/i.test(err.message) ? 404 : 400;
        return res.status(status).json({ ok: false, error: err.message });
    }
});

router.post('/:slug/contacts/import', requireAdmin, requirePermission('contactDirectory'), contactImportUpload.single('file'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).json({ ok: false, error: 'Forbidden' });

    const wantsJson = req.get('X-Requested-With') === 'XMLHttpRequest'
        || String(req.headers.accept || '').includes('application/json');

    try {
        const synagogue = await Synagogue.findOne({ slug: req.params.slug })
            .select('contactDirectory')
            .lean();
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Not found' });
        }

        let parsed = [];
        if (req.file && req.file.buffer) {
            parsed = parseContactImportFile(req.file.buffer, req.file.originalname);
        } else if (typeof req.body.text === 'string' && req.body.text.trim()) {
            parsed = parseContactImportFile(Buffer.from(req.body.text, 'utf8'), 'contacts.csv');
        }

        if (!parsed.length) {
            const message = 'No contacts found in file';
            if (wantsJson) {
                return res.status(400).json({ ok: false, error: message });
            }
            return res.redirect(`/admin/${req.params.slug}/contact-directory?contactsImportError=1`);
        }

        const beforeCount = normalizeContactDirectory(synagogue.contactDirectory).length;
        const merged = mergeContactDirectories(synagogue.contactDirectory, parsed);
        const importedCount = merged.length - beforeCount;

        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $set: { contactDirectory: merged } },
            { runValidators: false },
        );
        invalidateAdminSynagogueCache(req.params.slug);

        if (wantsJson) {
            return res.json({
                ok: true,
                imported: importedCount,
                total: merged.length,
                updated: parsed.length - importedCount,
            });
        }

        return res.redirect(`/admin/${req.params.slug}/contact-directory?contactsImported=1`);
    } catch (err) {
        console.error('Contact import error:', err);
        if (wantsJson) {
            return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
        }
        return res.redirect(`/admin/${req.params.slug}/contact-directory?contactsImportError=1`);
    }
});

router.post('/:slug/people/import', requireAdmin, requirePermission('people'), requirePermission('peopleImport'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        let payload = req.body.people;

        if (typeof req.body.json === 'string' && req.body.json.trim()) {
            payload = JSON.parse(req.body.json);
        }

        if (!Array.isArray(payload)) {
            throw new Error('Expected a JSON array of people');
        }

        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        const usedIds = new Set(synagogue.people.map((person) => person.id));
        let maxId = synagogue.people.reduce((max, person) => (person.id > max ? person.id : max), 0);

        const newPeople = payload
            .filter((raw) => raw && String(raw.name || raw.surname || raw.givenName || raw.firstName || '').trim())
            .map((raw) => {
                let id = parseInt(raw.id, 10);
                if (!Number.isFinite(id) || usedIds.has(id)) {
                    maxId += 1;
                    id = maxId;
                } else {
                    maxId = Math.max(maxId, id);
                }
                usedIds.add(id);
                return normalizeImportedPerson(raw, id);
            });

        if (newPeople.length > 0) {
            await Synagogue.updateOne(
                { slug: req.params.slug },
                { $push: { people: { $each: newPeople } } },
            );
        }

        return res.redirect(`/admin/${req.params.slug}/people?imported=1`);
    } catch (err) {
        console.error('People import error:', err);
        return res.redirect(`/admin/${req.params.slug}/people?importError=1`);
    }
});

function readDeathDateOrRespond(req, res) {
    try {
        const { parseDeathDateMode, parseHebrewDeathFields } = require('../lib/hebrew-death-input');
        if (parseDeathDateMode(req.body.deathDateMode) === 'hebrew') {
            const parsed = parseHebrewDeathFields(req.body.hebrewDay, req.body.hebrewMonth, req.body.hebrewYear);
            // A Hebrew date already names the exact day; no before/after sunset question.
            req.body.diedAfterSunset = 'before';
            return parsed ? parsed.gregorian : null;
        }
        return parseDeathDateFields(req.body.month, req.body.date, req.body.year);
    } catch (err) {
        if (err && err.code === 'incomplete_death_date') {
            if (wantsJson(req)) {
                res.status(400).json({ ok: false, error: 'incomplete_death_date' });
            } else {
                res.redirect(`/admin/${req.params.slug}/people?dateError=1`);
            }
            return undefined;
        }
        throw err;
    }
}

async function handleAdminRefreshScreens(req, res) {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const result = await refreshCommunityDisplayScreens(req.params.slug);
        if (!result) {
            return res.status(404).send('Not found');
        }

        if (wantsJson(req)) {
            return res.json({ ok: true, publishedVersion: result.publishedVersion });
        }

        return res.redirect(`/admin/${req.params.slug}/dashboard?refreshed=1`);
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
}

router.post('/:slug/refresh-screens', requireAdmin, requirePermission('settings'), handleAdminRefreshScreens);
router.post('/:slug/publish-version', requireAdmin, requirePermission('settings'), handleAdminRefreshScreens);

router.post('/:slug/end-master-impersonation', requireAdmin, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    if (!req.session.impersonatedByMaster || !req.session.isMasterAdmin) {
        return res.status(403).send('Forbidden');
    }
    try {
        const slug = req.session.adminSlug;
        await regenerateSession(req);
        req.session.isMasterAdmin = true;
        req.session.impersonatedByMaster = false;
        console.info(`[master-impersonation-end] ${new Date().toISOString()} slug=${slug}`);
        return res.redirect('/master/communities');
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
});

async function syncContactsToDirectory(slug, synagogue, contacts) {
    try {
        if (!synagogue || !contacts || !contacts.length) return;
        const result = addMissingContactsToDirectory(synagogue.contactDirectory || [], contacts);
        if (result.added > 0) {
            await Synagogue.updateOne({ slug }, { $set: { contactDirectory: result.directory } });
        }
    } catch (err) {
        console.warn('[contacts] directory sync failed:', err && err.message);
    }
}

/**
 * 1.40.0 I88: per-community "Name order" (surname first / given name first) chosen on the people
 * page.
 * 1.41.0: the setting is a board-only preference. `name` is the canonical stored name
 * (composeAdminName, surname-first) and the public board composes its own display name from the
 * saved parts (composePersonName + the community order), so this handler stores `nameOrder` and
 * nothing else — people[].name is never rewritten. The admin list, its sorting and its search keep
 * reading the stored `name`.
 */
async function saveCommunityNameOrder(req, res) {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { normalizeNameOrder } = require('../lib/person-name');
        const nameOrder = normalizeNameOrder(req.body.nameOrder);
        const synagogue = await Synagogue.findOne({ slug: req.params.slug }, { _id: 1 }).lean();
        if (!synagogue) {
            return res.status(404).send('Not found');
        }

        // 1.41.0: only the setting is written. A $set of one flat field can never touch people[].
        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $set: { nameOrder } },
        );
        invalidateAdminSynagogueCache(req.params.slug);
        invalidateBoardCache(req.params.slug);

        if (wantsJson(req) || req.get('X-Requested-With') === 'fetch') {
            return res.json({ ok: true, nameOrder });
        }
        return res.redirect(`/admin/${req.params.slug}/people?saved=1`);
    } catch (err) {
        if (wantsJson(req)) {
            return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
        }
        return res.status(500).send(publicErrorMessage(err));
    }
}

router.post('/:slug/people/name-order', requireAdmin, requirePermission('people'), saveCommunityNameOrder);

router.post('/:slug/people/add', requireAdmin, requirePermission('people'), upload.single('photo'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { text } = req.body;
        const deathDate = readDeathDateOrRespond(req, res);
        if (deathDate === undefined && res.headersSent) {
            return undefined;
        }
        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        const contacts = parsePersonContactsFromBody(req.body, { defaultPhonePlatform: defaultPhonePlatformFor(synagogue && synagogue.language) });
        const legacy = personContactsToLegacyFields(contacts);
        await syncContactsToDirectory(req.params.slug, synagogue, contacts);
        const maxId = synagogue.people.reduce((max, p) => p.id > max ? p.id : max, 0);

        // 1.36.0 I67: like the public add-name form — the deceased name and the parent's name are
        // separate fields and בן/בת (бен/бат) is added from the male/female choice.
        // 1.41.0: three normalized parts — Surname / Given name / Parent name. `name` is the
        // canonical stored name (surname-first), the board composes its own by the community order.
        const { buildDeceasedBoardNameFromAdminForm } = require('../lib/admin-deceased-name');
        const boardName = buildDeceasedBoardNameFromAdminForm(req.body, synagogue && synagogue.language);
        const newPerson = {
            id: maxId + 1,
            name: boardName.name,
            surname: boardName.surname || '',
            givenName: boardName.givenName || '',
            parentName: boardName.parentName || '',
            parentRelation: boardName.parentRelation || '',
            text: sanitizeRichText(text),
            internalNotes: normalizeInternalNotes(req.body.internalNotes),
            photo: req.file ? await optimizeUploadedImage(req.file.path, 'photo') : '',
            photoCrop: req.file ? parsePhotoCropFromBody(req.body) : undefined,
            title: '',
            contact: legacy.contact,
            contacts: legacy.contacts,
            ...parsePermanentFromBody(req.body),
        };
        {
            const { normalizeGender, inferPersonGender } = require('../lib/deceased-gender');
            const chosen = normalizeGender(req.body.gender);
            newPerson.gender = chosen !== 'unknown' ? chosen : (boardName.gender || inferPersonGender({ name: newPerson.name }));
        }
        const diedAfterSunset = parseDiedAfterSunset(req.body.diedAfterSunset);
        if (deathDate) {
            newPerson.gregorianDateOfDeath = deathDate;
            newPerson.diedAfterSunset = diedAfterSunset;
            newPerson.deathDateMode = require('../lib/hebrew-death-input').parseDeathDateMode(req.body.deathDateMode);
            const hebrew = computeHebrewDateOfDeath(deathDate, { diedAfterSunset });
            if (hebrew) {
                newPerson.hebrewDateOfDeath = hebrew;
            }
        }

        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $push: { people: newPerson } }
        );

        if (wantsJson(req)) {
            return res.json({ ok: true, person: newPerson });
        }

        res.redirect(`/admin/${req.params.slug}/people`);
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/people/edit', requireAdmin, requirePermission('people'), upload.single('photo'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { id, text, deletePhoto } = req.body;
        const deathDate = readDeathDateOrRespond(req, res);
        if (deathDate === undefined && res.headersSent) {
            return undefined;
        }
        const personId = parseInt(id);
        // 1.41.0: the edit form builds the canonical stored name (surname-first), so the
        // community's board-only nameOrder is not needed here.
        const synForContacts = await Synagogue.findOne({ slug: req.params.slug }, {
            language: 1,
            contactDirectory: 1,
            people: { $elemMatch: { id: personId } },
        }).lean();
        const contacts = parsePersonContactsFromBody(req.body, { defaultPhonePlatform: defaultPhonePlatformFor(synForContacts && synForContacts.language) });
        const legacy = personContactsToLegacyFields(contacts);
        await syncContactsToDirectory(req.params.slug, synForContacts, contacts);
        const storedPerson = (synForContacts && synForContacts.people && synForContacts.people[0]) || {};

        // 1.41.0: the edit form has three normalized inputs — Surname / Given name / Parent name —
        // plus the male/female choice. The parts are only rewritten when something was actually
        // touched, so a legacy unsplit person keeps its stored name byte-identical on a plain save.
        const { resolveAdminNameParts } = require('../lib/admin-deceased-name');
        const nameParts = resolveAdminNameParts(
            req.body,
            storedPerson,
            synForContacts && synForContacts.language,
        );
        const updateFields = {
            'people.$.name': nameParts.changed ? nameParts.name : storedPerson.name,
            'people.$.text': sanitizeRichText(text),
            'people.$.internalNotes': normalizeInternalNotes(req.body.internalNotes),
            'people.$.contact': legacy.contact,
            'people.$.contacts': legacy.contacts,
        };
        if (nameParts.changed) {
            updateFields['people.$.surname'] = nameParts.surname || '';
            updateFields['people.$.givenName'] = nameParts.givenName || '';
            updateFields['people.$.parentName'] = nameParts.parentName || '';
            updateFields['people.$.parentRelation'] = nameParts.parentRelation || '';
        }
        if (Object.prototype.hasOwnProperty.call(req.body, 'gender')) {
            updateFields['people.$.gender'] = require('../lib/deceased-gender').normalizeGender(req.body.gender);
        }
        if (Object.prototype.hasOwnProperty.call(req.body, 'permanent')) {
            const permanentFields = parsePermanentFromBody(req.body);
            updateFields['people.$.permanent'] = permanentFields.permanent;
            updateFields['people.$.permanentUntil'] = permanentFields.permanentUntil;
        }
        const update = { $set: updateFields };
        const diedAfterSunset = parseDiedAfterSunset(req.body.diedAfterSunset);
        if (deathDate) {
            updateFields['people.$.gregorianDateOfDeath'] = deathDate;
            updateFields['people.$.diedAfterSunset'] = diedAfterSunset;
            updateFields['people.$.deathDateMode'] = require('../lib/hebrew-death-input').parseDeathDateMode(req.body.deathDateMode);
            const hebrew = computeHebrewDateOfDeath(deathDate, { diedAfterSunset });
            if (hebrew) {
                updateFields['people.$.hebrewDateOfDeath'] = hebrew;
            }
        } else {
            update.$unset = {
                'people.$.gregorianDateOfDeath': '',
                'people.$.hebrewDateOfDeath': '',
                'people.$.diedAfterSunset': '',
            };
        }

        if (req.file) {
            updateFields['people.$.photo'] = await optimizeUploadedImage(req.file.path, 'photo');
            updateFields['people.$.photoCrop'] = parsePhotoCropFromBody(req.body);
        } else if (deletePhoto) {
            updateFields['people.$.photo'] = '';
            updateFields['people.$.photoCrop'] = { x: 50, y: 50, zoom: 1 };
        } else {
            updateFields['people.$.photoCrop'] = parsePhotoCropFromBody(req.body);
        }

        await Synagogue.updateOne(
            { slug: req.params.slug, 'people.id': personId },
            update
        );

        if (wantsJson(req)) {
            const updated = await Synagogue.findOne(
                { slug: req.params.slug, 'people.id': personId },
                { 'people.$': 1 },
            ).lean();
            const person = updated && updated.people && updated.people[0];
            return res.json({ ok: true, person });
        }

        res.redirect(`/admin/${req.params.slug}/people`);
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/people/delete', requireAdmin, requirePermission('people'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { id } = req.body;
        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $pull: { people: { id: parseInt(id) } } }
        );
        res.redirect(`/admin/${req.params.slug}/people`);
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});


// Slideshow management (embedded under Events tab)
router.post('/:slug/slideshow/settings', requireAdmin, requireAnyPermission('events', 'slideshow'), parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { interval, mainDuration } = req.body || {};
        const { isEnabled, mode } = parseSlideshowSettingsBody(req.body);
        const update = {
            'slideshow.enabled': isEnabled,
            'slideshow.displayMode': mode,
            'slideshow.interval': parseInt(interval, 10) || 10,
            'slideshow.mainDuration': parseInt(mainDuration, 10) || 30
        };
        // 1.34.0 I52: alarm-clock schedule (empty = always show while enabled).
        if (hasSlideshowSchedulePayload(req.body)) {
            const schedule = parseSlideshowScheduleFromBody(req.body);
            update['slideshow.schedule.from'] = schedule.from;
            update['slideshow.schedule.to'] = schedule.to;
            update['slideshow.schedule.days'] = schedule.days;
        }
        await Synagogue.updateOne({ slug: req.params.slug }, { $set: update });
        invalidateBoardCache(req.params.slug);
        invalidateAdminSynagogueCache(req.params.slug);
        return res.json({ ok: true, slideshow: await fetchSlideshow(req.params.slug) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/slideshow/add', requireAdmin, requireAnyPermission('events', 'slideshow'), upload.single('image'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        if (!req.file) {
            return res.status(400).json({ ok: false, error: 'Image is required' });
        }
        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Synagogue not found' });
        }

        const previousUrls = ((synagogue.slideshow && synagogue.slideshow.images) || [])
            .map((slide) => slide && slide.url)
            .filter(Boolean);

        const optimizedFilename = storeUploadedImageOriginal(req.file.path);
        synagogue.slideshow = synagogue.slideshow || {};
        synagogue.slideshow.images = [{ url: optimizedFilename, text: '' }];
        synagogue.markModified('slideshow.images');
        await synagogue.save();

        deleteSlideshowImageFiles(previousUrls);

        invalidateBoardCache(req.params.slug);
        invalidateAdminSynagogueCache(req.params.slug);
        return res.json({ ok: true, slideshow: await fetchSlideshow(req.params.slug) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/slideshow/edit', requireAdmin, requireAnyPermission('events', 'slideshow'), upload.single('image'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { slideId, text } = req.body;
        const updateFields = {
            'slideshow.images.$.text': sanitizeRichText(text || ''),
        };

        if (req.file) {
            updateFields['slideshow.images.$.url'] = storeUploadedImageOriginal(req.file.path);
        }

        const slideIdStr = String(slideId || '').trim();
        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Synagogue not found' });
        }
        const slide = ((synagogue.slideshow && synagogue.slideshow.images) || [])
            .find((entry) => {
                if (!entry) return false;
                const candidates = [entry._id, entry.id].filter((value) => value != null && value !== '');
                return candidates.some((value) => String(value) === slideIdStr);
            });
        if (!slide) {
            return res.status(404).json({ ok: false, error: 'Slide not found' });
        }
        slide.text = updateFields['slideshow.images.$.text'];
        if (updateFields['slideshow.images.$.url']) {
            slide.url = updateFields['slideshow.images.$.url'];
        }
        synagogue.markModified('slideshow.images');
        await synagogue.save();
        invalidateBoardCache(req.params.slug);
        invalidateAdminSynagogueCache(req.params.slug);
        return res.json({ ok: true, slideshow: await fetchSlideshow(req.params.slug) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/slideshow/delete', requireAdmin, requireAnyPermission('events', 'slideshow'), parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { slideId } = req.body || {};
        const slideIdStr = String(slideId || '').trim();
        if (!slideIdStr) {
            return res.status(400).json({ ok: false, error: 'slideId is required' });
        }

        const synagogue = await Synagogue.findOne({ slug: req.params.slug });
        if (!synagogue) {
            return res.status(404).json({ ok: false, error: 'Synagogue not found' });
        }

        const images = (synagogue.slideshow && synagogue.slideshow.images) || [];
        
        // Handle index-based deletion for legacy slides (slide-0, slide-1, etc.)
        if (slideIdStr.startsWith('slide-')) {
            const index = parseInt(slideIdStr.substring(6), 10);
            if (Number.isFinite(index) && index >= 0 && index < images.length) {
                images.splice(index, 1);
                synagogue.slideshow.images = images;
                synagogue.markModified('slideshow.images');
                await synagogue.save();
                invalidateBoardCache(req.params.slug);
                invalidateAdminSynagogueCache(req.params.slug);
                return res.json({ ok: true, slideshow: await fetchSlideshow(req.params.slug) });
            }
        }
        
        // Handle ID-based deletion for slides with _id
        const nextImages = images.filter((slide) => {
            if (!slide) return true;
            const candidates = [slide._id, slide.id].filter((value) => value != null && value !== '');
            return !candidates.some((value) => String(value) === slideIdStr);
        });
        if (nextImages.length === images.length) {
            return res.status(404).json({ ok: false, error: 'Slide not found' });
        }

        synagogue.slideshow.images = nextImages;
        synagogue.markModified('slideshow.images');
        await synagogue.save();
        invalidateBoardCache(req.params.slug);
        invalidateAdminSynagogueCache(req.params.slug);
        return res.json({ ok: true, slideshow: await fetchSlideshow(req.params.slug) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

// Community events (special days & announcements)
router.get('/:slug/events', requireAdmin, requirePermission('events'), async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        const events = synagogue.communityEvents || [];
        const categorized = categorizeCommunityEvents(events);
        const upcomingHolidayNotice = await getUpcomingHolidayNotice(synagogue);
        renderAdmin(res, 'admin/events', {
            synagogue: enrichSynagogueForAdmin(synagogue),
            adminUser: req.adminUser,
            adminPermissions: req.adminPermissions,
            events: categorized,
            upcomingHolidayNotice,
            contentTab: ['prayers', 'messages', 'slideshow'].includes(req.query.tab) ? req.query.tab : 'prayers',
            prayersSaved: req.query.saved === 'prayers',
            prayerTimeRows: prayerTimeRowsForAdmin(synagogue),
            boardMode: normalizeBoardMode(synagogue.boardMode),
        });
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});

// 1.32.0 I39/I42: prayers & classes are edited on the "board content" page.
router.post('/:slug/prayer-times', requireAdmin, requireAnyPermission('events', 'settings'), parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { parsePrayerTimesFromBody } = require('../lib/board-mode');
        await Synagogue.updateOne({ slug: req.params.slug }, { $set: { prayerTimes: parsePrayerTimesFromBody(req.body || {}) } });
        invalidateAdminSynagogueCache(req.params.slug);
        res.redirect(`/admin/${req.params.slug}/events?tab=prayers&saved=prayers`);
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/events/add', requireAdmin, requirePermission('events'), parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const publishNow = req.body.publishNow === '1' || req.body.publishNow === 'true';
        const existingEvents = await fetchCommunityEvents(req.params.slug);
        const payload = buildCommunityEventPayload(req.body, { publishNow });
        payload.text = sanitizeRichText(payload.text);
        payload.sortOrder = nextCommunityEventSortOrder(existingEvents);

        if (!payload.title) {
            return res.status(400).json({ ok: false, error: 'Title is required' });
        }

        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $push: { communityEvents: payload } },
        );

        const events = await fetchCommunityEvents(req.params.slug);
        return res.json({ ok: true, events: categorizeCommunityEvents(events) });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

router.post('/:slug/events/edit', requireAdmin, requirePermission('events'), parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { eventId } = req.body;
        const publishNow = req.body.publishNow === '1' || req.body.publishNow === 'true';
        const payload = buildCommunityEventPayload(req.body, { publishNow });
        payload.text = sanitizeRichText(payload.text);

        if (!payload.title) {
            return res.status(400).json({ ok: false, error: 'Title is required' });
        }

        const updateSet = {
          'communityEvents.$.title': payload.title,
          'communityEvents.$.text': payload.text,
          'communityEvents.$.titles.ru': payload.titles.ru,
          'communityEvents.$.titles.en': payload.titles.en,
          'communityEvents.$.titles.he': payload.titles.he,
          'communityEvents.$.texts.ru': payload.texts.ru,
          'communityEvents.$.texts.en': payload.texts.en,
          'communityEvents.$.texts.he': payload.texts.he,
          'communityEvents.$.startAt': payload.startAt,
          'communityEvents.$.endAt': payload.endAt || null,
        };

        if (payload.eventDate) {
          updateSet['communityEvents.$.eventDate'] = payload.eventDate;
        }

        const updateDoc = { $set: updateSet };

        if (!payload.eventDate) {
          updateDoc.$unset = { 'communityEvents.$.eventDate': '' };
        }

        await Synagogue.updateOne(
            { slug: req.params.slug, 'communityEvents._id': eventId },
            updateDoc,
        );

        const events = await fetchCommunityEvents(req.params.slug);
        return res.json({ ok: true, events: categorizeCommunityEvents(events) });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

router.post('/:slug/events/publish-now', requireAdmin, requirePermission('events'), parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { eventId } = req.body;
        await Synagogue.updateOne(
            { slug: req.params.slug, 'communityEvents._id': eventId },
            { $set: { 'communityEvents.$.startAt': new Date() } },
        );

        const events = await fetchCommunityEvents(req.params.slug);
        return res.json({ ok: true, events: categorizeCommunityEvents(events) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/events/reorder', requireAdmin, requirePermission('events'), parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { eventId, direction } = req.body;
        if (!eventId || (direction !== 'up' && direction !== 'down')) {
            return res.status(400).json({ ok: false, error: 'Invalid reorder request' });
        }

        const events = await fetchCommunityEvents(req.params.slug);
        const { active } = categorizeCommunityEvents(events);
        const reorderedActive = reorderCommunityEvents(active, eventId, direction);

        const updates = reorderedActive.map((event, index) => Synagogue.updateOne(
            { slug: req.params.slug, 'communityEvents._id': event._id },
            { $set: { 'communityEvents.$.sortOrder': index } },
        ));
        await Promise.all(updates);

        const nextEvents = await fetchCommunityEvents(req.params.slug);
        return res.json({ ok: true, events: categorizeCommunityEvents(nextEvents) });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

router.post('/:slug/events/end-now', requireAdmin, requirePermission('events'), parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { eventId } = req.body;
        await Synagogue.updateOne(
            { slug: req.params.slug, 'communityEvents._id': eventId },
            { $set: { 'communityEvents.$.endAt': new Date() } },
        );

        const events = await fetchCommunityEvents(req.params.slug);
        return res.json({ ok: true, events: categorizeCommunityEvents(events) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.post('/:slug/events/delete', requireAdmin, requirePermission('events'), parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { eventId } = req.body;
        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $pull: { communityEvents: { _id: eventId } } },
        );

        const events = await fetchCommunityEvents(req.params.slug);
        return res.json({ ok: true, events: categorizeCommunityEvents(events) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: publicErrorMessage(err) });
    }
});

router.get('/:slug/users', requireAdmin, requireFullAdmin, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        const translator = getTranslator(synagogue.adminLanguage || 'ru');
        const currentUserId = req.adminUser ? String(req.adminUser._id) : '';
        const allUsers = serializeAdminUsers(synagogue.adminUsers);
        const currentSessionUser = currentUserId
            ? allUsers.find((user) => user.id === currentUserId) || null
            : null;
        const enriched = enrichSynagogueForAdmin(synagogue);
        const communityDisplayName = resolveCommunityDisplayName(
            enriched,
            currentSessionUser?.adminLanguage || enriched.adminLanguage,
        );
        const sessionAdminProfile = currentSessionUser
            ? {
                displayName: currentSessionUser.displayName,
                username: currentSessionUser.username,
                adminLanguage: currentSessionUser.adminLanguage,
                adminColorMode: currentSessionUser.adminColorMode,
                communityDisplayName,
            }
            : {
                displayName: communityDisplayName,
                username: synagogue.slug,
                adminLanguage: normalizeAdminLang(synagogue.adminLanguage),
                adminColorMode: resolveAdminColorMode(enriched),
                communityDisplayName,
            };
        renderAdmin(res, 'admin/users', {
            synagogue: enriched,
            adminUser: req.adminUser,
            adminPermissions: req.adminPermissions,
            adminUsers: allUsers.filter((user) => user.id !== currentUserId),
            currentSessionUser,
            sessionAdminProfile,
            canManageUsers: !req.session.adminUsername,
            permissionToggles: buildPermissionToggles({}, translator),
            settingsSectionToggles: buildSettingsSectionToggles({}, translator),
            saved: req.query.saved === '1',
            error: req.query.error || null,
        });
    } catch (err) {
        res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/users/add', requireAdmin, requireFullAdmin, parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const username = normalizeAdminUsername(req.body.username);
        const displayName = String(req.body.displayName || req.body.username || '').trim();
        if (!username) {
            return res.redirect(`/admin/${req.params.slug}/users?error=missing_username`);
        }
        if (!isValidAdminUsername(req.body.username)) {
            return res.redirect(`/admin/${req.params.slug}/users?error=invalid_username`);
        }

        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        const existing = findAdminUser(synagogue, username);
        if (existing) {
            return res.redirect(`/admin/${req.params.slug}/users?error=duplicate_username`);
        }

        const permissions = permissionsForStorage(req.body);
        const adminLanguage = normalizeAdminLang(req.body.adminLanguage);
        const colorMode = req.body.colorMode === 'light' ? 'light' : 'dark';
        const newPassword = String(req.body.password || '').trim();

        await Synagogue.updateOne({ slug: req.params.slug }, {
            $push: {
                adminUsers: {
                    username,
                    displayName: displayName || username,
                    passwordHash: newPassword ? await hashPassword(newPassword) : '',
                    permissions,
                    adminLanguage,
                    adminTheme: { colorMode },
                },
            },
        });

        return res.redirect(`/admin/${req.params.slug}/users?saved=1`);
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/users/edit', requireAdmin, requireFullAdmin, parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { userId } = req.body;
        const username = normalizeAdminUsername(req.body.username);
        const displayName = String(req.body.displayName || req.body.username || '').trim();
        if (!userId || !username) {
            return res.redirect(`/admin/${req.params.slug}/users?error=missing_fields`);
        }
        if (!isValidAdminUsername(req.body.username)) {
            return res.redirect(`/admin/${req.params.slug}/users?error=invalid_username`);
        }

        const synagogue = await loadAdminSynagogue(req.params.slug, 'settings');
        const duplicate = (synagogue.adminUsers || []).find(
            (user) => String(user._id) !== String(userId)
                && normalizeAdminUsername(user.username) === username,
        );
        if (duplicate) {
            return res.redirect(`/admin/${req.params.slug}/users?error=duplicate_username`);
        }

        const permissions = permissionsForStorage(req.body);
        const adminLanguage = normalizeAdminLang(req.body.adminLanguage);
        const colorMode = req.body.colorMode === 'light' ? 'light' : 'dark';

        const newPassword = String(req.body.password || '').trim();
        const passwordSet = {};
        if (newPassword) {
            passwordSet['adminUsers.$.passwordHash'] = await hashPassword(newPassword);
        } else if (req.body.clearPassword === '1') {
            passwordSet['adminUsers.$.passwordHash'] = '';
        }

        await Synagogue.updateOne(
            { slug: req.params.slug, 'adminUsers._id': userId },
            {
                $set: {
                    ...passwordSet,
                    'adminUsers.$.username': username,
                    'adminUsers.$.displayName': displayName || username,
                    'adminUsers.$.permissions': permissions,
                    'adminUsers.$.adminLanguage': adminLanguage,
                    'adminUsers.$.adminTheme.colorMode': colorMode,
                },
            },
        );

        return res.redirect(`/admin/${req.params.slug}/users?saved=1`);
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
});

router.post('/:slug/users/delete', requireAdmin, requireFullAdmin, parseFormBody, async (req, res) => {
    if (req.params.slug !== req.session.adminSlug) return res.status(403).send('Forbidden');
    try {
        const { userId } = req.body;
        if (!userId) {
            return res.redirect(`/admin/${req.params.slug}/users?error=missing_fields`);
        }

        await Synagogue.updateOne(
            { slug: req.params.slug },
            { $pull: { adminUsers: { _id: userId } } },
        );

        return res.redirect(`/admin/${req.params.slug}/users?saved=1`);
    } catch (err) {
        return res.status(500).send(publicErrorMessage(err));
    }
});

router.use((err, req, res, next) => {
    if (!err) {
        return next();
    }

    const error = normalizeUploadError(err, req);
    const status = error.userFacing
        ? (error.status || 400)
        : (error.status || error.statusCode || 500);
    const message = publicErrorMessage(error);

    if (error.userFacing || err instanceof multer.MulterError) {
        if (wantsJson(req)) {
            return res.status(status).json({ ok: false, error: message });
        }
        const slug = req.params.slug || req.session.adminSlug || '';
        return res.redirect(`/admin/${slug}/dashboard?error=upload`);
    }

    if (wantsJson(req)) {
        return res.status(status).json({ ok: false, error: message });
    }

    return res.status(status).send(message);
});

// 1.31.4 I32c: a bare /admin/<slug> (e.g. an old installed-app shortcut) goes to the right landing page.
router.get('/:slug', (req, res, next) => {
    if (!/^[a-z0-9-]+$/i.test(req.params.slug)) return next();
    return redirectAdminRoot(req, res);
});

module.exports = router;
