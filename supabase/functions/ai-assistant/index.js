const ALLOWED_TASKS = new Set([
  "generate",
  "rewrite",
  "tone",
  "grammar",
  "concise",
  "expand",
  "alternatives",
  "resume_summary",
  "card_tagline",
  "invitation_wording",
  "design_suggestions",
]);
const ALLOWED_MODULES = new Set(["resume", "card", "invite"]);
const ALLOWED_FONTS = new Set([
  "System",
  "Serif",
  "Mono",
  "Rounded",
  "Script",
  "Light",
]);
const ALLOWED_TONES = new Set([
  "Professional",
  "Friendly",
  "Warm",
  "Confident",
  "Creative",
  "Formal",
]);
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HEX_COLOR = /^#[0-9A-F]{6}$/i;
const AI_RATE_LIMIT = 40;
const AI_RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;
const AI_REQUEST_TIMEOUT_MS = 60_000;
const SUPABASE_AUTH_TIMEOUT_MS = 10_000;
const MAX_REQUEST_BODY_BYTES = 1024 * 1024;
const EXPECTED_SUPABASE_URL = "https://bnvpnjrddrfzcekkwenz.supabase.co";
const LOCAL_SUPABASE_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
  "kong",
]);
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

class FunctionError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "FunctionError";
    this.status = status;
    this.code = code;
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

function errorResponse(error, logger = console) {
  if (error instanceof FunctionError) {
    return jsonResponse({
      error: {
        code: error.code,
        message: error.message,
      },
    }, error.status);
  }

  logger.error("[ai-assistant] Request failed unexpectedly.");
  return jsonResponse({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message:
        "The AI service could not complete this request. Try again later.",
    },
  }, 500);
}

function getEnvironmentValue(env, name) {
  const value = typeof env?.get === "function" ? env.get(name) : env?.[name];
  return typeof value === "string" ? value.trim() : "";
}

function getSupabaseAuthConfiguration(env) {
  const rawUrl = getEnvironmentValue(env, "SUPABASE_URL").replace(/\/+$/, "");
  const publishableKey = getEnvironmentValue(env, "SUPABASE_PUBLISHABLE_KEY") ||
    getEnvironmentValue(env, "SUPABASE_ANON_KEY");

  if (!rawUrl || !publishableKey) {
    throw new FunctionError(
      503,
      "SUPABASE_BACKEND_NOT_CONFIGURED",
      "Supabase authentication is not configured on the server.",
    );
  }

  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new FunctionError(
      503,
      "SUPABASE_URL_INVALID",
      "Supabase authentication is not configured on the server.",
    );
  }

  const isExpectedProject = url.origin === EXPECTED_SUPABASE_URL &&
    url.protocol === "https:";
  const isExplicitLocalDevelopment =
    getEnvironmentValue(env, "AI_ALLOW_LOCAL_SUPABASE_AUTH") === "true" &&
    LOCAL_SUPABASE_HOSTS.has(url.hostname.toLowerCase()) &&
    (url.protocol === "http:" || url.protocol === "https:");
  if (
    (!isExpectedProject && !isExplicitLocalDevelopment) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new FunctionError(
      503,
      "SUPABASE_URL_INVALID",
      "Supabase authentication is not configured on the server.",
    );
  }

  return {
    url: url.origin,
    publishableKey,
  };
}

