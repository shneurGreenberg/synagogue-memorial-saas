const Synagogue = require('../../models/Synagogue');

function corruptSynagogueData(overrides = {}) {
  return {
    name: 'Corrupt Fixture',
    slug: 'corrupt-fixture',
    adminUsers: [{ displayName: 'legacy-without-username' }],
    people: [{
      id: 1,
      name: 'Legacy Person',
      gender: 'not-a-gender',
      contacts: [{ name: 'Relative', gender: 'not-a-gender', platform: 'not-a-platform' }],
    }],
    prayerTimes: [{ label: 'Shacharit', time: '08:00', kind: 'not-a-kind' }],
    theme: {
      tileOpacity: 250,
      goldStyle: 'not-a-style',
      logoBackground: 'not-a-background',
    },
    publicSubmission: {
      enabled: false,
    },
    slideshow: {
      enabled: true,
      displayMode: 'rotate',
      interval: 10,
      mainDuration: 30,
      images: [{ url: 'old.jpg', text: '' }],
    },
    communityEvents: [],
    ...overrides,
  };
}

function corruptHydratedSynagogue(overrides) {
  return Synagogue.hydrate(corruptSynagogueData(overrides));
}

module.exports = {
  corruptSynagogueData,
  corruptHydratedSynagogue,
};
