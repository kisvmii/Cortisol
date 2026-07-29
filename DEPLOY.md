# Deploying this (static, no server needed)

This folder is just `index.html` + `auth.html` + `local-backend.js`. Any
static host works — pick one:

## Netlify Drop (fastest, no account needed for a quick link)
Go to https://app.netlify.com/drop and drag this folder in. You get a live
URL in seconds. Good for a one-off class demo.

## GitHub Pages (free, stable URL, good if you'll reuse it)
1. Push this folder to a GitHub repo.
2. Repo Settings → Pages → set source to your main branch (root).
3. Your site is live at `https://<you>.github.io/<repo>/auth.html`.

## Vercel / Cloudflare Pages
Either one: "Add project" → point at this folder (or a repo containing it)
→ no build command needed, it's already static → deploy.

## Just testing locally first
Right-click `auth.html` in VS Code → "Open with Live Server" (or any static
file server / `python3 -m http.server`). No `node` command is needed for this
build.

For XAMPP / Apache, place the site in your `htdocs` folder and open:

```
http://localhost/Cortisol%20Application/cortisol/public/index.html
```

Whichever host you pick, make sure `index.html`, `auth.html`, and
`local-backend.js` all end up in the same folder together — they reference
each other by relative path.
