# Inglês no dia a dia

The app is a static GitHub Pages site with two Vercel API functions:

- `/api/translate` calls the Anthropic API for translation and study tips.
- `/api/assessment` verifies Supabase users, scores tests server-side, saves progress, awards app-issued certificates, exports progress, and deletes accounts.

The app offers original, untimed 10-question tests for A1, A2, B1, B2, and C1-inspired learning milestones. The pass mark is 80% (8/10); learners may retake tests. Certificates are app-issued and non-accredited. These short vocabulary, grammar, and reading tests do not establish full language proficiency or equal an official CEFR exam.

The interface defaults to Brazilian Portuguese and can be switched to English. The selected language is remembered in that browser; new visitors start in Portuguese.

## GitHub Pages + Vercel + Supabase setup

1. Push the project to a GitHub repository. `index.html` is the Pages entry point. The `api` directory contains Vercel Functions.
2. In GitHub **Settings → Pages**, publish from the repository branch and root folder.
3. Create a Supabase project. In its SQL Editor, run `supabase/schema.sql`.
4. Run the local `supabase/seed.sql` in the SQL Editor to load the private answer key. This file is intentionally ignored by Git; do not commit it to a public repository. Then run `supabase/lessons.sql` to load the lessons, and `supabase/topics.sql` to tag each question for revision hints. Run `supabase/schema.sql` again first, since it adds the topic column. Learners unlock each level by completing its lessons and passing the test before it.
5. In Supabase **Authentication → URL Configuration**, set the site URL and add the full GitHub Pages URL (including the repository path) to the allowed redirect URLs. Email confirmation and password reset use this redirect. If a signup confirmation link expires, the app lets the user request a new one from the sign-in dialog.
6. Import the same GitHub repository into Vercel and deploy from its root.
7. Add these Vercel environment variables for Production (and Preview if needed):
   - `ANTHROPIC_API_KEY`: API key from the Anthropic Console.
   - `ANTHROPIC_MODEL` (optional): defaults to `claude-haiku-5-5`.
   - `ALLOWED_ORIGINS`: exact browser origins, comma-separated. Example: `https://your-user.github.io`. Do not include paths. For local preview, you can also add `http://127.0.0.1:4173`.
   - `SUPABASE_URL`: project URL, such as `https://your-project.supabase.co`.
   - `SUPABASE_ANON_KEY`: Supabase publishable/anon key. This is also used in the page configuration and is not a service-role secret.
   - `SUPABASE_SECRET_KEY`: Supabase secret API key for server-side requests; keep it only in Vercel. The app sends this key in the `apikey` header, not as a bearer token.
   - `ASSESSMENT_TOKEN_SECRET`: a private random secret of at least 32 characters. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
8. In `index.html`, replace the `supabase-url` and `supabase-anon-key` meta-tag placeholders with the project URL and publishable/anon key. Replace `translation-api-url` with `https://your-vercel-project.vercel.app/api/translate`.
9. Before publishing, review the owner and privacy-contact details in `privacy.html`, confirm its descriptions match your provider settings, and obtain any legal review you need. Account signup requires the user to check the privacy-notice consent box; the accepted notice version and timestamp are saved in Supabase Auth user metadata.
10. Commit and push `index.html` and `privacy.html`; let GitHub Pages and Vercel redeploy. Confirm the Vercel environment variables are set before trying account, test, or translation features.

The question bank is read only by Vercel using the service-role key. Row-level security prevents browser clients from reading answer keys or inserting scores/certificates. The signed, expiring test token binds a test to its signed-in user.

## Local API tests

Use Node.js to run the endpoint tests without making real Anthropic or Supabase requests:

```sh
node --test tests/*.test.mjs
```

## Privacy and public launch checklist

- Anthropic API usage is billed separately from a Claude subscription. Configure an API spending budget or alert.
- Text entered for translation or a study tip is sent to Anthropic. Translation text is not stored by this app.
- Account email, display name, test attempts, and issued certificates are stored in Supabase. Users can download their progress or request account deletion in the app.
- `privacy.html` is a project template, not legal advice. Fill in the app owner's real contact information and verify the data-processing descriptions before launch.
- Configure Vercel Firewall rate limiting for `/api/translate` and `/api/assessment`. CORS origin checks and input limits are not abuse prevention; non-browser clients can call public endpoints directly.
- Never put `ANTHROPIC_API_KEY`, `SUPABASE_SECRET_KEY`, or `ASSESSMENT_TOKEN_SECRET` in HTML, GitHub, or committed files. If a secret is exposed, revoke and replace it.
