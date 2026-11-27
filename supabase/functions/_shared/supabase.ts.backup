const EXPECTED_SUPABASE_URL = "https://bnvpnjrddrfzcekkwenz.supabase.co";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class FunctionError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "FunctionError";
    this.status = status;
    this.code = code;
  }
}

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, stripe-signature",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof FunctionError) {
    return jsonResponse({
      error: {
        code: error.code,
        message: error.message,
      },
    }, error.status);
  }

  return jsonResponse({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "The account service could not complete this request. Try again later.",
    },
  }, 500);
}

export function getSupabaseConfiguration() {
  const url = (Deno.env.get("SUPABASE_URL") || "").trim().replace(/\/+$/, "");
  const publishableKey =
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ||
    Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!url || !publishableKey || !serviceRoleKey) {
    throw new FunctionError(
      503,
      "SUPABASE_BACKEND_NOT_CONFIGURED",
      "Supabase backend configuration is incomplete."
    );
  }

  if (!/^https:\/\/[^/\s]+$/i.test(url)) {
    throw new FunctionError(
      503,
      "SUPABASE_URL_INVALID",
      "SUPABASE_URL must be a valid HTTPS project URL."
    );
  }

  if (url !== EXPECTED_SUPABASE_URL) {
    throw new FunctionError(
      503,
      "SUPABASE_PROJECT_MISMATCH",
      "The backend Supabase project URL does not match the confirmed project."
    );
  }

  return { url, publishableKey, serviceRoleKey };
}

async function readJsonResponse(response: Response): Promise<any> {
  const text = await response.text();

  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function verifySupabaseAccessToken(token: string) {
  const configuration = getSupabaseConfiguration();

  if (typeof token !== "string" || token.length < 20 || /\s/.test(token)) {
    throw new FunctionError(
      401,
      "INVALID_ACCESS_TOKEN",
      "Access token is invalid or expired."
    );
  }

  let response: Response;

  try {
    response = await fetch(`${configuration.url}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: configuration.publishableKey,
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new FunctionError(
      503,
      "SUPABASE_AUTH_UNAVAILABLE",
      "Supabase could not verify the sign-in. Try again when online."
    );
  }

  const user = await readJsonResponse(response);

  if (!response.ok) {
    if (response.status >= 500) {
      throw new FunctionError(
        503,
        "SUPABASE_AUTH_UNAVAILABLE",
        "Supabase could not verify the sign-in. Try again when online."
      );
    }

    throw new FunctionError(
      401,
      "INVALID_ACCESS_TOKEN",
      "Access token is invalid or expired."
    );
  }

  if (!user || !UUID_PATTERN.test(user.id || "")) {
    throw new FunctionError(
      401,
      "INVALID_ACCESS_TOKEN",
      "Access token is invalid or expired."
    );
  }

  return user;
}

function mapSupabaseDataError(error: any): FunctionError {
  const message = typeof error?.message === "string" ? error.message : "";

  if (message.includes("DOWNLOAD_LIMIT_REACHED")) {
    return new FunctionError(
      403,
      "DOWNLOAD_LIMIT_REACHED",
      "The Free plan allows 10 successful downloads per UTC calendar month."
    );
  }

  if (message.includes("DOWNLOAD_RESERVATION_NOT_FOUND")) {
    return new FunctionError(
      404,
      "DOWNLOAD_RESERVATION_NOT_FOUND",
      "Download reservation was not found for this account."
    );
  }

  if (message.includes("DOWNLOAD_RESERVATION_EXPIRED")) {
    return new FunctionError(
      409,
      "DOWNLOAD_RESERVATION_EXPIRED",
      "This download reservation expired. Start a new export."
    );
  }

  if (message.includes("DOWNLOAD_RESERVATION_FINISHED")) {
    return new FunctionError(
      409,
      "DOWNLOAD_RESERVATION_FINISHED",
      "This download reservation has already finished. Start a new export."
    );
  }

  if (
    message.includes("STRIPE_MAPPING_INVALID") ||
    message.includes("STRIPE_SUBSCRIPTION_OWNERSHIP_MISMATCH")
  ) {
    return new FunctionError(
      409,
      "STRIPE_OWNERSHIP_MISMATCH",
      "Stripe customer ownership could not be verified."
    );
  }

  return new FunctionError(
    503,
    "SUPABASE_DATABASE_UNAVAILABLE",
    "The account service could not complete this request. Try again later."
  );
}

export async function requestSupabase(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    prefer?: string;
  } = {}
) {
  const configuration = getSupabaseConfiguration();

  let response: Response;

  try {
    response = await fetch(`${configuration.url}/rest/v1/${path}`, {
      method: options.method || "GET",
      headers: {
        apikey: configuration.serviceRoleKey,
        Authorization: `Bearer ${configuration.serviceRoleKey}`,
        Accept: "application/json",
        ...(options.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
        ...(options.prefer ? { Prefer: options.prefer } : {}),
      },
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new FunctionError(
      503,
      "SUPABASE_DATABASE_UNAVAILABLE",
      "The account service could not reach Supabase. Try again later."
    );
  }

  const data = await readJsonResponse(response);

  if (!response.ok) {
    throw mapSupabaseDataError(data);
  }

  return {
    data,
    headers: response.headers,
  };
}

export async function callSupabaseRpc(
  name: string,
  args: Record<string, unknown>
) {
  return requestSupabase(`rpc/${encodeURIComponent(name)}`, {
    method: "POST",
    body: args,
  });
}
