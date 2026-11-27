// Netlify Function: form validation -> Cloudflare Turnstile -> Resend Email API.
// Only the configured team inbox can receive pilot submissions. Live email is an explicit opt-in.
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});
const emailOK = value => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value || '');
const clean = (value, field, min, max) => {
  const result = String(value || '').trim();
  if (result.length < min || result.length > max) throw new Error(`${field} must be ${min}–${max} characters.`);
  return result;
};
function photoExt(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return '.jpg';
  if (bytes.slice(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return '.png';
  if (bytes.subarray(0,4).toString() === 'RIFF' && bytes.subarray(8,12).toString() === 'WEBP') return '.webp';
  return null;
}
export default async function handler(request) {
  if (request.method !== 'POST') return json({ ok:false, error:'Method not allowed.' }, 405);
  const id = `CL-${new Date().toISOString().slice(0,10).replaceAll('-', '')}-${crypto.randomUUID().slice(0,8).toUpperCase()}`;
  const mode = process.env.CLEAN_LOOP_MODE || 'demo';
  if (mode === 'demo') return json({ ok:true, sent:false, report_id:id });
  if (!['pilot', 'live'].includes(mode)) return json({ ok:false, error:'Invalid server mode.' }, 503);
  const recipient = mode === 'pilot' ? process.env.TEAM_INBOX : process.env.MUNICIPAL_RECIPIENT;
  const from = process.env.CLEAN_LOOP_FROM || '';
  const key = process.env.RESEND_API_KEY;
  if (mode === 'live' && (process.env.ALLOW_MUNICIPAL_SEND !== 'yes' || from.endsWith('@resend.dev'))) {
    return json({ ok:false, error:'Municipal sending is not approved or the sender domain is not verified.' }, 503);
  }
  if (!key || !emailOK(from) || !emailOK(recipient) || !process.env.TURNSTILE_SECRET_KEY) {
    return json({ ok:false, error:'The email system is not configured yet.' }, 503);
  }
  if (Number(request.headers.get('content-length') || 0) > 4_500_000) return json({ ok:false, error:'Photos are too large for this form.' }, 413);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ ok:false, error:'Invalid submission origin.' }, 403);
  let fields;
  try { fields = await request.formData(); }
  catch { return json({ ok:false, error:'Could not read your form. Try smaller photos.' }, 400); }
  try {
    if (fields.get('website')) throw new Error('Submission could not be accepted.');
    if (fields.get('consent') !== 'yes') throw new Error('Please confirm consent.');
    const name = clean(fields.get('reporter_name'), 'Name', 2, 80);
    const email = clean(fields.get('reporter_email'), 'Email', 5, 160);
    if (!emailOK(email)) throw new Error('Enter a valid email address.');
    const location = clean(fields.get('garbage_address'), 'Garbage location', 8, 220);
    const contact = clean(fields.get('contact_address') || '', 'Contact address', 0, 220);
    const issue = clean(fields.get('issue_type'), 'Issue type', 2, 80);
    if (!['Garbage pile','Overflowing bin','Blocked drain','Illegal dumping','Other'].includes(issue)) throw new Error('Choose a valid issue type.');
    const description = clean(fields.get('description'), 'Description', 20, 1200);
    const subject = clean(fields.get('email_subject'), 'Email subject', 8, 170);
    const message = clean(fields.get('email_body'), 'Complaint letter', 80, 4500);
    if (/[\r\n]/.test(subject)) throw new Error('The subject must be a single line.');
    const uploads = fields.getAll('photos');
    if (uploads.length < 1 || uploads.length > 3) throw new Error('Upload 1–3 garbage photos.');
    const attachments = [];
    for (let index=0; index<uploads.length; index++) {
      const file = uploads[index];
      if (!file || typeof file.arrayBuffer !== 'function' || file.size < 50 || file.size > 950 * 1024) throw new Error('Each photo must be under 950 KB after processing.');
      const bytes = Buffer.from(await file.arrayBuffer());
      const ext = photoExt(bytes);
      if (!ext) throw new Error('Only JPG, PNG and WebP photos are allowed.');
      attachments.push({ filename:`clean-loop-photo-${index+1}${ext}`, content:bytes.toString('base64') });
    }
    const token = String(fields.get('turnstile_token') || '');
    if (!token || token.length > 2048) throw new Error('Complete human verification before submitting.');
    const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method:'POST', headers:{'content-type':'application/x-www-form-urlencoded'},
      body: new URLSearchParams({ secret:process.env.TURNSTILE_SECRET_KEY, response:token })
    });
    const verified = await check.json();
    if (!verified.success || (verified.hostname && verified.hostname !== new URL(request.url).hostname)) {
      throw new Error('Human verification failed. Please try again.');
    }
    const fullMessage = [message, '', '---', 'Clean Loop submitted report details', `Reference: ${id}`,
      `Reporter: ${name}`, `Reporter email: ${email}`, `Garbage location: ${location}`,
      `Issue: ${issue}`, `Situation: ${description}`, ...(contact ? [`Contact address: ${contact}`] : []),
      `Attached photos: ${attachments.length}`, '',
      'This is a community-submitted report, not an official complaint tracking number.'].join('\n');
    const sendResult = await fetch('https://api.resend.com/emails', {
      method:'POST', headers: { 'Authorization':`Bearer ${key}`, 'content-type':'application/json', 'Idempotency-Key':id },
      body: JSON.stringify({ from, to:[recipient], reply_to:email, subject, text:fullMessage, attachments })
    });
    if (!sendResult.ok) {
      // Never expose provider account information or keys in public errors.
      return json({ ok:false, error:'Email provider rejected the message. Check Netlify Function logs and sender-domain settings.' }, 502);
    }
    return json({ ok:true, sent:true, report_id:id });
  } catch (error) {
    return json({ok:false,error:error.message || 'Could not process the report.'},400);
  }
}
