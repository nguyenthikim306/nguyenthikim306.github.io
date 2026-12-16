# github-io-site

Landing page + browser service worker that proxies file downloads
(`GET /download/<encoded-target-url>` → streams the target through with a
`Content-Disposition: attachment` header, Range requests preserved,
progress posted back to the page).

## Deploy to GitHub Pages (user site)

1. Create a repo named exactly `<username>.github.io` on GitHub.
2. Push this folder to its `main` branch:
   ```sh
   git init -b main
   git add -A
   git commit -m "Landing page + download proxy service worker"
   git remote add origin https://github.com/<username>/<username>.github.io.git
   git push -u origin main
   ```
3. Repo Settings → Pages → Source: "Deploy from a branch", branch `main`,
   folder `/ (root)` → Save.
4. Open `https://<username>.github.io` and test.

`.nojekyll` disables Jekyll processing so all files ship as-is.

## Notes / limits

- GitHub Pages is static hosting: this is a **browser** service worker, not a
  server-side proxy. Its upstream fetches obey CORS.
- GH Pages cache is `max-age=600` — SW updates propagate within ~10 minutes
  (`skipWaiting` + `clients.claim` make them apply immediately after).
- For local testing: `python3 -m http.server` in this folder, then open
  `http://localhost:8000` (localhost is a secure context, so SW works).
