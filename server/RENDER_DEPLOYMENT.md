# Render deployment and EAS preview

Set the Render service root directory to `server`, use Node.js 22 or newer, and set the start command to `npm start`. Render supplies `PORT`; the server defaults to port 5000 locally and listens on `0.0.0.0`.

Configure these values in the Render service environment:

| Variable | Example or purpose |
|---|---|
| `GEMINI_API_KEY` | Private Google AI Studio key |
| `GEMINI_MODEL` | `gemini-3.5-flash` |
| `SUPABASE_URL` | `https://bnvpnjrddrfzcekkwenz.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | The Supabase publishable key; `SUPABASE_ANON_KEY` is also accepted |
| `SUPABASE_SERVICE_ROLE_KEY` | Private Supabase service-role key |
| `MONGODB_URI` | Private MongoDB Atlas URI for legacy MongoDB-backed routes |
| `JWT_ACCESS_SECRET` | Random secret of at least 32 characters for legacy JWT-backed routes; `JWT_SECRET` is accepted as an alias |
| `GOOGLE_WEB_CLIENT_ID` | Required by the Google consent endpoint |
| `CLIENT_ORIGIN` | Exact comma-separated browser origins only if using web clients |

Render provides `PORT`; do not set it to a fixed value there. The current AI endpoint verifies Supabase access tokens and needs the Supabase variables above. `MONGODB_URI` and `JWT_ACCESS_SECRET` are still used by legacy routes. The server reads `JWT_ACCESS_SECRET` (preferred) or `JWT_SECRET`. Missing variables are reported by name at startup; never put backend secrets in EAS or `EXPO_PUBLIC_*` variables.

The mobile app calls `POST /api/ai/generate`. The health check for the Render service is `GET /health`, which returns `{"ok":true}` without waiting for MongoDB or Supabase. Set the EAS Preview environment's `EXPO_PUBLIC_API_URL` to the Render service origin, for example `https://<your-render-service>.onrender.com`, without `/api` or a trailing slash.

The `preview` build profile already selects the EAS `preview` environment. No `eas.json` change is needed when `EXPO_PUBLIC_API_URL` is saved in that EAS environment. To create or update it with EAS CLI, substitute the real Render hostname:

```powershell
npx eas-cli env:set preview --name EXPO_PUBLIC_API_URL --value "https://<your-render-service>.onrender.com" --visibility plaintext
eas build -p android --profile preview
```

Also configure these public app values in the EAS Preview environment if they are not already present:

| Variable | Example or purpose |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | `https://bnvpnjrddrfzcekkwenz.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public Supabase publishable key; `EXPO_PUBLIC_SUPABASE_ANON_KEY` is also accepted |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Public OAuth web client ID used by Google sign-in |

Keep the backend service-role key, Gemini key, MongoDB URI, and JWT secret only on Render. Environment values are bundled into a build; rebuild after changing EAS Preview values.

For keep-alive monitoring, create an HTTP(s) monitor in UptimeRobot with URL `https://<your-render-service>.onrender.com/health`, a 5-minute monitoring interval, and HTTP 200 as the expected response. Enable email or app notifications for monitor failures.

## Verification checklist

1. Open `https://<your-render-service>.onrender.com/health` in the phone browser and confirm it returns `{"ok":true}`.
2. Open the AI Design Assistant and tap **Test connection**. Confirm the success alert.
3. Enter a prompt, accept the privacy notice, and tap **Generate**. Confirm the generated response appears.
