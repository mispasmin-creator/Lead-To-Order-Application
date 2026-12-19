// Vercel serverless function: POST /api -> Google Apps Script web app (same job as the dev proxy in vite.config.js).
// Set the Vercel environment variable GAS_API_URL to the Apps Script /exec URL.
const ACTIONS = ['authStatus','me', 'login', 'googleLogin', 'visitFormGet', 'visitFormSubmit', 'setupFirstAdmin', 'originalHealth', 'originalList', 'originalSave', 'visitEdit', 'adminEdit', 'uploadFile', 'masterData', 'usersList', 'userSave', 'callHistory', 'aiAsk', 'waVisit', 'waFieldVisit', 'checklistData', 'masterAdd', 'o2cWeekly', 'offerMails','dailyPlan','briefingPreview'];

export const config = { api: { bodyParser: { sizeLimit: '16mb' } }, maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  try {
    if (req.method !== 'POST') throw Error('POST only');
    const url = process.env.GAS_API_URL;
    if (!url) throw Error('Configure GAS_API_URL in the Vercel project settings');
    const p = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (!ACTIONS.includes(p.action)) throw Error('Unknown action');
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ action: p.action, payload: p.payload, token: p.token }),
      redirect: 'follow',
    });
    const text = await r.text();
    let result;
    try { result = JSON.parse(text); } catch { throw Error('Apps Script did not return JSON. Check GAS_API_URL (/exec) and that access is set to Anyone.'); }
    res.status(200).end(JSON.stringify(result));
  } catch (e) {
    res.status(400).end(JSON.stringify({ ok: false, error: e.message }));
  }
}
