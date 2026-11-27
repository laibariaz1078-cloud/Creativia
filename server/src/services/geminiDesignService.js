const ApiError = require('../errors/ApiError');

const ALLOWED_TASKS = new Set([
  'generate',
  'rewrite',
  'tone',
  'grammar',
  'concise',
  'expand',
  'alternatives',
  'resume_summary',
  'card_tagline',
  'invitation_wording',
  'design_suggestions',
]);
const ALLOWED_MODULES = new Set(['resume', 'card', 'invite']);
const ALLOWED_FONTS = new Set(['System', 'Serif', 'Mono', 'Rounded', 'Script', 'Light']);
const ALLOWED_TONES = new Set(['Professional', 'Friendly', 'Warm', 'Confident', 'Creative', 'Formal']);
const HEX_COLOR = /^#[0-9A-F]{6}$/i;
const AI_REQUEST_TIMEOUT_MS = 60_000;

function extractJsonObject(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch (_error) {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch (_jsonError) {
      return null;
    }
  }
}

function validateTextResponse(value) {
  if (!value || typeof value !== 'object') return null;
  if (value.type !== 'text') return null;
  const summary = typeof value.summary === 'string' ? value.summary.slice(0, 1000) : '';
  const versions = Array.isArray(value.versions)
    ? value.versions
      .filter((item) => item && typeof item.text === 'string')
      .slice(0, 5)
      .map((item) => ({
        label: typeof item.label === 'string' ? item.label.slice(0, 40) : 'Suggestion',
        text: item.text.slice(0, 2000),
      }))
    : [];
  if (versions.length === 0) return null;
  return { type: 'text', summary, versions };
}

function validateDesignResponse(value) {
  if (!value || typeof value !== 'object') return null;
  if (value.type !== 'design_suggestions') return null;
  const summary = typeof value.summary === 'string' ? value.summary.slice(0, 1000) : '';
  const source = value.suggestions && typeof value.suggestions === 'object'
    ? value.suggestions
    : null;
  if (!source) return null;

  const result = {};
  if (source.colors && typeof source.colors === 'object') {
    const colors = {};
    for (const key of ['background', 'primary', 'secondary', 'text']) {
      if (typeof source.colors[key] === 'string' && HEX_COLOR.test(source.colors[key])) {
        colors[key] = source.colors[key].toUpperCase();
      }
    }
    if (Object.keys(colors).length) result.colors = colors;
  }
  if (source.fonts && typeof source.fonts === 'object') {
    const fonts = {};
    for (const key of ['heading', 'body']) {
      if (typeof source.fonts[key] === 'string' && ALLOWED_FONTS.has(source.fonts[key])) {
        fonts[key] = source.fonts[key];
      }
    }
    if (Object.keys(fonts).length) result.fonts = fonts;
  }
  if (source.layout && typeof source.layout === 'object') {
    const layout = {};
    if (['left', 'center', 'right'].includes(source.layout.alignment)) {
      layout.alignment = source.layout.alignment;
    }
    if (['compact', 'comfortable', 'spacious'].includes(source.layout.spacing)) {
      layout.spacing = source.layout.spacing;
    }
    if (typeof source.layout.note === 'string') layout.note = source.layout.note.slice(0, 500);
    if (Object.keys(layout).length) result.layout = layout;
  }
  if (source.typography && typeof source.typography === 'object') {
    const typography = {};
    if (Number.isInteger(source.typography.headingSize)
      && source.typography.headingSize >= 12
      && source.typography.headingSize <= 120) {
      typography.headingSize = source.typography.headingSize;
    }
    if (Number.isInteger(source.typography.bodySize)
      && source.typography.bodySize >= 6
      && source.typography.bodySize <= 120) {
      typography.bodySize = source.typography.bodySize;
    }
    if (Object.keys(typography).length) result.typography = typography;
  }

  if (Object.keys(result).length === 0) return null;
  return { type: 'design_suggestions', summary, suggestions: result };
}

