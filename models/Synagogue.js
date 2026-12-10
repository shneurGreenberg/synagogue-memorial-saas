const mongoose = require('mongoose');

const PersonContactSchema = new mongoose.Schema({
  name: { type: String, default: '' },
  phone: { type: String, default: '' },
  email: { type: String, default: '' },
  gender: { type: String, enum: ['male', 'female', ''], default: '' },
  platform: {
    type: String,
    enum: ['', 'whatsapp', 'telegram', 'max', 'sms', 'email'],
    default: '',
  },
}, { _id: false });

const ContactDirectoryEntrySchema = new mongoose.Schema({
  id: { type: String, default: '' },
  name: { type: String, default: '' },
  phone: { type: String, default: '' },
  email: { type: String, default: '' },
}, { _id: false });

const PersonAddRequestSchema = new mongoose.Schema({
  id: { type: String, default: '' },
  status: { type: String, enum: ['pending', 'dismissed'], default: 'pending' },
  createdAt: { type: Date, default: Date.now },
  submitter: { type: PersonContactSchema, default: () => ({}) },
  relation: { type: String, default: '' },
  relationKey: { type: String, default: '' },
  relationOther: { type: String, default: '' },
  deceasedName: { type: String, default: '' },
  // 1.40.0 I88: the public form asks for the surname and the first name separately.
  deceasedSurname: { type: String, default: '' },
  // 1.41.0: the given name is only the given-name words; the parent has its own field + marker.
  deceasedGivenName: { type: String, default: '' },
  deceasedParentName: { type: String, default: '' },
  // 'ben' | 'bat' ('' = not chosen yet, the gender decides).
  deceasedParentRelation: { type: String, enum: ['ben', 'bat', ''], default: '' },
  // Legacy name of deceasedParentName (kept so old requests keep working).
  deceasedFatherName: { type: String, default: '' },
  deceasedGender: { type: String, enum: ['male', 'female', ''], default: '' },
  deceasedNotes: { type: String, default: '' },
  dataConsent: { type: Boolean, default: false },
  consentAt: { type: Date },
  diedAfterSunset: { type: Boolean, default: false },
  photo: { type: String, default: '' },
  photoCrop: {
    x: { type: Number, default: 50 },
    y: { type: Number, default: 50 },
    zoom: { type: Number, default: 1 },
  },
  gregorianDateOfDeath: {
    month: { type: Number, default: undefined },
    date: { type: Number, default: undefined },
    year: { type: Number, default: undefined },
  },
}, { _id: false });

const PersonSchema = new mongoose.Schema({
  id: Number,
  // Full composed display name (kept for every existing consumer).
  name: String,
  // 1.40.0 I88: separate surname and given name.
  // 1.41.0: givenName is ONLY the given-name words («Иван»); the parent name is stored apart
  // (parentName) with its marker (parentRelation = 'ben' | 'bat'). Legacy rows whose givenName still
  // contains a בן/בת marker keep working: lib/person-name.js leaves them as they are.
  // All '' means the person was never split.
  surname: { type: String, default: '' },
  givenName: { type: String, default: '' },
  parentName: { type: String, default: '' },
  parentRelation: { type: String, enum: ['ben', 'bat', ''], default: '' },
  gregorianDateOfDeath: {
    month: { type: Number, default: undefined },
    date: { type: Number, default: undefined },
    year: { type: Number, default: undefined },
  },
  photo: String,
  photoCrop: {
    x: { type: Number, default: 50 },
    y: { type: Number, default: 50 },
    zoom: { type: Number, default: 1 },
  },
  title: String,
  text: String,
  contact: { type: PersonContactSchema, default: () => ({}) },
  contacts: { type: [PersonContactSchema], default: undefined },
  hebrewDateOfDeath: {
    month: { type: Number, default: undefined },
    date: { type: Number, default: undefined },
    year: { type: Number, default: undefined },
  },
  diedAfterSunset: { type: Boolean, default: false },
  // 1.31.3: how the admin entered the date ('hebrew' = picked a Hebrew date, no sunset question).
  deathDateMode: { type: String, enum: ['gregorian', 'hebrew', ''], default: '' },
  gender: { type: String, enum: ['male', 'female', 'unknown', ''], default: '' },
  internalNotes: { type: String, default: '' },
  // 1.29: always shown on the board (e.g. donors), optional end date.
  permanent: { type: Boolean, default: false },
  permanentUntil: { type: Date, default: null },
});

