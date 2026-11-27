const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  generateGeminiDesign,
  validateDesignResponse,
  validateTextResponse,
} = require('../src/services/geminiDesignService');

test('Gemini text response is validated and limited', () => {
  const response = validateTextResponse({
    type: 'text',
    summary: 'A professional summary',
    versions: [
      { label: 'Professional', text: 'Built reliable mobile products.' },
      { text: '<script>alert(1)</script>' },
    ],
  });
  assert.equal(response.type, 'text');
  assert.equal(response.versions.length, 2);
  assert.equal(response.versions[1].label, 'Suggestion');
  assert.equal(validateTextResponse({ type: 'design_suggestions' }), null);
});

test('Gemini design response rejects invalid colors and unsupported fonts', () => {
  const response = validateDesignResponse({
    type: 'design_suggestions',
    summary: 'Clean layout',
    suggestions: {
      colors: { primary: 'red', text: '#102A43' },
      fonts: { heading: 'Comic Sans', body: 'Serif' },
      layout: { alignment: 'diagonal', spacing: 'comfortable' },
    },
  });
  assert.deepEqual(response.suggestions.colors, { text: '#102A43' });
  assert.deepEqual(response.suggestions.fonts, { body: 'Serif' });
  assert.deepEqual(response.suggestions.layout, { spacing: 'comfortable' });
  assert.equal(validateDesignResponse({
    type: 'design_suggestions',
    suggestions: { colors: { primary: 'red' } },
  }), null);
});

test('Gemini text generation maps quota exhaustion and parses provider JSON', async () => {
  await assert.rejects(
    generateGeminiDesign({
      module: 'resume',
      task: 'resume_summary',
      prompt: 'Create a summary',
      env: { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-test' },
      fetchImpl: async () => new Response(JSON.stringify({ error: { message: 'quota' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      }),
    }),
    (error) => error.code === 'AI_QUOTA_EXCEEDED',
  );

  const result = await generateGeminiDesign({
    module: 'card',
    task: 'card_tagline',
    prompt: 'Create a real estate tagline',
    env: { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-flash-latest' },
    fetchImpl: async (url) => {
      assert.equal(
        url,
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=test-key',
      );
      return new Response(JSON.stringify({
        candidates: [{
          content: {
            parts: [{ text: '{"type":"text","summary":"Tagline","versions":[{"label":"Premium","text":"Where ambition finds a place."}]}' }],
          },
        }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    },
  });
  assert.equal(result.type, 'text');
  assert.equal(result.versions[0].text, 'Where ambition finds a place.');
});

test('Gemini tone requests include the selected source text and tone', async () => {
  const result = await generateGeminiDesign({
    module: 'resume',
    task: 'tone',
    prompt: 'Adjust the tone.',
    selectedText: 'Led the team to deliver the project.',
    selectedTone: 'Confident',
    env: { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-test' },
    fetchImpl: async (_url, options) => {
      const request = JSON.parse(options.body);
      const providerPrompt = request.contents[0].parts[0].text;
      assert.match(providerPrompt, /Currently selected text.*Led the team to deliver the project\./);
      assert.match(providerPrompt, /Selected tone: Confident\. Use this tone consistently\./);
      return new Response(JSON.stringify({
        candidates: [{
          content: {
            parts: [{ text: '{"type":"text","summary":"Confident","versions":[{"label":"Confident","text":"Led the team to deliver the project successfully."}]}' }],
          },
        }],
      }), { status: 200 });
    },
  });
  assert.equal(result.versions[0].label, 'Confident');
});

test('Gemini provider failures are categorized and logged without secrets or prompt content', async () => {
  const cases = [
    { status: 400, providerStatus: 'INVALID_ARGUMENT', message: 'API key not valid: test-key', code: 'AI_PROVIDER_AUTH_FAILED' },
    { status: 403, providerStatus: 'PERMISSION_DENIED', message: 'Model access denied', code: 'AI_PROVIDER_AUTH_FAILED' },
    { status: 429, providerStatus: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded', code: 'AI_QUOTA_EXCEEDED' },
    { status: 400, providerStatus: 'INVALID_ARGUMENT', message: 'Invalid generation options', code: 'AI_INVALID_REQUEST' },
    { status: 404, providerStatus: 'NOT_FOUND', message: 'Model not found', code: 'AI_MODEL_UNSUPPORTED' },
    { status: 503, providerStatus: 'UNAVAILABLE', message: 'Temporary provider issue', code: 'AI_PROVIDER_UNAVAILABLE' },
  ];

  for (const providerError of cases) {
    const logs = [];
    await assert.rejects(
      generateGeminiDesign({
        module: 'resume',
        task: 'generate',
        prompt: 'private user prompt',
        env: { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-test' },
        logger: { warn: (...args) => logs.push(args), error() {} },
        fetchImpl: async () => new Response(JSON.stringify({
          error: { code: providerError.status, status: providerError.providerStatus, message: providerError.message },
        }), { status: providerError.status }),
      }),
      (error) => error.code === providerError.code,
    );
    assert.equal(logs.length, 1);
    assert.equal(logs[0][1].httpStatus, providerError.status);
    assert.equal(logs[0][1].providerStatus, providerError.providerStatus);
    assert.equal(JSON.stringify(logs).includes('test-key'), false);
    assert.equal(JSON.stringify(logs).includes('private user prompt'), false);
  }
});

test('Gemini generation reports provider timeouts distinctly from connection failures', async () => {
  await assert.rejects(
    generateGeminiDesign({
      module: 'invite',
      task: 'generate',
      prompt: 'Write a picnic invitation.',
      env: { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-flash-latest' },
      fetchImpl: async () => {
        const error = new Error('The operation timed out.');
        error.name = 'TimeoutError';
        throw error;
      },
    }),
    (error) => error.code === 'AI_REQUEST_TIMEOUT' && error.status === 504,
  );
  await assert.rejects(
    generateGeminiDesign({
      module: 'invite',
      task: 'generate',
      prompt: 'Write a picnic invitation.',
      env: { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-flash-latest' },
      fetchImpl: async () => { throw new Error('connection refused'); },
    }),
    (error) => error.code === 'AI_NETWORK_ERROR' && error.status === 503,
  );
});

test('Gemini model configuration is required and missing model returns a clear error', async () => {
  await assert.rejects(
    generateGeminiDesign({
      module: 'resume',
      task: 'generate',
      prompt: 'Create a summary',
      env: { GEMINI_API_KEY: 'test-key' },
      fetchImpl: async () => {
        throw new Error('The provider must not be called');
      },
    }),
    (error) => error.code === 'AI_MODEL_NOT_CONFIGURED',
  );
});