function buildPrompt({ module, task, prompt, selectedText, selectedElement, selectedTone }) {
  const moduleContext = {
    resume: 'Resume Maker: write professional resume content and recommend ATS-friendly, readable design choices.',
    card: 'Business Card Maker: write concise business branding text and recommend compact, premium design choices.',
    invite: 'Invitations & Greetings: write warm, occasion-appropriate event wording and elegant decorative design choices.',
  };
  const textFields = selectedText
    ? `Currently selected text (may contain user-entered information; do not echo sensitive values unless needed): ${selectedText.slice(0, 800)}`
    : 'No text element is selected.';
  const elementContext = selectedElement
    ? `Selected element context: type=${selectedElement.type}; font=${selectedElement.fontFamily || 'System'}; size=${selectedElement.fontSize || 'n/a'}; align=${selectedElement.align || 'n/a'}`
    : 'No element context is selected.';
  return [
    'You are the design assistant inside CustomApp Studio.',
    moduleContext[module],
    `Task: ${task}.`,
    `User request: ${prompt.slice(0, 500)}.`,
    ...(task === 'tone' && selectedTone ? [`Selected tone: ${selectedTone}. Use this tone consistently.`] : []),
    textFields,
    elementContext,
    'Return only a valid JSON object. Do not wrap it in Markdown.',
    task === 'design_suggestions'
      ? 'Use this exact structure: {"type":"design_suggestions","summary":"...", "suggestions":{"colors":{"background":"#FFFFFF","primary":"#243B53","secondary":"#486581","text":"#102A43"},"fonts":{"heading":"Serif","body":"System"},"typography":{"headingSize":28,"bodySize":12},"layout":{"alignment":"left","spacing":"comfortable","note":"..."}}}. Only include supported values. Fonts must be System, Serif, Mono, Rounded, Script or Light.'
      : 'Use this exact structure: {"type":"text","summary":"...", "versions":[{"label":"Professional","text":"..."},{"label":"Concise","text":"..."}]}. Return 1 to 5 versions with useful plain text.',
  ].join('\n');
}

function sanitizeProviderMessage(message, secrets) {
  let sanitized = typeof message === 'string' ? message : 'No provider error message was returned.';
  for (const secret of secrets) {
    if (secret) sanitized = sanitized.split(secret).join('[redacted]');
  }
  return sanitized.replace(/\s+/g, ' ').slice(0, 400);
}

function throwProviderError(response, provider, { model, apiKey, prompt, selectedText, logger }) {
  const providerError = provider?.error && typeof provider.error === 'object'
    ? provider.error
    : {};
  const providerStatus = typeof providerError.status === 'string' ? providerError.status : 'UNKNOWN';
  const providerCode = Number.isInteger(providerError.code) ? providerError.code : null;
  const providerMessage = sanitizeProviderMessage(providerError.message, [
    apiKey,
    encodeURIComponent(apiKey),
    prompt,
    selectedText,
  ]);
  logger.warn('[Gemini] API request failed', {
    httpStatus: response.status,
    providerCode,
    providerStatus,
    model,
    message: providerMessage,
  });

  if (response.status === 429 || providerStatus === 'RESOURCE_EXHAUSTED') {
    throw new ApiError(429, 'AI_QUOTA_EXCEEDED', 'Google Gemini quota or rate limit was reached. Please try again later.');
  }
  if (response.status === 401
    || response.status === 403
    || providerStatus === 'UNAUTHENTICATED'
    || providerStatus === 'PERMISSION_DENIED'
    || /api key.{0,30}(invalid|not valid|rejected)/i.test(providerError.message || '')) {
    throw new ApiError(503, 'AI_PROVIDER_AUTH_FAILED', 'Google Gemini rejected the server API key or project access. Contact support.');
  }
  if (response.status === 404 || providerStatus === 'NOT_FOUND') {
    throw new ApiError(503, 'AI_MODEL_UNSUPPORTED', 'The configured Google Gemini model is unavailable. Contact support.');
  }
  if (response.status === 400 || providerStatus === 'INVALID_ARGUMENT') {
    throw new ApiError(400, 'AI_INVALID_REQUEST', 'Google Gemini could not process this request. Please revise the prompt and try again.');
  }
  if (response.status >= 500) {
    throw new ApiError(503, 'AI_PROVIDER_UNAVAILABLE', 'Google Gemini is temporarily unavailable. Please try again shortly.');
  }
  throw new ApiError(502, 'AI_PROVIDER_ERROR', 'Google Gemini could not complete this request. Please try again.');
}

