const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const babel = require('@babel/core');
const { scaleTextElement } = require('../components/designTextScale.cjs');
const { getScaledElementFrame } = require('../components/designElementLayout.cjs');

const templatePath = path.join(__dirname, 'index.js');
const compiledTemplates = babel.transformFileSync(templatePath, {
  plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
}).code;
const templateModule = new Module(templatePath, module);
templateModule.filename = templatePath;
templateModule.paths = Module._nodeModulePaths(__dirname);
templateModule._compile(compiledTemplates, templatePath);

const { APPS, TEMPLATE_BADGES, TEMPLATES, createFromTemplate, templatesFor } = templateModule.exports;
const validBadgeTypes = Object.keys(TEMPLATE_BADGES);
const expectedCounts = { resume: 150, card: 150, invite: 150 };
const expectedDistribution = { free: 141, mostUsed: 3, inTrend: 3, hot: 2, soonToBePremium: 1 };

test('gallery and editor share the same scaled element coordinate frame', () => {
  const shape = { type: 'shape', x: 120, y: 80, w: 42, h: 7, opacity: 1, rotation: -35 };
  const text = { ...shape, type: 'text', x: 120, y: 80, w: 42, h: 7, fontSize: 14, lineHeight: 16 };

  for (const element of [shape, text]) {
    const frame = getScaledElementFrame(element, 0.625);
    assert.equal(frame.left, 75);
    assert.equal(frame.top, 50);
    assert.equal(frame.width, 26.25);
    assert.equal(frame.height, 4.375);
    assert.deepEqual(frame.transform, [{ rotate: '-35deg' }]);
    assert.equal(frame.transformOrigin, 'center');
  }

  const scaledText = scaleTextElement(text, 0.625);
  assert.equal(scaledText.x, 75);
  assert.equal(scaledText.y, 50);
  assert.equal(scaledText.w, 26.25);
  assert.equal(scaledText.h, 4.375);
});

test('every template has exactly one valid badge and remains free', () => {
  assert.equal(TEMPLATES.length, 450);
  assert.equal(new Set(TEMPLATES.map((template) => template.id)).size, TEMPLATES.length);
  assert.equal(new Set(TEMPLATES.map((template) => template.name)).size, TEMPLATES.length);

  for (const template of TEMPLATES) {
    assert.ok(validBadgeTypes.includes(template.badge?.type), `${template.id} has one valid badge type`);
    assert.equal(template.tier, 'free', `${template.id} remains available to free users`);
    assert.deepEqual(Object.keys(template.badge).sort(), [
      'backgroundColor',
      'borderColor',
      'color',
      'label',
      'type',
    ]);
  }
});

test('scaled text keeps its font, line height, and box metrics in the same coordinate system', () => {
  const text = {
    type: 'text',
    x: 20,
    y: 30,
    w: 240,
    h: 48,
    fontSize: 16,
    lineHeight: 20,
    text: 'Two line example',
  };

  assert.deepEqual(scaleTextElement(text, 0.5), {
    ...text,
    x: 10,
    y: 15,
    w: 120,
    h: 24,
    fontSize: 8,
    lineHeight: 10,
  });
  assert.equal(scaleTextElement({ ...text, lineHeight: undefined }, 0.5).lineHeight, undefined);
});

test('luxury business card uses an editorial split layout with a prominent name', () => {
  const design = createFromTemplate('card-2-1');
  const name = design.elements.find((element) => element.type === 'text' && element.text === 'Your Name');
  assert.ok(name);
  assert.equal(name.x, 22);
  assert.equal(name.align, 'left');
  assert.equal(name.fontFamily, 'Serif');
  assert.ok(design.elements.filter((element) => element.type === 'image').length >= 2,
    'profile and company logo have separate editable image placeholders');
});

test('each module has 150 distinct editable designs with working template references', () => {
  for (const app of APPS) {
    const templates = templatesFor(app.key);
    const visualDesigns = new Set();
    const expandedLayouts = new Set();
    const businessCardLayouts = new Set();
    assert.equal(templates.length, expectedCounts[app.key], `${app.key} template count`);

    for (const template of templates) {
      const design = createFromTemplate(template.id);
      assert.equal(design.appType, app.key, `${template.id} opens in the correct module`);
      assert.equal(design.templateId, template.id);
      assert.ok(design.elements.length > 0, `${template.id} has editable elements`);
      assert.equal(new Set(design.elements.map((element) => element.id)).size, design.elements.length, `${template.id} element IDs are unique`);
      assert.ok(design.elements.every((element) => ['text', 'shape', 'image'].includes(element.type)), `${template.id} uses supported editor elements`);
      assert.ok(design.elements
        .filter((element) => element.type === 'text')
        .every((element) => element.x >= 0
          && element.y >= 0
          && element.w > 0
          && element.h > 0
          && element.x + element.w <= design.width
          && element.y + element.h <= design.height), `${template.id} keeps text within its canvas`);

      const fingerprint = JSON.stringify({
        background: design.background,
        width: design.width,
        height: design.height,
        elements: design.elements.map(({ id, sectionId, ...element }) => element),
      });
      assert.ok(!visualDesigns.has(fingerprint), `${template.id} has a distinct rendered design`);
      visualDesigns.add(fingerprint);

      if (app.key === 'card') {
        const layout = JSON.stringify({
          width: design.width,
          height: design.height,
          elements: design.elements.map(({
            id, sectionId, text, color, bg, borderColor, uri, ...element
          }) => element),
        });
        assert.ok(!businessCardLayouts.has(layout), `${template.id} has a distinct composition`);
        businessCardLayouts.add(layout);
      }

      if (template.id.includes('-expanded-')) {
        const layout = JSON.stringify(design.elements.map(({
          id, sectionId, text, color, bg, borderColor, ...element
        }) => element));
        assert.ok(!expandedLayouts.has(layout), `${template.id} has a distinct layout`);
        expandedLayouts.add(layout);
      }
    }
    assert.equal(visualDesigns.size, 150, `${app.key} rendered designs are unique`);
    assert.equal(expandedLayouts.size, 130, `${app.key} expanded layouts are unique`);
    if (app.key === 'card') assert.equal(businessCardLayouts.size, 150, 'all card compositions differ beyond colors and copy');
  }
});

