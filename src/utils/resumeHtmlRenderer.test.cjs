const assert = require('node:assert/strict');
const { test } = require('node:test');
const { PAGE_SIZES, renderResumeHtml } = require('./resumeHtmlRenderer.cjs');

function design(overrides = {}) {
  return {
    appType: 'resume',
    templateId: 'resume-1-1',
    width: 595,
    height: 842,
    background: { color: '#ffffff', uri: null },
    elements: [
      { id: 'panel', type: 'shape', x: 0, y: 0, w: 200, h: 842, bg: '#1F4E79', visible: true },
      {
        id: 'name',
        type: 'text',
        text: 'Your Name',
        x: 15,
        y: 155,
        w: 170,
        h: 60,
        fontSize: 22,
        fontWeight: '700',
        fontStyle: 'normal',
        color: '#ffffff',
        align: 'center',
        fontFamily: 'System',
        visible: true,
        opacity: 1,
        rotation: 0,
      },
    ],
    ...overrides,
  };
}

test('resume proof of concept emits text nodes and escapes user content', () => {
  const result = renderResumeHtml(design({
    elements: [{
      type: 'text',
      text: '<script>alert("x")</script> & candidate',
      x: 10,
      y: 20,
      w: 300,
      h: 40,
      fontSize: 18,
      fontWeight: '700',
      fontStyle: 'italic',
      color: '#123456',
      align: 'right',
      fontFamily: 'Serif',
    }],
  }));

  assert.match(result.html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt; &amp; candidate/);
  assert.doesNotMatch(result.html, /<script>alert/);
  assert.match(result.html, /font-size:18pt/);
  assert.match(result.html, /font-weight:700/);
  assert.match(result.html, /font-style:italic/);
  assert.match(result.html, /color:#123456/);
  assert.match(result.html, /text-align:right/);
  assert.match(result.html, /left:10pt/);
  assert.match(result.html, /width:300pt/);
});

test('A4 and Letter use the expected page dimensions and preserve the design aspect ratio', () => {
  const a4 = renderResumeHtml(design());
  const letter = renderResumeHtml(design(), { pageSize: 'letter' });

  assert.deepEqual(a4.page, PAGE_SIZES.a4);
  assert.match(a4.html, /@page\{size:595pt 842pt;margin:0\}/);
  assert.deepEqual(letter.page, PAGE_SIZES.letter);
  assert.match(letter.html, /@page\{size:612pt 792pt;margin:0\}/);
  assert.match(letter.html, /left:26\.16\d*pt/);
  assert.ok(letter.warnings.some((warning) => warning.includes('does not paginate')));
});

test('backgrounds, shapes, and embedded app-local image data are represented in HTML', () => {
  const imageUri = 'file:///app/media/photo.png';
  const result = renderResumeHtml(design({
    background: { color: '#ffffff', uri: null },
    elements: [
      { type: 'shape', x: 4, y: 5, w: 30, h: 40, bg: '#abcdef', radius: 5, opacity: 0.5 },
      { type: 'image', x: 40, y: 50, w: 100, h: 80, uri: imageUri, radius: 8 },
    ],
  }), { imageDataUris: { [imageUri]: 'data:image/png;base64,aGVsbG8=' } });

  assert.match(result.html, /background-color:#ffffff/);
  assert.match(result.html, /background-color:#abcdef/);
  assert.match(result.html, /border-radius:5pt/);
  assert.match(result.html, /opacity:0\.5/);
  assert.match(result.html, /src="data:image\/png;base64,aGVsbG8="/);
  assert.equal(result.warnings.length, 0);
});

test('missing images and text that cannot fit produce explicit warnings', () => {
  const result = renderResumeHtml(design({
    elements: [
      { type: 'image', x: 0, y: 0, w: 100, h: 100, uri: 'file:///missing/photo.png' },
      { type: 'text', x: 0, y: 0, w: 20, h: 10, fontSize: 20, text: 'This is a very long line of resume text that will not fit.' },
    ],
  }));

  assert.equal(result.warnings.length, 2);
  assert.ok(result.warnings.some((warning) => warning.includes('image could not be embedded')));
  assert.ok(result.warnings.some((warning) => warning.includes('may be clipped')));
});

test('invalid dimensions are rejected instead of emitting malformed page HTML', () => {
  assert.throws(() => renderResumeHtml(design({ width: 0 })), /positive dimensions/);
});

test('proof of concept is limited to the Sidebar Ocean resume template', () => {
  assert.throws(() => renderResumeHtml(design({ templateId: 'resume-2-1' })), /resume-1-1/);
});