const DailyCiteSchema = new mongoose.Schema({
  hebrewDate: {
    month: Number,
    date: Number
  },
  text: String
});

const AdminUserSchema = new mongoose.Schema({
  username: { type: String, required: true },
  displayName: { type: String, default: '' },
  // Optional personal login code (bcrypt). When empty the user logs in with the community password.
  passwordHash: { type: String, default: '' },
  permissions: {
    people: { type: Boolean, default: true },
    peopleImport: { type: Boolean, default: false },
    contactDirectory: { type: Boolean, default: false },
    slideshow: { type: Boolean, default: false },
    events: { type: Boolean, default: false },
    settings: { type: Boolean, default: false },
    settingsPreview: { type: Boolean, default: false },
    settingsAppearance: { type: Boolean, default: false },
    settingsBranding: { type: Boolean, default: false },
    settingsFeatures: { type: Boolean, default: false },
    settingsLanguages: { type: Boolean, default: false },
    settingsAdminPanel: { type: Boolean, default: false },
    settingsSavedViews: { type: Boolean, default: false },
  },
  adminLanguage: { type: String, default: 'ru' },
  adminTheme: {
    colorMode: { type: String, enum: ['dark', 'light'], default: 'dark' },
  },
});

const CommunityEventSchema = new mongoose.Schema({
  title: { type: String, required: true },
  text: { type: String, default: '' },
  titles: {
    ru: { type: String, default: '' },
    en: { type: String, default: '' },
    he: { type: String, default: '' },
  },
  texts: {
    ru: { type: String, default: '' },
    en: { type: String, default: '' },
    he: { type: String, default: '' },
  },
  eventDate: {
    month: Number,
    date: Number,
    year: Number,
  },
  startAt: { type: Date, default: Date.now },
  endAt: Date,
  sortOrder: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

const SavedViewSchema = new mongoose.Schema({
  id: { type: String, default: '' },
  name: { type: String, default: '' },
  savedAt: { type: Date, default: Date.now },
  screenshot: String,
  snapshot: {
    titles: {
      ru: String,
      en: String,
      he: String,
    },
    language: String,
    theme: {
      primaryColor: String,
      textColor: String,
      accentColor: String,
      clockColor: String,
      shabbatColor: String,
      unifiedColors: Boolean,
      goldPrimary: Boolean,
      goldText: Boolean,
      goldClock: Boolean,
      goldStyle: String,
      tileColor: String,
      tileOpacity: Number,
      panelBorderColor: String,
      panelBorderOpacity: Number,
      panelBorderRadius: Number,
      panelBorderWidth: Number,
      tileBorderColor: String,
      tileBorderOpacity: Number,
      tileBorderRadius: Number,
      tileBorderWidth: Number,
      fontScales: {
        tileTitle: Number,
        tileDate: Number,
        clock: Number,
        boardHeader: Number,
        boardSubtitle: Number,
        sidebar: Number,
        prayers: Number,
        dailyStudy: Number,
        hayomYom: Number,
        prayerOverlay: Number,
        torahNames: Number,
        weather: Number,
        shabbat: Number,
        candle: Number,
      },
      boardSubtitleColor: String,
      boardSubtitleFont: String,
      boardSubtitleWeight: String,
      fontScaleBaselines: {
        tileTitle: Number,
        tileDate: Number,
        clock: Number,
        boardHeader: Number,
        boardSubtitle: Number,
        sidebar: Number,
        prayers: Number,
        dailyStudy: Number,
        hayomYom: Number,
        prayerOverlay: Number,
        torahNames: Number,
        weather: Number,
        shabbat: Number,
        candle: Number,
      },
      logo: String,
      logoBorderRadius: Number,
      logoBackground: String,
      backgroundImage: String,
      tilesBackground: String,
      // 1.31.4 I33: saved designs also keep the middle background ('' = none).
      middleBackground: String,
      candlePalette: String,
    },
    memorialQrPanel: {
      titles: {
        ru: String,
        en: String,
        he: String,
      },
      texts: {
        ru: String,
        en: String,
        he: String,
      },
      donationTitles: {
        ru: String,
        en: String,
        he: String,
      },
      donationTexts: {
        ru: String,
        en: String,
        he: String,
      },
      titleScale: Number,
      textScale: Number,
      qrScale: Number,
      titleScaleBaseline: Number,
      textScaleBaseline: Number,
      qrScaleBaseline: Number,
    },
    boardFeatures: {
      sidebarNames: Boolean,
      dailyChumash: Boolean,
      dailyTehillim: Boolean,
      dailyTanya: Boolean,
      dailyRambam: Boolean,
      hayomYom: Boolean,
      upcomingHolidays: Boolean,
      chabadDates: Boolean,
      communityEvents: Boolean,
      kelMaleRachamim: Boolean,
      izkor: Boolean,
      weather: Boolean,
      officialLogo: Boolean,
    },
    shabbatTimesEnabled: Boolean,
    publicSubmission: {
      enabled: Boolean,
      donationUrl: String,
      donationQrImage: String,
      registrationQrImage: String,
      showDonationQr: Boolean,
      showRegistrationQr: Boolean,
    },
  },
}, { _id: true, id: false });

const SynagogueSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true },
  name: String,
  adminPassword: { type: String, select: false }, // Store hashed password here ideally
  title: String,
  boardTitleText: { type: String, default: '' },
  boardSubtitle: {
    enabled: { type: Boolean, default: false },
    text: { type: String, default: '' },
  },
  titles: {
    ru: { type: String, default: '' },
    en: { type: String, default: '' },
    he: { type: String, default: '' },
  },
  weeklyChapterEnabled: { type: Boolean, default: false },
  shabbatTimesEnabled: { type: Boolean, default: false },
  boardHideSearchAndPager: { type: Boolean, default: false },
  boardFeatures: {
    sidebarNames: { type: Boolean, default: true },
    dailyChumash: { type: Boolean, default: true },
    dailyTehillim: { type: Boolean, default: false },
    dailyTanya: { type: Boolean, default: true },
    dailyRambam: { type: Boolean, default: true },
    hayomYom: { type: Boolean, default: false },
    upcomingHolidays: { type: Boolean, default: true },
    chabadDates: { type: Boolean, default: true },
    communityEvents: { type: Boolean, default: true },
    kelMaleRachamim: { type: Boolean, default: true },
    izkor: { type: Boolean, default: true },
    weather: { type: Boolean, default: false },
    officialLogo: { type: Boolean, default: true },
  },
  publicSubmission: {
    enabled: { type: Boolean, default: false },
    donationUrl: { type: String, default: '' },
    donationQrImage: { type: String, default: '' },
    donationQrEncodedUrl: { type: String, default: '' },
    registrationQrImage: { type: String, default: '' },
    registrationQrEncodedUrl: { type: String, default: '' },
    showDonationQr: { type: Boolean, default: true },
    showRegistrationQr: { type: Boolean, default: true },
  },
  yahrzeitReminders: {
    enabled: { type: Boolean, default: false },
    includeHebrewYahrzeit: { type: Boolean, default: true },
    notifyEmail: { type: String, default: '' },
    lastNotifiedDate: { type: String, default: '' },
  },
  activeSavedViewId: { type: String, default: '' },
  memorialQrPanel: {
    titles: {
      ru: { type: String, default: '' },
      en: { type: String, default: '' },
      he: { type: String, default: '' },
    },
    texts: {
      ru: { type: String, default: '' },
      en: { type: String, default: '' },
      he: { type: String, default: '' },
    },
    donationTitles: {
      ru: { type: String, default: '' },
      en: { type: String, default: '' },
      he: { type: String, default: '' },
    },
    donationTexts: {
      ru: { type: String, default: '' },
      en: { type: String, default: '' },
      he: { type: String, default: '' },
    },
    titleText: { type: String, default: '' },
    textText: { type: String, default: '' },
    donationTitleText: { type: String, default: '' },
    donationTextText: { type: String, default: '' },
    titleScale: { type: Number, default: 100 },
    textScale: { type: Number, default: 100 },
    qrScale: { type: Number, default: 140 },
    titleScaleBaseline: { type: Number, default: 100 },
    textScaleBaseline: { type: Number, default: 100 },
    qrScaleBaseline: { type: Number, default: 100 },
  },
  savedViews: [SavedViewSchema],
  dailyCites: [DailyCiteSchema],
  communityEvents: [CommunityEventSchema],
  people: [PersonSchema],
  personAddRequests: { type: [PersonAddRequestSchema], default: [] },
  contactDirectory: { type: [ContactDirectoryEntrySchema], default: [] },
  // 1.31.0 I23: { he: { regular, missed }, ru: {...}, en: {...} } gender-neutral templates.
  yahrzeitMessageTemplates: { type: mongoose.Schema.Types.Mixed, default: {} },
  adminUsers: [AdminUserSchema],
  adminTheme: {
    colorMode: { type: String, enum: ['dark', 'light'], default: 'dark' },
  },
  theme: {
    primaryColor: { type: String, default: '#cfaf1f' },
    textColor: { type: String, default: '#f0f0f0' },
    accentColor: { type: String, default: '#ffd54f' },
    // 1.30.0 I12/I15: own colors for the clock+date and the Shabbat times ('' = legacy look)
    clockColor: { type: String, default: '' },
    shabbatColor: { type: String, default: '' },
    // 1.37.0 I74: «שמור על צבעים אחידים» + metallic gold per main color (all off = previous look)
    unifiedColors: { type: Boolean, default: false },
    goldPrimary: { type: Boolean, default: false },
    goldText: { type: Boolean, default: false },
    goldClock: { type: Boolean, default: false },
    // 1.38.0 I84: subtle | shiny | matte | solid
    goldStyle: { type: String, default: 'subtle', enum: ['subtle', 'shiny', 'matte', 'solid'] },
    tileColor: { type: String, default: '#b89a22' },
    tileOpacity: { type: Number, default: 100, min: 0, max: 100 },
    panelBorderColor: { type: String, default: '#604f2f' },
    panelBorderOpacity: { type: Number, default: 100, min: 0, max: 100 },
    panelBorderRadius: { type: Number, default: 0, min: 0, max: 48 },
    panelBorderWidth: { type: Number, default: 7, min: 0, max: 48 },
    tileBorderColor: { type: String, default: '#60500e' },
    tileBorderOpacity: { type: Number, default: 100, min: 0, max: 100 },
    tileBorderRadius: { type: Number, default: 12, min: 0, max: 48 },
    tileBorderWidth: { type: Number, default: 1, min: 0, max: 48 },
    fontScales: {
      tileTitle: { type: Number, default: 100 },
      tileDate: { type: Number, default: 100 },
      clock: { type: Number, default: 100 },
      boardHeader: { type: Number, default: 100 },
      boardSubtitle: { type: Number, default: 100 },
      sidebar: { type: Number, default: 100 },
      prayers: { type: Number, default: 100 },
      dailyStudy: { type: Number, default: 100 },
      hayomYom: { type: Number, default: 100 },
      prayerOverlay: { type: Number, default: 100 },
      torahNames: { type: Number, default: 100 },
      weather: { type: Number, default: 100 },
      shabbat: { type: Number, default: 100 },
      candle: { type: Number, default: 75 },
    },
    fontScaleBaselines: {
      tileTitle: { type: Number, default: 100 },
      tileDate: { type: Number, default: 100 },
      clock: { type: Number, default: 100 },
      boardHeader: { type: Number, default: 100 },
      boardSubtitle: { type: Number, default: 100 },
      sidebar: { type: Number, default: 100 },
      prayers: { type: Number, default: 100 },
      dailyStudy: { type: Number, default: 100 },
      hayomYom: { type: Number, default: 100 },
      prayerOverlay: { type: Number, default: 100 },
      torahNames: { type: Number, default: 100 },
      weather: { type: Number, default: 100 },
      shabbat: { type: Number, default: 100 },
      candle: { type: Number, default: 100 },
    },
    boardSubtitleColor: { type: String, default: '' },
    boardSubtitleFont: { type: String, default: '' },
    boardSubtitleWeight: { type: String, default: '400' },
    backgroundImage: String,
    tilesBackground: String,
    // 1.31.3 I30: optional background for the middle panel only ('' = same as tilesBackground).
    middleBackground: { type: String, default: '' },
    logo: String,
    logoBorderRadius: { type: Number, default: 100, min: 0, max: 100 },
    logoBackground: { type: String, enum: ['', 'white', 'black'], default: '' },
    boardFont: { type: String, default: 'georgia' },
    candlePalette: { type: String, default: 'classic' },
  },
  location: {
    lat: { type: Number, default: 54.9833 },
    long: { type: Number, default: 82.8964 },
    city: { type: String, default: 'Novosibirsk' },
    timezone: { type: String, default: 'Asia/Novosibirsk' }
  },
  language: { type: String, default: 'ru' },
  publicLinkRegion: { type: String, enum: ['auto', 'ru', 'intl'], default: 'auto' },
  // 1.29: 'memorial' (classic) or 'combined' (top: names, bottom: synagogue info).
  hebrewDatesOnly: { type: Boolean, default: false },
  // 1.40.0 I88: how a split deceased name is composed ('surname-first' | 'given-first').
  // '' = unknown, the stored `name` is used as-is.
  nameOrder: {
    type: String,
    enum: ['surname-first', 'given-first', ''],
    default: '',
  },
  // 1.30.0 I10: unset = derived from hebrewDatesOnly (see lib/board-date-settings.js)
  boardCalendar: { type: String, enum: ['hebrew', 'gregorian', null], default: undefined },
  dateDisplay: { type: String, enum: ['both', 'hebrew', 'gregorian', null], default: undefined },
  boardMode: { type: String, enum: ['memorial', 'combined'], default: 'memorial' },
  // 1.29.5 I2: text size (%) of the combined board's bottom half.
  combinedInfoScale: { type: Number, default: 100 },
  // 1.35.0 I59: separate scales; legacy combinedInfoScale is the shared default for both.
  combinedZmanimScale: { type: Number, default: undefined },
  combinedPrayersScale: { type: Number, default: undefined },
  combinedAnnouncementScale: { type: Number, default: 100 },
  prayerTimes: { type: [{ _id: false, label: { type: String, default: '' }, time: { type: String, default: '' }, kind: { type: String, enum: ['prayer', 'class', 'heading'], default: 'prayer' } }], default: [] },
  // 1.32.0 I38: custom headings for the combined board boxes (empty = default text per language)
  boardSectionTitles: {
    announcements: { type: String, default: '' },
    prayers: { type: String, default: '' },
    // 1.34.0 I46: the classes part of the prayer box has its own editable heading.
    classes: { type: String, default: '' },
    zmanim: { type: String, default: '' },
  },
  adminLanguage: { type: String, default: 'ru' }, // Separate language for admin panel
  reloadTimeout: { type: Number, default: 43200000 }, // 12 hours
  publishedVersion: { type: Number, default: 1 },
  publishedAt: { type: Date, default: null },
  lastRefreshedCodeVersion: { type: String, default: null },
  weeklyKaddishReminderEnabled: { type: Boolean, default: false },
  weeklyKaddishWhatsapp: { type: String, default: '' },
  weeklyKaddishConfirmation: {
    weekKey: { type: String, default: '' },
    confirmedBy: { type: String, default: '' },
    confirmedAt: { type: Date, default: null },
  },
  adminYahrzeitTodayCache: {
    dayKey: { type: String, default: '' },
    peopleRevision: { type: String, default: '' },
    includeHebrewYahrzeit: { type: Boolean, default: true },
    count: { type: Number, default: 0 },
    computedAt: { type: Date, default: null },
  },
  adminWeeklyKaddishCache: {
    weekKey: { type: String, default: '' },
    peopleRevision: { type: String, default: '' },
    includeHebrewYahrzeit: { type: Boolean, default: true },
    weekStartKey: { type: String, default: '' },
    weekEndKey: { type: String, default: '' },
    missingCount: { type: Number, default: 0 },
    entries: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    computedAt: { type: Date, default: null },
  },
  boardClients: {
    type: [{
      screenId: String,
      client: String,
      label: String,
      publishedVersion: Number,
      lastSeenAt: Date,
    }],
    default: [],
  },
  slideshow: {
    enabled: { type: Boolean, default: false },
    displayMode: { type: String, enum: ['rotate', 'showNow'], default: 'rotate' },
    interval: { type: Number, default: 10 }, // seconds for each slide
    mainDuration: { type: Number, default: 30 }, // seconds for main view
    // 1.34.0 I52: optional alarm-clock window. Empty schedule = always show when enabled.
    schedule: {
      from: { type: String, default: '' },
      to: { type: String, default: '' },
      days: {
        type: [{
          _id: false,
          day: { type: Number, default: 0, min: 0, max: 6 },
          start: { type: String, default: '' },
          end: { type: String, default: '' },
        }],
        default: [],
      },
    },
    images: [{
      url: String,
      text: String
    }]
  },
  // 1.34.0 I53: phone push notifications for upcoming yahrzeits (admin PWA installs).
  pushSubscriptions: {
    type: [{
      endpoint: { type: String, default: '' },
      keys: {
        p256dh: { type: String, default: '' },
        auth: { type: String, default: '' },
      },
      createdAt: { type: Date, default: Date.now },
      lastSeenAt: { type: Date, default: Date.now },
      userAgent: { type: String, default: '' },
    }],
    default: [],
  },
  yahrzeitPush: {
    enabled: { type: Boolean, default: false },
    daysBefore: { type: Number, default: 3, min: 0, max: 60 },
    lastNotifiedDate: { type: String, default: '' },
  },
  presentationOverlay: {
    enabled: { type: Boolean, default: false },
    image: { type: String, default: '' },
    intervalMs: { type: Number, default: 180000 }, // every 3 minutes
    durationMs: { type: Number, default: 10000 }, // show 10 seconds
  },
  provisioning: {
    contactFiles: [{
      originalName: String,
      storedName: String,
      mimeType: String,
      size: Number,
    }],
    donationQrImage: { type: String, default: '' },
    notes: { type: String, default: '' },
    skippedSteps: [String],
    createdAt: Date,
  },
}, {
  // Existing documents validate only paths this save changed, so unrelated legacy
  // data cannot reject an update. New documents still validate in full.
  validateModifiedOnly: true,
});

[
  PersonContactSchema,
  ContactDirectoryEntrySchema,
  PersonAddRequestSchema,
  PersonSchema,
  DailyCiteSchema,
  CommunityEventSchema,
  SavedViewSchema,
].forEach((schema) => {
  schema.set('validateModifiedOnly', true);
});

SynagogueSchema.pre('save', function normalizeSavedViewsBeforeSave(next) {
  try {
    const { normalizeSavedViews } = require('../lib/saved-views');
    this.set('savedViews', normalizeSavedViews(this.savedViews));
    return next();
  } catch (err) {
    return next(err);
  }
});

module.exports = mongoose.model('Synagogue', SynagogueSchema);
