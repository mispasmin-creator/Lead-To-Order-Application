# Sales Growth FMS V09 — React + Google Sheets

One workspace: the original 12 Google Sheet tabs (36 stage pages). All reads and edits go directly to your Google Sheet through an Apps Script JSON API.

## Setup (Windows PowerShell)
1. Open your Google Sheet > Extensions > Apps Script. Paste all of `deploy/Code.gs` (replace everything). Set `spreadsheetId` at the top to your sheet ID (the long id in the sheet URL).
2. Select function `setupAll` > Run > authorize. Open Execution log: it prints GAS_API_SECRET and GAS_ADMIN_EMAIL.
3. Deploy > New deployment > Web app: Execute as **Me**, Who has access **Anyone**. Copy the `/exec` URL.
4. `cd frontend`; `Copy-Item .env.example .env.local`; paste the 3 values (GAS_API_URL, GAS_API_SECRET, GAS_ADMIN_EMAIL). Keep `VITE_API_URL=/api`. Never commit `.env.local`.
5. `npm install`; `npm run dev`; open http://127.0.0.1:5173.

Every request needs the secret, so the Anyone access is not an open door. This local proxy acts as the configured admin; do not expose it to a network. If you later edit Code.gs, redeploy: Deploy > Manage deployments > Edit > New version.
