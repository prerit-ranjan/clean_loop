const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});
export default async function handler(request) {
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  const rawMode = process.env.CLEAN_LOOP_MODE || 'demo';
  const mode = ['demo', 'pilot', 'live'].includes(rawMode) ? rawMode : 'demo';
  const recipient = mode === 'live' ? process.env.MUNICIPAL_RECIPIENT :
                    mode === 'pilot' ? process.env.TEAM_INBOX : '';
  const emailReady = Boolean(process.env.RESEND_API_KEY && process.env.CLEAN_LOOP_FROM &&
                             recipient && process.env.TURNSTILE_SECRET_KEY && process.env.TURNSTILE_SITE_KEY);
  const approvedLive = mode !== 'live' || (process.env.ALLOW_MUNICIPAL_SEND === 'yes' &&
                       !(process.env.CLEAN_LOOP_FROM || '').endsWith('@resend.dev'));
  return json({ mode, ready: mode === 'demo' ? false : emailReady && approvedLive,
                recipient: mode === 'demo' ? 'No recipient (demo only)' : recipient || 'Not configured',
                turnstileSiteKey: mode === 'demo' ? '' : (process.env.TURNSTILE_SITE_KEY || '') });
}