test('each app category has a balanced distribution of all five badge types', () => {
  assert.equal(APPS.length, 3);

  for (const app of APPS) {
    const templates = templatesFor(app.key);
    assert.equal(templates.length, expectedCounts[app.key], `${app.key} template count`);
    const distribution = Object.fromEntries(validBadgeTypes.map((type) => [
      type,
      templates.filter((template) => template.badge.type === type).length,
    ]));
    assert.deepEqual(distribution, expectedDistribution, `${app.key} badge distribution`);
  }
});

test('template badges do not change saved template identity or tier', () => {
  for (const template of TEMPLATES) {
    const design = createFromTemplate(template.id);
    assert.equal(design.templateId, template.id);
    assert.equal(design.templateTier, 'free');
    assert.equal(design.name, template.name);
  }
});

test('all 150 business card templates keep every element inside the card canvas', () => {
  const cards = templatesFor('card');
  const compositions = new Set();
  const expectedContent = [
    'Your Name',
    'Designation',
    'Company Name',
    '+92 300 0000000',
    'you@company.com',
    'www.company.com',
    'City, Country',
    '@yourhandle',
  ];
  assert.equal(cards.length, 150);

  for (const template of cards) {
    const design = createFromTemplate(template.id);
    assert.ok(design.width > 0 && design.height > 0, `${template.id} has a valid aspect ratio`);

    for (const element of design.elements) {
      assert.ok(element.x >= 0, `${template.id} element ${element.id} starts inside the canvas`);
      assert.ok(element.y >= 0, `${template.id} element ${element.id} starts inside the canvas`);
      assert.ok(element.w > 0 && element.h > 0, `${template.id} element ${element.id} has a valid size`);
      assert.ok(element.x + element.w <= design.width + 0.01,
        `${template.id} element ${element.id} extends beyond the right boundary`);
      assert.ok(element.y + element.h <= design.height + 0.01,
        `${template.id} element ${element.id} extends beyond the bottom boundary`);

      if (element.type === 'text') {
        assert.equal(element.autoFit, true, `${template.id} text element ${element.id} uses automatic fitting`);
        assert.ok(element.fontSize >= 6, `${template.id} text remains readable`);
        assert.ok(element.minimumFontScale >= 0.7 && element.minimumFontScale <= 1,
          `${template.id} text has a bounded minimum font scale`);
      }
    }

    const textElements = design.elements.filter((element) => element.type === 'text');
    for (const value of expectedContent) {
      assert.ok(textElements.some((element) => element.text.includes(value)),
        `${template.id} includes ${value}`);
    }

    for (let leftIndex = 0; leftIndex < textElements.length; leftIndex += 1) {
      const left = textElements[leftIndex];
      for (let rightIndex = leftIndex + 1; rightIndex < textElements.length; rightIndex += 1) {
        const right = textElements[rightIndex];
        const overlapWidth = Math.min(left.x + left.w, right.x + right.w) - Math.max(left.x, right.x);
        const overlapHeight = Math.min(left.y + left.h, right.y + right.h) - Math.max(left.y, right.y);
        assert.ok(overlapWidth <= 1 || overlapHeight <= 1,
          `${template.id} text elements ${left.id} and ${right.id} overlap`);
      }
    }

    const intersects = (left, right) => (
      Math.min(left.x + left.w, right.x + right.w) - Math.max(left.x, right.x) > 1
      && Math.min(left.y + left.h, right.y + right.h) - Math.max(left.y, right.y) > 1
    );
    for (const image of design.elements.filter((element) => element.type === 'image')) {
      for (const text of textElements) {
        assert.equal(intersects(image, text), false,
          `${template.id} text ${text.text} does not cover its image placeholder`);
      }
    }
    for (const shape of design.elements.filter((element) => (
      element.type === 'shape'
      && !element.borderWidth
      && ((element.h <= 3 && element.w > 12) || (element.w <= 3 && element.h > 12))
    ))) {
      for (const text of textElements) {
        assert.equal(intersects(shape, text), false,
          `${template.id} text ${text.text} does not cross a decorative rule`);
      }
    }

    const quantize = (value) => Math.round(value / 10);
    const composition = JSON.stringify({
      width: design.width,
      height: design.height,
      elements: design.elements
        .filter((element) => element.type === 'text'
          || element.type === 'image'
          || (element.type === 'shape'
            && (element.borderWidth || element.w * element.h >= design.width * design.height * 0.015)))
        .map((element) => [
          element.type,
          quantize(element.x),
          quantize(element.y),
          quantize(element.w),
          quantize(element.h),
          element.type === 'text' ? element.align : '',
        ]),
    });
    assert.equal(compositions.has(composition), false,
      `${template.id} has a distinct composition beyond copy, color, or small spacing changes`);
    compositions.add(composition);
  }

  assert.equal(compositions.size, 150, 'all business card compositions are visually distinct');
});

