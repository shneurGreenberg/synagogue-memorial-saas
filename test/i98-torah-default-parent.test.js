const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { torahReadingName, torahNameWithDefaultParent, composePersonName } = require('../lib/person-name');
const { toPublicBoardPayload } = require('../lib/public-board');

const DEFAULTS = {
  he: { male: 'בן אברהם', female: 'בת שרה' },
  ru: { male: 'бен Авраам', female: 'бат Сара' },
  en: { male: 'ben Avraham', female: 'bat Sarah' },
};

function person({ gender, parentName = '', givenName = 'משה', name = '' }) {
  return {
    id: 1,
    surname: '',
    givenName,
    parentName,
    gender,
    name: name || givenName,
  };
}

describe('1.43.6 I98: Torah reading default parent', () => {
  for (const lang of ['he', 'ru', 'en']) {
    for (const gender of ['male', 'female']) {
      it(`${lang} ${gender} with no father or mother gets the localized default`, () => {
        const source = person({ gender, givenName: 'דוד' });
        const reading = torahReadingName(source, lang);
        assert.equal(torahNameWithDefaultParent(reading, source, lang), `דוד ${DEFAULTS[lang][gender]}`);
      });
    }
  }

  it('leaves a father name unchanged', () => {
    const source = person({ gender: 'male', givenName: 'יצחק', parentName: 'אברהם' });
    const reading = torahReadingName(source, 'he');
    assert.equal(reading, 'יצחק בן אברהם');
    assert.equal(torahNameWithDefaultParent(reading, source, 'he'), 'יצחק בן אברהם');
  });

  it('leaves a mother name unchanged', () => {
    const source = person({ gender: 'female', givenName: 'רחל', parentName: 'לאה' });
    const reading = torahReadingName(source, 'he');
    assert.equal(reading, 'רחל בת לאה');
    assert.equal(torahNameWithDefaultParent(reading, source, 'he'), 'רחל בת לאה');
  });

  it('leaves a stored ben/bat phrase unchanged in each language', () => {
    const ru = { name: 'Иван бен Александр', gender: 'male' };
    const en = { name: 'Sarah bat David', gender: 'female' };
    const he = { name: 'יצחק בן אברהם', gender: 'male' };
    assert.equal(torahNameWithDefaultParent(torahReadingName(ru, 'ru'), ru, 'ru'), 'Иван бен Александр');
    assert.equal(torahNameWithDefaultParent(torahReadingName(en, 'en'), en, 'en'), 'Sarah bat David');
    assert.equal(torahNameWithDefaultParent(torahReadingName(he, 'he'), he, 'he'), 'יצחק בן אברהם');
  });

  it('is display-only: stored composition and the public name stay without the default parent', () => {
    const source = person({ gender: 'female', givenName: 'רחל' });
    assert.equal(composePersonName(source, 'surname-first', 'he'), 'רחל');
    const payload = toPublicBoardPayload({
      slug: 'demo',
      language: 'he',
      people: [source],
    });
    assert.equal(payload.people[0].name, 'רחל');
    assert.equal(payload.people[0].torahName, 'רחל בת שרה');
    assert.equal(source.parentName, '');
    assert.equal(source.name, 'רחל');
  });

  it('uses the board language on the public Torah list for both genders', () => {
    const male = person({ gender: 'male', givenName: 'David' });
    const female = person({ gender: 'female', givenName: 'Sarah' });
    const payload = toPublicBoardPayload({
      slug: 'demo',
      language: 'en',
      people: [male, female],
    });
    assert.equal(payload.people[0].torahName, 'David ben Avraham');
    assert.equal(payload.people[1].torahName, 'Sarah bat Sarah');
    const ru = toPublicBoardPayload({
      slug: 'demo',
      language: 'ru',
      people: [
        person({ gender: 'male', givenName: 'Давид' }),
        person({ gender: 'female', givenName: 'Сара' }),
      ],
    });
    assert.equal(ru.people[0].torahName, 'Давид бен Авраам');
    assert.equal(ru.people[1].torahName, 'Сара бат Сара');
  });
});
