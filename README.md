# MONKEY EARTH — website

Static site for MONKEY EARTH. No build step. It works on Vercel and on GitHub Pages as it is.

- Live site: https://monkey-earth-website.vercel.app
- Repository: https://github.com/phoenicvr/monkey-earth-website

## Files

```
website/
├── index.html          landing page
├── privacy.html        Privacy Policy
├── terms.html          Terms of Service
├── styles.css          all styles
├── main.js             menu, header state, scroll reveal
├── vercel.json         Vercel config (clean URLs, headers, asset caching)
└── assets/             logo, globe mark, favicons
```

The legal pages use the text in `Resources/legal_terms_and_privacy.txt`.
The text before the `---` line is the Privacy Policy. The text after it is the Terms of Service.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
cd website
python -m http.server 4321
```

Then open http://127.0.0.1:4321

## Deploy on Vercel

1. Push this folder to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Set **Root Directory** to `website`.
4. Framework preset: **Other**. Build command: none. Output directory: `.`
5. Deploy.

## Deploy on GitHub Pages

1. Push the repository to GitHub.
2. Choose **Settings → Pages**.
3. Source: **Deploy from a branch**, branch `main`, folder `/website`.
4. Save.

## Things to update

- **Store link.** The "Play on Meta Quest" and "Play in VR" buttons open the Meta Horizon Store page:
  `https://www.meta.com/en-gb/experiences/monkey-earth/1535874816266509/`
  If the store URL changes, update the button `href` in `index.html`, `privacy.html` and `terms.html`.
- **Email address.** `zavenvr@gmail.com` is used in the footer and the Play section.
- **Open Graph image.** To show a preview card on social sites, add `og:image` with a full URL.