test('navy and gold card keeps all icon-led contact rows inside its framed split layout', () => {
  const design = createFromTemplate('card-2-1');
  const name = design.elements.find((element) => element.type === 'text' && element.text === 'Your Name');
  const role = design.elements.find((element) => element.type === 'text' && element.text === 'Designation');
  const contacts = design.elements.filter((element) => (
    element.type === 'text'
    && ['+92 300 0000000', 'you@company.com', 'www.company.com', 'City, Country', '@yourhandle'].includes(element.text)
  ));

  assert.ok(name && role, 'card-2-1 includes the identity fields');
  assert.equal(contacts.length, 5, 'card-2-1 includes all five contact fields');
  for (const contact of contacts) {
    const icon = design.elements.find((element) => (
      element.type === 'text'
      && element.groupId === contact.groupId
      && element.fontFamily === 'Ionicons'
    ));
    assert.ok(icon, `${contact.text} has a grouped vector icon`);
    assert.ok(icon.x < contact.x, `${contact.text} icon is placed before its text`);
    assert.ok(icon.y + icon.h / 2 >= contact.y && icon.y + icon.h / 2 <= contact.y + contact.h,
      `${contact.text} icon is vertically centered against its row`);
    assert.equal(contact.align, 'left', `${contact.text} is left-aligned`);
    assert.ok(contact.y + contact.h <= design.height - 12,
      `${contact.text} retains bottom padding`);
  }
  assert.ok(role.x + role.w < contacts[0].x,
    'the identity column remains separate from the contact rail');

  const border = design.elements.find((element) => (
    element.type === 'shape'
    && element.borderWidth
    && element.x === 12
    && element.y === 12
  ));
  assert.ok(border, 'card-2-1 preserves its gold frame');
});

test('corporate business card uses an asymmetrical identity panel and an icon-led contact list', () => {
  const design = createFromTemplate('card-3-4');
  const name = design.elements.find((element) => element.type === 'text' && element.text === 'Your Name');
  const company = design.elements.find((element) => element.type === 'text' && element.text === 'Company Name');
  const contacts = design.elements.filter((element) => (
    element.type === 'text'
    && ['+92 300 0000000', 'you@company.com', 'www.company.com', 'City, Country', '@yourhandle'].includes(element.text)
  ));
  assert.ok(name && company);
  assert.equal(name.align, 'left');
  assert.equal(company.y, 10, 'company branding occupies the top header');
  assert.equal(design.elements.filter((element) => element.type === 'image').length, 2,
    'profile and company logo have separate editable image placeholders');
  assert.equal(contacts.length, 5);
  for (const contact of contacts) {
    const icon = design.elements.find((element) => (
      element.type === 'text'
      && element.groupId === contact.groupId
      && element.fontFamily === 'Ionicons'
    ));
    assert.ok(icon && icon.x < contact.x);
    assert.equal(contact.align, 'left');
    assert.ok(contact.y + contact.h <= design.height - 12);
  }
});