async function verifySupabaseAccessToken(token, { env, fetchImpl }) {
  if (typeof token !== "string" || token.length < 20 || /\s/.test(token)) {
    throw new FunctionError(
      401,
      "INVALID_ACCESS_TOKEN",
      "Access token is invalid or expired.",
    );
  }

  const configuration = getSupabaseAuthConfiguration(env);
  let response;
  try {
    response = await fetchImpl(`${configuration.url}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: configuration.publishableKey,
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(SUPABASE_AUTH_TIMEOUT_MS),
    });
  } catch {
    throw new FunctionError(
      503,
      "SUPABASE_AUTH_UNAVAILABLE",
      "Supabase could not verify the sign-in. Try again when online.",
    );
  }

  let user;
  try {
    user = await response.json();
  } catch {
    user = null;
  }

  if (!response.ok) {
    if (response.status >= 500) {
      throw new FunctionError(
        503,
        "SUPABASE_AUTH_UNAVAILABLE",
        "Supabase could not verify the sign-in. Try again when online.",
      );
    }

    throw new FunctionError(
      401,
      "INVALID_ACCESS_TOKEN",
      "Access token is invalid or expired.",
    );
  }

  if (!user || !UUID_PATTERN.test(user.id || "")) {
    throw new FunctionError(
      401,
      "INVALID_ACCESS_TOKEN",
      "Access token is invalid or expired.",
    );
  }

  return user;
}

function createRateLimiter({
  limit = AI_RATE_LIMIT,
  windowMs = AI_RATE_LIMIT_WINDOW_MS,
  now = Date.now,
} = {}) {
  const requestsByUser = new Map();

  return {
    consume(userId) {
      const currentTime = now();
      const cutoff = currentTime - windowMs;

      for (const [storedUserId, timestamps] of requestsByUser) {
        const activeTimestamps = timestamps.filter((timestamp) =>
          timestamp > cutoff
        );
        if (activeTimestamps.length) {
          requestsByUser.set(storedUserId, activeTimestamps);
        } else requestsByUser.delete(storedUserId);
      }

      const timestamps = requestsByUser.get(userId) || [];
      if (timestamps.length >= limit) return false;

      timestamps.push(currentTime);
      requestsByUser.set(userId, timestamps);
      return true;
    },
  };
}

// Demo-only: restarts clear this state and multiple Edge Function instances enforce separate counters.
const rateLimiter = createRateLimiter();

function invalidRequest(message = "Request data is invalid.") {
  return new FunctionError(400, "VALIDATION_ERROR", message);
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateAiRequest(value) {
  const allowedFields = new Set([
    "module",
    "task",
    "prompt",
    "selectedTone",
    "selectedText",
    "selectedElement",
  ]);
  if (
    !isRecord(value) ||
    Object.keys(value).some((key) => !allowedFields.has(key))
  ) {
    throw invalidRequest();
  }

  if (typeof value.module !== "string" || !ALLOWED_MODULES.has(value.module)) {
    throw invalidRequest("The editor module is invalid.");
  }
  if (typeof value.task !== "string" || !ALLOWED_TASKS.has(value.task)) {
    throw invalidRequest("The AI task is invalid.");
  }
  if (typeof value.prompt !== "string") throw invalidRequest();
  const prompt = value.prompt.trim();
  if (prompt.length === 0 || prompt.length > 500) {
    throw invalidRequest();
  }

  if (
    value.selectedTone !== undefined && !ALLOWED_TONES.has(value.selectedTone)
  ) {
    throw invalidRequest();
  }
  if (
    value.selectedText !== undefined &&
    (typeof value.selectedText !== "string" || value.selectedText.length > 800)
  ) {
    throw invalidRequest();
  }

  let selectedElement = null;
  if (value.selectedElement !== undefined) {
    const element = value.selectedElement;
    if (
      !isRecord(element) ||
      typeof element.type !== "string" ||
      !["text", "shape", "image"].includes(element.type) ||
      (element.fontFamily !== undefined &&
        (typeof element.fontFamily !== "string" ||
          element.fontFamily.length > 40)) ||
      (element.fontSize !== undefined &&
        (!Number.isInteger(element.fontSize) || element.fontSize < 6 ||
          element.fontSize > 120)) ||
      (element.align !== undefined &&
        !["left", "center", "right"].includes(element.align))
    ) {
      throw invalidRequest();
    }

    selectedElement = {
      type: element.type,
      ...(element.fontFamily === undefined
        ? {}
        : { fontFamily: element.fontFamily }),
      ...(element.fontSize === undefined ? {} : { fontSize: element.fontSize }),
      ...(element.align === undefined ? {} : { align: element.align }),
    };
  }

  return {
    module: value.module,
    task: value.task,
    prompt,
    ...(value.selectedTone === undefined
      ? {}
      : { selectedTone: value.selectedTone }),
    ...(value.selectedText === undefined
      ? {}
      : { selectedText: value.selectedText }),
    ...(selectedElement === null ? {} : { selectedElement }),
  };
}

function buildPrompt(
  { module, task, prompt, selectedText, selectedElement, selectedTone },
) {
  const moduleContext = {
    resume:
      "Resume Maker: write professional resume content and recommend ATS-friendly, readable design choices.",
    card:
      "Business Card Maker: write concise business branding text and recommend compact, premium design choices.",
    invite:
      "Invitations & Greetings: write warm, occasion-appropriate event wording and elegant decorative design choices.",
  };
  const textFields = selectedText
    ? `Currently selected text (may contain user-entered information; do not echo sensitive values unless needed): ${
      selectedText.slice(0, 800)
    }`
    : "No text element is selected.";
  const elementContext = selectedElement
    ? `Selected element context: type=${selectedElement.type}; font=${
      selectedElement.fontFamily || "System"
    }; size=${selectedElement.fontSize || "n/a"}; align=${
      selectedElement.align || "n/a"
    }`
    : "No element context is selected.";
  return [
    "You are the design assistant inside CustomApp Studio.",
    moduleContext[module],
    `Task: ${task}.`,
    `User request: ${prompt.slice(0, 500)}.`,
    ...(task === "tone" && selectedTone
      ? [`Selected tone: ${selectedTone}. Use this tone consistently.`]
      : []),
    textFields,
    elementContext,
    "Return only a valid JSON object. Do not wrap it in Markdown.",
    task === "design_suggestions"
      ? 'Use this exact structure: {"type":"design_suggestions","summary":"...", "suggestions":{"colors":{"background":"#FFFFFF","primary":"#243B53","secondary":"#486581","text":"#102A43"},"fonts":{"heading":"Serif","body":"System"},"typography":{"headingSize":28,"bodySize":12},"layout":{"alignment":"left","spacing":"comfortable","note":"..."}}}. Only include supported values. Fonts must be System, Serif, Mono, Rounded, Script or Light.'
      : 'Use this exact structure: {"type":"text","summary":"...", "versions":[{"label":"Professional","text":"..."},{"label":"Concise","text":"..."}]}. Return 1 to 5 versions with useful plain text.',
  ].join("\n");
}

function extractJsonObject(text) {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

function validateTextResponse(value) {
  if (!isRecord(value) || value.type !== "text") return null;
  const summary = typeof value.summary === "string"
    ? value.summary.slice(0, 1000)
    : "";
  const versions = Array.isArray(value.versions)
    ? value.versions
      .filter((item) => item && typeof item.text === "string")
      .slice(0, 5)
      .map((item) => ({
        label: typeof item.label === "string"
          ? item.label.slice(0, 40)
          : "Suggestion",
        text: item.text.slice(0, 2000),
      }))
    : [];
  if (versions.length === 0) return null;
  return { type: "text", summary, versions };
}

function validateDesignResponse(value) {
  if (!isRecord(value) || value.type !== "design_suggestions") return null;
  const summary = typeof value.summary === "string"
    ? value.summary.slice(0, 1000)
    : "";
  const source = isRecord(value.suggestions) ? value.suggestions : null;
  if (!source) return null;

  const result = {};
  if (isRecord(source.colors)) {
    const colors = {};
    for (const key of ["background", "primary", "secondary", "text"]) {
      if (
        typeof source.colors[key] === "string" &&
        HEX_COLOR.test(source.colors[key])
      ) {
        colors[key] = source.colors[key].toUpperCase();
      }
    }
    if (Object.keys(colors).length) result.colors = colors;
  }
  if (isRecord(source.fonts)) {
    const fonts = {};
    for (const key of ["heading", "body"]) {
      if (
        typeof source.fonts[key] === "string" &&
        ALLOWED_FONTS.has(source.fonts[key])
      ) {
        fonts[key] = source.fonts[key];
      }
    }
    if (Object.keys(fonts).length) result.fonts = fonts;
  }
  if (isRecord(source.layout)) {
    const layout = {};
    if (["left", "center", "right"].includes(source.layout.alignment)) {
      layout.alignment = source.layout.alignment;
    }
    if (
      ["compact", "comfortable", "spacious"].includes(source.layout.spacing)
    ) {
      layout.spacing = source.layout.spacing;
    }
    if (typeof source.layout.note === "string") {
      layout.note = source.layout.note.slice(0, 500);
    }
    if (Object.keys(layout).length) result.layout = layout;
  }
  if (isRecord(source.typography)) {
    const typography = {};
    if (
      Number.isInteger(source.typography.headingSize) &&
      source.typography.headingSize >= 12 &&
      source.typography.headingSize <= 120
    ) {
      typography.headingSize = source.typography.headingSize;
    }
    if (
      Number.isInteger(source.typography.bodySize) &&
      source.typography.bodySize >= 6 &&
      source.typography.bodySize <= 120
    ) {
      typography.bodySize = source.typography.bodySize;
    }
    if (Object.keys(typography).length) result.typography = typography;
  }

  if (Object.keys(result).length === 0) return null;
  return { type: "design_suggestions", summary, suggestions: result };
}

async function readJsonBody(request) {
  const contentType = (request.headers.get("content-type") || "")
    .split(";", 1)[0]
    .trim()
    .toLowerCase();
  if (contentType !== "application/json") {
    throw new FunctionError(
      400,
      "REQUEST_FAILED",
      "Invalid JSON request body.",
    );
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BODY_BYTES
  ) {
    throw new FunctionError(
      413,
      "REQUEST_FAILED",
      "Request body is too large.",
    );
  }

  if (!request.body) {
    throw new FunctionError(
      400,
      "REQUEST_FAILED",
      "Invalid JSON request body.",
    );
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REQUEST_BODY_BYTES) {
        await reader.cancel();
        throw new FunctionError(
          413,
          "REQUEST_FAILED",
          "Request body is too large.",
        );
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof FunctionError) throw error;
    throw new FunctionError(
      400,
      "REQUEST_FAILED",
      "Invalid JSON request body.",
    );
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new FunctionError(
      400,
      "REQUEST_FAILED",
      "Invalid JSON request body.",
    );
  }
}

function mapGeminiError(response, provider, model, logger) {
  const providerError = isRecord(provider?.error) ? provider.error : {};
  const providerStatus = typeof providerError.status === "string"
    ? providerError.status
    : "UNKNOWN";
  const providerCode = Number.isInteger(providerError.code)
    ? providerError.code
    : null;
  logger.warn("[ai-assistant] Gemini request failed", {
    model,
    httpStatus: response.status,
    providerCode,
    providerStatus,
  });

  if (response.status === 429 || providerStatus === "RESOURCE_EXHAUSTED") {
    return new FunctionError(
      429,
      "AI_QUOTA_EXCEEDED",
      "Google Gemini quota or rate limit was reached. Please try again later.",
    );
  }
  if (
    response.status === 401 ||
    response.status === 403 ||
    providerStatus === "UNAUTHENTICATED" ||
    providerStatus === "PERMISSION_DENIED" ||
    /api key.{0,30}(invalid|not valid|rejected)/i.test(
      providerError.message || "",
    )
  ) {
    return new FunctionError(
      503,
      "AI_PROVIDER_AUTH_FAILED",
      "Google Gemini rejected the server API key or project access. Contact support.",
    );
  }
  if (response.status === 404 || providerStatus === "NOT_FOUND") {
    return new FunctionError(
      503,
      "AI_MODEL_UNSUPPORTED",
      "The configured Google Gemini model is unavailable. Contact support.",
    );
  }
  if (response.status === 400 || providerStatus === "INVALID_ARGUMENT") {
    return new FunctionError(
      400,
      "AI_INVALID_REQUEST",
      "Google Gemini could not process this request. Please revise the prompt and try again.",
    );
  }
  if (response.status >= 500) {
    return new FunctionError(
      503,
      "AI_PROVIDER_UNAVAILABLE",
      "Google Gemini is temporarily unavailable. Please try again shortly.",
    );
  }
  return new FunctionError(
    502,
    "AI_PROVIDER_ERROR",
    "Google Gemini could not complete this request. Please try again.",
  );
}

async function generateGeminiDesign(requestData, { env, fetchImpl, logger }) {
  const apiKey = getEnvironmentValue(env, "GEMINI_API_KEY");
  if (!apiKey) {
    logger.error("[ai-assistant] GEMINI_API_KEY is not configured.");
    throw new FunctionError(
      503,
      "AI_NOT_CONFIGURED",
      "AI is not configured on the server.",
    );
  }
  const model = getEnvironmentValue(env, "GEMINI_MODEL")
    .replace(/[^A-Za-z0-9._-]/g, "");
  if (!model) {
    logger.error("[ai-assistant] GEMINI_MODEL is not configured.");
    throw new FunctionError(
      503,
      "AI_MODEL_NOT_CONFIGURED",
      "AI model is not configured on the server.",
    );
  }

  let response;
  try {
    response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${
        encodeURIComponent(model)
      }:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [{
              text: buildPrompt({
                ...requestData,
                selectedText: requestData.selectedText || "",
                selectedElement: requestData.selectedElement || null,
              }),
            }],
          }],
          generationConfig: {
            temperature: requestData.task === "design_suggestions" ? 0.3 : 0.7,
            maxOutputTokens: 1200,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
      },
    );
  } catch (error) {
    if (
      error?.name === "TimeoutError" || /timed? out/i.test(error?.message || "")
    ) {
      logger.warn("[ai-assistant] Gemini request timed out", {
        model,
        timeoutMs: AI_REQUEST_TIMEOUT_MS,
      });
      throw new FunctionError(
        504,
        "AI_REQUEST_TIMEOUT",
        "The AI request timed out. Please try again.",
      );
    }
    logger.warn("[ai-assistant] Gemini network request failed", { model });
    throw new FunctionError(
      503,
      "AI_NETWORK_ERROR",
      "Could not reach the AI service. Check your connection.",
    );
  }

  let provider;
  try {
    provider = await response.json();
  } catch {
    provider = null;
  }
  if (!response.ok) {
    throw mapGeminiError(response, provider, model, logger);
  }

  const generatedText = provider?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  const parsed = extractJsonObject(generatedText);
  const validated = requestData.task === "design_suggestions"
    ? validateDesignResponse(parsed)
    : validateTextResponse(parsed);
  if (!validated) {
    throw new FunctionError(
      502,
      "AI_INVALID_RESPONSE",
      "The AI returned an invalid or unsupported response.",
    );
  }
  return validated;
}

async function handleRequest(request, {
  env = Deno.env,
  fetchImpl = fetch,
  limiter = rateLimiter,
  logger = console,
} = {}) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== "POST") {
    return jsonResponse({
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: "Only POST requests are accepted.",
      },
    }, 405);
  }

  const authorization = request.headers.get("Authorization") || "";
  const tokenMatch = authorization.match(/^Bearer\s+(\S+)$/i);
  if (!tokenMatch) {
    throw new FunctionError(
      401,
      "AUTHENTICATION_REQUIRED",
      "Please sign in to continue.",
    );
  }

  const user = await verifySupabaseAccessToken(tokenMatch[1], {
    env,
    fetchImpl,
  });
  const body = await readJsonBody(request);
  if (!limiter.consume(user.id)) {
    throw new FunctionError(
      429,
      "AI_RATE_LIMITED",
      "You have reached the limit of 40 AI requests in the current 24-hour period.",
    );
  }

  const requestData = validateAiRequest(body);
  return jsonResponse(
    await generateGeminiDesign(requestData, { env, fetchImpl, logger }),
  );
}

export {
  createRateLimiter,
  errorResponse,
  handleRequest,
  validateAiRequest,
  validateDesignResponse,
  validateTextResponse,
};

if (import.meta.main) {
  Deno.serve(async (request) => {
    try {
      return await handleRequest(request);
    } catch (error) {
      return errorResponse(error);
    }
  });
}
