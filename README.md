# Clean Loop — Netlify email upgrade

This is the **same Clean Loop website layout** with a secure server-side email sender added. By default the server is in DEMO mode and **does not send any messages**.

## Important: this is NOT an ordinary drag-and-drop update

Netlify Functions must be processed by Netlify's build/deploy system. **Use a GitHub-linked Netlify project or Netlify CLI**. Simply dragging the `public` folder or ZIP into Netlify Drop will only deploy the static website, **not the backend email functions**.

## Easiest deployment without terminal: connect GitHub to your existing site

1. Extract this ZIP on your laptop. The folder contains `public/`, `netlify/functions/`, `netlify.toml`.
2. Create a **private** GitHub repository (for example `clean-loop-pilot`) and upload the *contents* of the extracted folder, keeping folder structure. No passwords or secrets should ever be uploaded.
3. In Netlify, open your existing site. Look for **Project configuration → Continuous deployment / Repository → Link repository** or **Create a repo from Netlify**; connect your GitHub repo. (If the menu differs, follow Netlify's current instructions for linking a repository to an existing site.)
4. Make sure the build settings use **Publish directory = `public`**, **Functions directory = `netlify/functions`**, and no build command. `netlify.toml` supplies these settings too.
5. Deploy, then check `https://YOUR-SITE.netlify.app/api/health`. It should show JSON containing `"mode":"demo"`.
6. Check the site in Chrome. The same photo preview and demo confirmation should still work.

**Alternative, no GitHub:** Install Node.js + Netlify CLI, then open a terminal inside this project folder and run `npx netlify-cli login`, `npx netlify-cli link` (select the EXISTING site), and `npx netlify-cli deploy --prod`. Confirm the Netlify CLI sees and packages the functions before testing `/api/health`.

## Next: activate actual TEAM INBOX sending

Create a Resend account at https://resend.com/ . For initial testing, the Resend-provided test sender `onboarding@resend.dev` is generally restricted to sending to **the email you registered with Resend**. For wider sending, verify a sender domain in Resend. Do not use your Gmail password or API key in HTML.

In the **Netlify project → Environment variables**, add the following *server-side* values (do not add to any source files or GitHub):

| Key | Value for first test |
|-----|----------------------|
| `CLEAN_LOOP_MODE` | `pilot` |
| `RESEND_API_KEY` | your private Resend API key |
| `CLEAN_LOOP_FROM` | `onboarding@resend.dev` only for Resend's limited testing (later a sender on your verified domain) |
| `TEAM_INBOX` | your own email registered with Resend for first test |
| `TURNSTILE_SITE_KEY` | your Cloudflare Turnstile site key |
| `TURNSTILE_SECRET_KEY` | your Cloudflare Turnstile secret key |

Create Turnstile keys at https://dash.cloudflare.com/ → Turnstile. Configure your exact Netlify hostname, e.g. `serene-peony-b5690e.netlify.app`. The secret must only be in Netlify environment variables. The public site key is supplied to the browser by `/api/health`.

After setting the environment variables, **trigger a new deployment**. Test `/api/health` again — it should show `"mode":"pilot","ready":true`. Submit **one** test complaint with photos, complete the human check and press Submit. Verify the photos actually arrive in your own inbox (check spam too).

## Municipal corporation mode: only after your teacher/team approves the live pilot

1. Verify the appropriate official sanitation/grievance email with Belagavi City Corporation. **Do not assume a general address is the complaint inbox.**
2. Use your own verified sender domain in Resend. The `resend.dev` testing address will not work for real external recipients.
3. In Netlify environment variables, configure `MUNICIPAL_RECIPIENT` (verified official address), `CLEAN_LOOP_MODE=live`, `ALLOW_MUNICIPAL_SEND=yes`, and keep Resend + Turnstile enabled.
4. Trigger redeploy and check `/api/health` for `"mode":"live","ready":true`.
5. Conduct one teacher-approved real complaint test. Every message still requires a reporter's review, consent, a human verification and a deliberate click on Submit.

**Privacy and scope:** Public visitors can access the form, so use only genuine permitted photos; avoid faces, house numbers and vehicle plates. Do not enter the reporter's home address unless necessary and consented. The function processes the report and sends the photos to the email service/recipient but does not store a report database. Email sending does **not** establish municipal receipt or action. Cloudflare Turnstile is anti-bot protection, not a complete spam-prevention system. For a broader public pilot, add a proper database, moderation, quotas and privacy policy before inviting the general public.

## Code layout

```
public/index.html              # Existing Clean Loop web design + photo resizing & verification
public/favicon.svg            # Site icon
netlify/functions/health.mjs   # Returns safe mode and configured status
netlify/functions/complaints.mjs # Validates, verifies, sends email and photos
netlify.toml                  # Publish dir, function dir, /api redirects
```

The website automatically resizes large images to keep uploads below platform request-size limits. Photo selection itself still supports up to three 5 MB JPG/PNG/WebP images. The upload function enforces ~950 KB **per photo after resizing**. Images are not stored on the server.

Official documentation: https://docs.netlify.com/build/functions/get-started/ | https://docs.netlify.com/build/git-workflows/create-a-repo-from-netlify/ | https://resend.com/docs/send-with-attachments | https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