test('dark business card styles use a light accent for the social handle', () => {
  const design = createFromTemplate('card-3-4');
  const social = design.elements.find((element) => element.type === 'text' && element.text === '@yourhandle');
  assert.ok(social, 'card-3-4 includes the social handle');
  const luminance = (hex) => hex.match(/[a-f\d]{2}/gi)
    .map((channel) => parseInt(channel, 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  assert.ok(luminance(social.color) > luminance(design.background.color));
});

test('business cards remain within bounds with short and long dynamic content', () => {
  const cards = templatesFor('card');
  const replacements = {
    'Your Name': 'Alexandra Catherine Richardson-Williams',
    'Professional Title': 'Senior Enterprise Solutions Architect',
    'Designation': 'Director of International Strategic Partnerships',
    'Company Name': 'Richardson International Technology and Consulting Group',
    '+92 300 0000000': '+1 (415) 555-0199',
    'you@email.com': 'alexandra.richardson.williams@internationalconsulting.example',
    'you@company.com': 'alexandra.richardson.williams@internationalconsulting.example',
    'www.company.com': 'https://www.internationaltechnologyandconsulting.example',
    'City, Country': 'San Francisco, California, United States of America',
    '@yourhandle': '@alexandra.richardson.williams',
  };

  for (const template of cards) {
    const design = createFromTemplate(template.id);
    const dynamicElements = design.elements.map((element) => {
      if (element.type !== 'text') return element;
      let text = element.text;
      for (const [placeholder, replacement] of Object.entries(replacements)) {
        text = text.split(placeholder).join(replacement);
      }
      return { ...element, text };
    });

    for (const element of dynamicElements) {
      if (element.type !== 'text') continue;
      assert.ok(element.x >= 0 && element.y >= 0, `${template.id} dynamic text remains inside origin`);
      assert.ok(element.x + element.w <= design.width + 0.01,
        `${template.id} dynamic text remains inside the card width`);
      assert.ok(element.y + element.h <= design.height + 0.01,
        `${template.id} dynamic text remains inside the card height`);
      assert.equal(element.autoFit, true, `${template.id} dynamic text enables fitting`);
      assert.ok(element.maxLines >= 1, `${template.id} dynamic text has a content-aware line limit`);
      if (element.text.includes('alexandra.richardson.williams@')
        || element.text.includes('internationaltechnologyandconsulting.example')
        || element.text.includes('San Francisco, California')) {
        if (element.w < 185) {
          assert.ok(element.maxLines >= 2,
            `${template.id} allocates multiple lines to long contact fields`);
        }
      }
      if (element.text === 'Alexandra Catherine Richardson-Williams'
        || element.text === 'Director of International Strategic Partnerships') {
        assert.ok(element.maxLines >= 2,
          `${template.id} allows long names and designations to wrap`);
      }
      if (element.text === 'Richardson International Technology and Consulting Group'
        && element.w < 100) {
        assert.ok(element.maxLines >= 3,
          `${template.id} gives a long company name room in narrow brand areas`);
      }
    }
  }
});

test('business card gallery prioritizes the curated top 20 without changing template identity', () => {
  const cards = templatesFor('card');
  const expectedTopTwenty = [
    'card-3-1', 'card-2-1', 'card-4-1', 'card-3-4', 'card-2-4',
    'card-4-4', 'card-3-2', 'card-2-2', 'card-4-2', 'card-3-3',
    'card-2-3', 'card-4-3', 'card-1-4', 'card-1-2', 'card-1-3',
    'card-expanded-3-1', 'card-expanded-6-2', 'card-expanded-9-3',
    'card-expanded-12-4', 'card-expanded-15-5',
  ];

  assert.equal(cards.length, 150);
  assert.deepEqual(cards.slice(0, 20).map((template) => template.id), expectedTopTwenty);
  assert.equal(new Set(cards.map((template) => template.id)).size, 150);
  assert.deepEqual(
    new Set(cards.map((template) => template.id)),
    new Set(TEMPLATES.filter((template) => template.appType === 'card').map((template) => template.id)),
  );
  assert.deepEqual(
    new Set(templatesFor('resume').map((template) => template.id)),
    new Set(TEMPLATES.filter((template) => template.appType === 'resume').map((template) => template.id)),
  );
  assert.deepEqual(
    new Set(templatesFor('invite').map((template) => template.id)),
    new Set(TEMPLATES.filter((template) => template.appType === 'invite').map((template) => template.id)),
  );

  for (const template of cards) {
    const design = createFromTemplate(template.id);
    assert.equal(design.templateId, template.id);
    assert.equal(design.templateTier, template.tier);
  }
});

test('business card category filters and search retain correct results and ranked order', () => {
  const cards = templatesFor('card');
  const matchesGallerySearch = (template, query) => (
    template.name.toLowerCase().includes(query)
    || (template.category || '').toLowerCase().includes(query)
  );
  const corporateCategory = cards.filter((template) => template.category === 'Corporate');
  const corporateSearch = cards.filter((template) => matchesGallerySearch(template, 'corporate'));
  const photographySearch = cards.filter((template) => matchesGallerySearch(template, 'photography'));

  assert.ok(corporateCategory.length > 0);
  assert.ok(corporateSearch.length >= corporateCategory.length);
  assert.ok(photographySearch.length > 0);
  assert.ok(corporateCategory.every((template) => template.category === 'Corporate'));
  assert.ok(corporateSearch.every((template) => matchesGallerySearch(template, 'corporate')));
  assert.ok(photographySearch.every((template) => matchesGallerySearch(template, 'photography')));
  assert.deepEqual(corporateSearch, cards.filter((template) => matchesGallerySearch(template, 'corporate')));
  assert.deepEqual(photographySearch, cards.filter((template) => matchesGallerySearch(template, 'photography')));
  assert.deepEqual(corporateCategory.map((template) => template.id), cards
    .filter((template) => template.category === 'Corporate')
    .map((template) => template.id));
});

test('expanded business cards use standard horizontal and vertical card dimensions', () => {
  const expandedCards = templatesFor('card').filter((template) => template.id.includes('-expanded-'));
  assert.equal(expandedCards.length, 130);
  assert.ok(expandedCards.some((template) => template.width === 350 && template.height === 200));
  assert.ok(expandedCards.some((template) => template.width === 200 && template.height === 350));

  for (const template of expandedCards) {
    assert.ok(
      (template.width === 350 && template.height === 200)
      || (template.width === 200 && template.height === 350),
      `${template.id} uses a business-card canvas instead of a page-sized canvas`,
    );
  }
});

test('Invitation gallery ranks polished designs first and preserves filters and IDs', () => {
  const invitations = templatesFor('invite');
  const expectedTopTwenty = [
    'invite-2', 'invite-3', 'invite-6', 'invite-7', 'invite-expanded-1-1',
    'invite-1', 'invite-17', 'invite-4', 'invite-8', 'invite-9',
    'invite-expanded-2-1', 'invite-expanded-5-1', 'invite-expanded-6-1',
    'invite-expanded-7-1', 'invite-expanded-21-1', 'invite-expanded-22-1',
    'invite-expanded-3-1', 'invite-expanded-4-1', 'invite-expanded-23-1',
    'invite-5',
  ];
  assert.equal(invitations.length, 150);
  assert.deepEqual(invitations.slice(0, 20).map((template) => template.id), expectedTopTwenty);
  assert.deepEqual(
    new Set(invitations.map((template) => template.id)),
    new Set(TEMPLATES.filter((template) => template.appType === 'invite').map((template) => template.id)),
  );
  assert.deepEqual(templatesFor('invite').map((template) => template.id), invitations.map((template) => template.id));

  const wedding = invitations.filter((template) => template.category.toLowerCase().includes('wedding'));
  assert.ok(wedding.length > 0);
  assert.ok(wedding.every((template) => template.category.toLowerCase().includes('wedding')));
  assert.deepEqual(
    wedding.map((template) => template.id),
    invitations.filter((template) => template.category.toLowerCase().includes('wedding')).map((template) => template.id),
  );
});

test('all Invitation layouts keep text bounded, fitted, non-overlapping, and event-appropriate', () => {
  const invitations = templatesFor('invite');
  const invitationCompositions = new Set();
  const greetingDetails = {
    Congratulations: [
      'Celebrating your achievement\nWith admiration and best wishes',
      'With pride, Your Family',
    ],
    'Thank You': [
      'Your kindness means so much\nThank you for being there',
      'With gratitude, Your Name',
    ],
    'Get Well Soon': [
      'Sending healing thoughts\nWishing you a gentle recovery',
      'With love, Your Family',
    ],
    Welcome: [
      'We are delighted you are here\nMay you feel right at home',
      'Warmly, Your Hosts',
    ],
  };
  assert.equal(invitations.length, 150);

  for (const template of invitations) {
    const design = createFromTemplate(template.id);
    const textElements = design.elements.filter((element) => element.type === 'text');
    const baseMatch = /^invite-(\d+)$/.exec(template.id);
    const expandedMatch = /^invite-expanded-(\d+)-(\d+)$/.exec(template.id);
    const designIndex = baseMatch
      ? Number(baseMatch[1]) - 1
      : 20 + (Number(expandedMatch[1]) - 1) * 5 + Number(expandedMatch[2]) - 1;
    const layoutFamily = designIndex % 15;
    const variationCycle = Math.floor(designIndex / 15) % 3;
    const decorations = design.elements.filter((element) => element.invitationDecoration);
    const occasionIcons = design.elements.filter((element) => element.invitationOccasionIcon);
    const quantize = (value) => Math.round(value / 10);
    const composition = JSON.stringify({
      width: design.width,
      height: design.height,
      elements: design.elements
        .filter((element) => element.type === 'text'
          || (element.type === 'shape'
            && (element.borderWidth || element.w * element.h >= design.width * design.height * 0.015)))
        .map((element) => [
          element.type,
          quantize(element.x),
          quantize(element.y),
          quantize(element.w),
          quantize(element.h),
          element.type === 'text' ? element.align : '',
        ]),
    });
    assert.equal(invitationCompositions.has(composition), false,
      `${template.id} has a genuinely distinct invitation composition`);
    invitationCompositions.add(composition);
    assert.ok(textElements.some((element) => element.text === template.category.toUpperCase()),
      `${template.id} displays its event category`);
    const mainTitle = textElements.find((element) => element.fontSize >= 30
      && element.text !== template.category.toUpperCase());
    assert.ok(mainTitle, `${template.id} has a main title`);
    assert.equal(mainTitle.align, ['center', 'left', 'right'][variationCycle],
      `${template.id} uses its intended composition alignment`);
    if (layoutFamily === 3) {
      const rail = design.elements.find((element) => (
        element.type === 'shape' && element.radius === 16 && element.h > design.height * 0.8
      ));
      assert.ok(rail, `${template.id} has an editorial rail`);
      assert.equal(rail.x + rail.w > design.width * 0.5, variationCycle === 2,
        `${template.id} places the editorial rail on its intended side`);
      assert.ok(textElements.slice(3).every((element) => (
        element.x + element.w <= rail.x
        || element.x >= rail.x + rail.w
      )), `${template.id} keeps names and event details in the wide content column`);
      assert.equal(textElements[3].maxLines, 3,
        `${template.id} gives long names room to wrap in the content column`);
    }
    assert.equal(decorations.length, layoutFamily === 2 ? (variationCycle === 1 ? 2 : 1) : 0,
      `${template.id} only uses ornaments in its intentional split-panel composition`);
    assert.equal(occasionIcons.length, layoutFamily === 5 ? 1 : 0,
      `${template.id} only uses the occasion icon inside the top medallion layout`);
    assert.equal(textElements.length, 6 + decorations.length + occasionIcons.length,
      `${template.id} contains six content blocks and only its intentional ornaments`);

    if (occasionIcons.length) {
      const icon = occasionIcons[0];
      const luminance = (hex) => hex.match(/[a-f\d]{2}/gi)
        .map((channel) => parseInt(channel, 16) / 255)
        .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
        .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
      const contrast = (foreground, background) => {
        const values = [luminance(foreground), luminance(background)].sort((left, right) => right - left);
        return (values[0] + 0.05) / (values[1] + 0.05);
      };
      const medallion = design.elements.find((element) => (
        element.type === 'shape'
        && element.radius > 10
        && Math.abs(element.w - element.h) <= 1
        && element.y < design.height * 0.2
        && element.bg !== 'transparent'
      ));
      assert.ok(medallion, `${template.id} has a circular top medallion`);
      assert.equal(icon.fontFamily, 'Ionicons', `${template.id} uses a vector occasion icon`);
      assert.ok(icon.x >= medallion.x && icon.y >= medallion.y
        && icon.x + icon.w <= medallion.x + medallion.w
        && icon.y + icon.h <= medallion.y + medallion.h,
      `${template.id} keeps the occasion icon inside the medallion`);
      assert.ok(Math.abs((icon.x + icon.w / 2) - (medallion.x + medallion.w / 2)) <= 1
        && Math.abs((icon.y + icon.h / 2) - (medallion.y + medallion.h / 2)) <= 1,
      `${template.id} centers its occasion icon in the medallion`);
      assert.ok(contrast(icon.color, medallion.bg) >= 3,
        `${template.id} keeps the vector icon visible against the medallion`);
      const mainTitle = textElements.find((element) => (
        element !== icon && element.fontSize >= 30 && element.text !== template.category.toUpperCase()
      ));
      assert.ok(mainTitle && mainTitle.y >= medallion.y + medallion.h,
        `${template.id} places the main title below the icon medallion`);
    }

    for (const decoration of decorations) {
      assert.ok(decoration.x >= design.width * 0.05 && decoration.y >= design.height * 0.05,
        `${template.id} keeps ornaments clear of the canvas edge`);
      assert.ok(decoration.x + decoration.w <= design.width * 0.95
        && decoration.y + decoration.h <= design.height * 0.95,
      `${template.id} keeps ornaments within the safe canvas area`);
      const decorationIndex = design.elements.indexOf(decoration);
      const overlappingShapes = design.elements.filter((element) => (
        element.type === 'shape'
        && Math.min(decoration.x + decoration.w, element.x + element.w)
          - Math.max(decoration.x, element.x) > 1
        && Math.min(decoration.y + decoration.h, element.y + element.h)
          - Math.max(decoration.y, element.y) > 1
      ));
      assert.equal(overlappingShapes.length, 1,
        `${template.id} keeps ornaments out of borders and decorative shapes`);
      assert.equal(overlappingShapes[0].invitationDecorationSurface, 'side-panel',
        `${template.id} only places ornaments on the designated side panel`);
      assert.ok(design.elements.indexOf(overlappingShapes[0]) < decorationIndex,
        `${template.id} renders each ornament above its side-panel surface`);
    }

    for (const element of textElements) {
      assert.ok(element.x >= 0 && element.y >= 0, `${template.id} text starts inside the canvas`);
      assert.ok(element.x + element.w <= design.width, `${template.id} text stays inside the canvas width`);
      assert.ok(element.y + element.h <= design.height, `${template.id} text stays inside the canvas height`);
      assert.equal(element.autoFit, true, `${template.id} text has bounded auto-fit`);
      assert.ok(element.minimumFontScale >= 0.7 && element.minimumFontScale <= 1);
      assert.ok(element.h >= element.lineHeight,
        `${template.id} text box is tall enough for one rendered line`);
    }

    for (const element of design.elements) {
      assert.ok(element.x >= 0 && element.y >= 0,
        `${template.id} every element starts inside the canvas`);
      assert.ok(element.w > 0 && element.h > 0,
        `${template.id} every element has positive dimensions`);
      assert.ok(element.x + element.w <= design.width,
        `${template.id} every element stays inside the canvas width`);
      assert.ok(element.y + element.h <= design.height,
        `${template.id} every element stays inside the canvas height`);
    }

    const decorativeRules = design.elements.filter((element) => (
      element.type === 'shape'
      && !element.borderWidth
      && ((element.w <= 3 && element.h > 12) || (element.h <= 3 && element.w > 12))
    ));
    for (const rule of decorativeRules) {
      for (const text of textElements) {
        const overlapWidth = Math.min(rule.x + rule.w, text.x + text.w) - Math.max(rule.x, text.x);
        const overlapHeight = Math.min(rule.y + rule.h, text.y + text.h) - Math.max(rule.y, text.y);
        assert.ok(overlapWidth <= 1 || overlapHeight <= 1,
          `${template.id} decorative rule does not cross text`);
      }
    }

    for (let leftIndex = 0; leftIndex < textElements.length; leftIndex += 1) {
      const left = textElements[leftIndex];
      for (let rightIndex = leftIndex + 1; rightIndex < textElements.length; rightIndex += 1) {
        const right = textElements[rightIndex];
        const overlapWidth = Math.min(left.x + left.w, right.x + right.w) - Math.max(left.x, right.x);
        const overlapHeight = Math.min(left.y + left.h, right.y + right.h) - Math.max(left.y, right.y);
        assert.ok(overlapWidth <= 1 || overlapHeight <= 1,
          `${template.id} text elements ${left.id} and ${right.id} do not overlap`);
      }
    }

    if (greetingDetails[template.category]) {
      const [details, signoff] = greetingDetails[template.category];
      assert.ok(textElements.some((element) => element.text === details), `${template.id} uses greeting-specific details`);
      assert.ok(textElements.some((element) => element.text === signoff), `${template.id} uses a greeting sign-off`);
      assert.equal(textElements.some((element) => element.text.includes('Saturday, 12 December 2026')), false,
        `${template.id} does not show event date and venue copy on a greeting`);
    }
  }
  assert.equal(invitationCompositions.size, 150,
    'all invitation compositions are visually distinct');
});

test('Invitation titles stay legible on colored header and side panels', () => {
  const luminance = (hex) => hex.match(/[a-f\d]{2}/gi)
    .map((channel) => parseInt(channel, 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const contrast = (foreground, background) => {
    const values = [luminance(foreground), luminance(background)].sort((left, right) => right - left);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };

  for (const template of templatesFor('invite')) {
    const baseMatch = /^invite-(\d+)$/.exec(template.id);
    const expandedMatch = /^invite-expanded-(\d+)-(\d+)$/.exec(template.id);
    const designIndex = baseMatch
      ? Number(baseMatch[1]) - 1
      : 20 + (Number(expandedMatch[1]) - 1) * 5 + Number(expandedMatch[2]) - 1;
    const family = designIndex % 15;
    const variationCycle = Math.floor(designIndex / 15) % 3;
    if (![1, 11].includes(family) && !(family === 2 && variationCycle !== 1)) continue;

    const design = createFromTemplate(template.id);
    const content = design.elements.filter((element) => (
      element.type === 'text' && !element.invitationDecoration
    ));
    for (const text of content.slice(0, 2)) {
      const surfaces = design.elements.filter((element) => (
        element.type === 'shape'
        && !element.borderWidth
        && element.bg !== 'transparent'
        && Math.min(text.x + text.w, element.x + element.w) - Math.max(text.x, element.x) > 1
        && Math.min(text.y + text.h, element.y + element.h) - Math.max(text.y, element.y) > 1
      ));
      assert.ok(surfaces.length > 0, `${template.id} title text has a colored backing surface`);
      for (const surface of surfaces) {
        assert.ok(contrast(text.color, surface.bg) >= 4.5,
          `${template.id} text "${text.text}" contrasts with its ${surface.bg} panel`);
      }
    }
  }
});

test('all Invitation layouts fit long titles, descriptions, hosts and event details', () => {
  const invitations = templatesFor('invite');
  const replacements = [
    ['Together Forever', 'An Extraordinary Celebration of Love, Family and Friendship'],
    ['Our Little Miracle', 'Celebrating the Most Wonderful and Long-Awaited Arrival'],
    ['Merry Christmas', 'A Most Joyful Christmas Celebration with Family and Friends'],
    ['Game Day Celebration', 'The Annual International Football Championship Celebration'],
    ['Partner One & Partner Two', 'Alexandra Catherine Richardson-Williams & Benjamin Alexander Montgomery'],
    ['Parents-to-be', 'Alexandra Catherine Richardson-Williams and Benjamin Alexander Montgomery'],
    ['RSVP: +92 300 0000000', 'RSVP: +1 (415) 555-0199 or alexandra.richardson@example.com'],
    ['Saturday, 12 December 2026\n7:00 PM onwards\nVenue Name, City',
      'Saturday, 12 December 2026\nCelebration begins at 7:00 PM\nThe Grand International Conference and Reception Venue, San Francisco'],
  ];

  for (const template of invitations) {
    const design = createFromTemplate(template.id);
    const textElements = design.elements
      .filter((element) => element.type === 'text')
      .map((element) => {
        let text = element.text;
        for (const [placeholder, replacement] of replacements) {
          text = text.split(placeholder).join(replacement);
        }
        return { ...element, text };
      });

    for (const element of textElements) {
      assert.ok(element.x >= 0 && element.y >= 0,
        `${template.id} long text remains inside the canvas`);
      assert.ok(element.x + element.w <= design.width,
        `${template.id} long text remains inside the canvas width`);
      assert.ok(element.y + element.h <= design.height,
        `${template.id} long text remains inside the canvas height`);
      assert.equal(element.autoFit, true,
        `${template.id} long text uses bounded fitting`);
    }

    for (let leftIndex = 0; leftIndex < textElements.length; leftIndex += 1) {
      const left = textElements[leftIndex];
      for (let rightIndex = leftIndex + 1; rightIndex < textElements.length; rightIndex += 1) {
        const right = textElements[rightIndex];
        const overlapWidth = Math.min(left.x + left.w, right.x + right.w) - Math.max(left.x, right.x);
        const overlapHeight = Math.min(left.y + left.h, right.y + right.h) - Math.max(left.y, right.y);
        assert.ok(overlapWidth <= 1 || overlapHeight <= 1,
          `${template.id} long text elements do not overlap`);
      }
    }
  }
  assert.equal(invitations.length, 150);
});

test('Resume gallery ranks professional designs first and preserves searchable template IDs', () => {
  const resumes = templatesFor('resume');
  const expectedTopTwenty = [
    'resume-expanded-6-1', 'resume-expanded-1-1', 'resume-1-1', 'resume-expanded-12-4',
    'resume-expanded-25-1', 'resume-expanded-4-1', 'resume-expanded-6-4', 'resume-expanded-10-1',
    'resume-expanded-24-4', 'resume-expanded-6-3', 'resume-expanded-17-3', 'resume-expanded-19-1',
    'resume-expanded-9-4', 'resume-expanded-6-2', 'resume-expanded-23-3', 'resume-expanded-8-1',
    'resume-expanded-6-5', 'resume-expanded-14-1', 'resume-4-2', 'resume-expanded-3-1',
  ];
  const originalIds = new Set(TEMPLATES
    .filter((template) => template.appType === 'resume')
    .map((template) => template.id));

  assert.equal(resumes.length, 150);
  assert.deepEqual(resumes.slice(0, 20).map((template) => template.id), expectedTopTwenty);
  assert.deepEqual(new Set(resumes.map((template) => template.id)), originalIds);
  assert.equal(new Set(resumes.map((template) => template.id)).size, 150);

  const matchesSearch = (template, query) => (
    template.name.toLowerCase().includes(query)
    || template.category.toLowerCase().includes(query)
  );
  const technical = resumes.filter((template) => template.category === 'Technical');
  const developerSearch = resumes.filter((template) => matchesSearch(template, 'software developer'));
  assert.ok(technical.length > 0);
  assert.ok(developerSearch.length > 0);
  assert.ok(technical.every((template) => template.category === 'Technical'));
  assert.ok(developerSearch.every((template) => matchesSearch(template, 'software developer')));

  for (const template of resumes) {
    const design = createFromTemplate(template.id);
    assert.equal(design.templateId, template.id, `${template.id} remains a stable saved-design reference`);
  }
});

test('all Resume compositions remain distinct, bounded, and text-fit enabled', () => {
  const resumes = templatesFor('resume');
  const compositions = new Set();
  assert.equal(resumes.length, 150);

  for (const template of resumes) {
    const design = createFromTemplate(template.id);
    const geometry = JSON.stringify([
      design.width,
      design.height,
      design.elements.map((element) => [
        element.type,
        element.x,
        element.y,
        element.w,
        element.h,
        element.rotation || 0,
        element.sectionRole || '',
      ]),
    ]);
    assert.ok(!compositions.has(geometry), `${template.id} has a distinct composition`);
    compositions.add(geometry);

    for (const element of design.elements) {
      assert.ok(element.x >= 0 && element.y >= 0, `${template.id} element ${element.id} starts inside the page`);
      assert.ok(element.w > 0 && element.h > 0, `${template.id} element ${element.id} has a valid box`);
      assert.ok(element.x + element.w <= design.width, `${template.id} element ${element.id} stays within page width`);
      assert.ok(element.y + element.h <= design.height, `${template.id} element ${element.id} stays within page height`);
      if (element.type === 'text') {
        assert.equal(element.autoFit, true, `${template.id} text enables bounded auto-fit`);
        assert.equal(element.minimumFontScale, 0.82, `${template.id} keeps readable minimum font scaling`);
        assert.ok(element.fontSize >= 9, `${template.id} uses a readable base text size`);
      }
    }

    const textElements = design.elements.filter((element) => element.type === 'text');
    for (let leftIndex = 0; leftIndex < textElements.length; leftIndex += 1) {
      const left = textElements[leftIndex];
      for (let rightIndex = leftIndex + 1; rightIndex < textElements.length; rightIndex += 1) {
        const right = textElements[rightIndex];
        const overlapWidth = Math.min(left.x + left.w, right.x + right.w) - Math.max(left.x, right.x);
        const overlapHeight = Math.min(left.y + left.h, right.y + right.h) - Math.max(left.y, right.y);
        assert.ok(!(overlapWidth > 1 && overlapHeight > 1),
          `${template.id} text boxes ${left.id} and ${right.id} do not overlap`);
      }
    }
  }
  assert.equal(compositions.size, 150, 'all 150 Resume compositions differ by layout geometry');
});

test('all five ATS templates use a text-first single-column structure', () => {
  const atsTemplates = templatesFor('resume').filter((template) => template.category === 'ATS-Friendly');
  const expectedSections = [
    'Profile', 'Experience', 'Education', 'Projects',
    'Skills', 'Certifications', 'Languages', 'Achievements',
  ];
  assert.equal(atsTemplates.length, 5);

  for (const template of atsTemplates) {
    const design = createFromTemplate(template.id);
    const headings = design.elements.filter((element) => element.sectionRole === 'heading');
    const bodyElements = design.elements.filter((element) => element.sectionRole === 'body');
    assert.equal(design.elements.some((element) => element.type === 'image'), false, `${template.id} has no portrait`);
    assert.deepEqual(
      headings.map((element) => element.text).sort(),
      expectedSections.map((section) => section.toUpperCase()).sort(),
    );
    assert.ok(headings.every((element) => element.x === 40 && element.w === 515),
      `${template.id} keeps section headings in one column`);
    assert.ok(bodyElements.every((element) => element.x === 40 && element.w === 515),
      `${template.id} keeps section content in one column`);
    assert.ok(design.elements
      .filter((element) => element.type === 'shape')
      .every((element) => element.h <= 2), `${template.id} uses only subtle section dividers`);
    assert.doesNotMatch(template.name, /sidebar|timeline structure|academic structure|executive focus/i);
  }
});