async function generateGeminiDesign({
  module,
  task,
  prompt,
  selectedText = '',
  selectedElement = null,
  selectedTone,
  env = process.env,
  fetchImpl = global.fetch,
  logger = console,
}) {
  if (!ALLOWED_MODULES.has(module)) throw new ApiError(400, 'VALIDATION_ERROR', 'The editor module is invalid.');
  if (!ALLOWED_TASKS.has(task)) throw new ApiError(400, 'VALIDATION_ERROR', 'The AI task is invalid.');
  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    throw new ApiError(400, 'AI_PROMPT_REQUIRED', 'Enter a prompt or choose an AI task.');
  }
  if (selectedTone !== undefined && !ALLOWED_TONES.has(selectedTone)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'The selected AI tone is invalid.');
  }

  const apiKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  if (!apiKey) {
    logger.error('[Gemini] GEMINI_API_KEY is not configured.');
    throw new ApiError(503, 'AI_NOT_CONFIGURED', 'AI is not configured on the server.');
  }
  const model = typeof env.GEMINI_MODEL === 'string'
    ? env.GEMINI_MODEL.trim().replace(/[^A-Za-z0-9._-]/g, '')
    : '';
  if (!model) {
    logger.error('[Gemini] GEMINI_MODEL is not configured.');
    throw new ApiError(503, 'AI_MODEL_NOT_CONFIGURED', 'AI model is not configured on the server.');
  }

  let response;
  try {
    response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: buildPrompt({
            module,
            task,
            prompt: prompt.trim(),
            selectedText,
            selectedElement,
            selectedTone,
          }) }] }],
          generationConfig: {
            temperature: task === 'design_suggestions' ? 0.3 : 0.7,
            maxOutputTokens: 1200,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
      },
    );
  } catch (error) {
    if (error?.name === 'TimeoutError' || /timed? out/i.test(error?.message || '')) {
      logger.warn('[Gemini] Request timed out', { model, timeoutMs: AI_REQUEST_TIMEOUT_MS });
      throw new ApiError(504, 'AI_REQUEST_TIMEOUT', 'The AI request timed out. Please try again.');
    }
    logger.warn('[Gemini] Network request failed', {
      model,
      errorName: typeof error?.name === 'string' ? error.name.slice(0, 80) : 'Error',
      message: sanitizeProviderMessage(error?.message, [apiKey, encodeURIComponent(apiKey), prompt, selectedText]),
    });
    throw new ApiError(503, 'AI_NETWORK_ERROR', 'Could not reach the AI service. Check your connection.');
  }

  const raw = await response.text();
  let provider;
  try {
    provider = raw ? JSON.parse(raw) : null;
  } catch (_error) {
    provider = null;
  }
  if (!response.ok) {
    throwProviderError(response, provider, { model, apiKey, prompt, selectedText, logger });
  }

  const generatedText = provider?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();
  const parsed = extractJsonObject(generatedText);
  const validated = task === 'design_suggestions'
    ? validateDesignResponse(parsed)
    : validateTextResponse(parsed);
  if (!validated) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI returned an invalid or unsupported response.');
  }
  return validated;
}

module.exports = {
  ALLOWED_TASKS,
  ALLOWED_TONES,
  generateGeminiDesign,
  throwProviderError,
  validateDesignResponse,
  validateTextResponse,
};
