# MONKEY EARTH — multiplayer VR movement game website

Static site for MONKEY EARTH by Zaven Games Co, plus the small serverless API
that runs the Meta account login. It works on Vercel as it is.

- Live site: https://monkey-earth-website.vercel.app
- Repository: https://github.com/phoenicvr/monkey-earth-website

## Files

```
website/
├── index.html          main landing page for Classic multiplayer gameplay and separate game modes
├── account.html        Meta sign in and read only player profile
├── privacy.html        Privacy Policy
├── terms.html          Terms of Service
├── styles.css          all styles
├── main.js             menu, header state, scroll reveal
├── account.js          Meta sign in answer, profile rendering
├── api/                Vercel functions (server side)
│   ├── _lib.js         Meta and PlayFab calls, session cookie, profile
│   ├── profile.js      GET  /api/profile
│   └── auth/
│       ├── logout.js   POST /api/auth/logout
│       └── meta/
│           ├── start.js     GET  /api/auth/meta/start
│           └── callback.js  POST /api/auth/meta/callback
├── vercel.json         Vercel config (clean URLs, headers, asset caching)
└── assets/             logo, globe mark, favicons
```

The legal pages describe the main multiplayer experience and the optional Earth and Sandbox modes.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
cd website
python -m http.server 4321
```

Then open http://127.0.0.1:4321

A plain file server has no `/api` functions, so the account page shows a note
instead of the sign in button. Use `vercel dev` to run the API locally.

## Account login ("Login with Meta")

The flow is the Meta account linking flow:

1. The user clicks **Login with Meta**. `/api/auth/meta/start` sends them to
   `https://auth.oculus.com/sso/?redirect_uri=...&organization_id=...`.
2. Meta signs them in and sends them back to `/account` with a code in the URL
   fragment.
3. `account.js` sends that fragment to `/api/auth/meta/callback`. The server
   swaps the code for an OAuth token (`graph.oculus.com/sso_authorize_code`),
   takes the Meta user id from the answer (`org-scoped_id`), asks
   `graph.oculus.com/me` for the alias, and sets a signed cookie. If `/me`
   gives no id, the `org-scoped_id` is used, and if `/me` fails the sign in
   still works.
4. The server finds the PlayFab player: it calls
   `Server/LoginWithServerCustomId` with `meta_<meta id>` (`CreateAccount:
   false`), the Server Custom ID that the game's CloudScript puts on the
   account. Then it checks the Player Read-Only Data key `MetaId` again
   before it shows anything. No Title Data is used.
5. The page shows the name, PlayFab ID, colour, role, items and ban status.
   Every call is read only. The website never writes to PlayFab.

### Settings (Vercel → Project → Settings → Environment Variables)

| Name | What it is |
| --- | --- |
| `META_APP_ID` | App ID from the Meta Developer Dashboard (Development → API) |
| `META_APP_SECRET` | App secret from the same page |
| `META_ORGANIZATION_ID` | Your Meta Quest organization ID |
| `PLAYFAB_TITLE_ID` | PlayFab title ID |
| `PLAYFAB_SECRET_KEY` | PlayFab title secret key (Game Manager → Title settings → Secret Keys) |
| `ACCOUNT_SESSION_SECRET` | Any long random string; it signs the login cookie |
| `META_SSO_REDIRECT_URI` | Optional. Defaults to `https://<your domain>/account` |

### Meta Developer Dashboard

1. Open the app, then **Team → SSO**.
2. Submit your login URI: `https://<your domain>/account`.
   It must be exactly the URL of the account page.
3. Make sure the app can use account linking for its whole audience
   (the Data Use Checkup must be complete).

### PlayFab

1. Upload `CloudScript/AccountCloudScript.js` into the same live CloudScript
   revision as `EconomyCloudScript.js` and `ModerationCloudScript.js`.
2. Nothing else is needed. The handler `LinkMetaId` writes the Read-Only Data
   key `MetaId` and the colour, and links the Server Custom ID
   `meta_<meta id>` to the account. Nothing new goes into Title Data.
   A build from before this change wrote one Title Data key per player
   (`MetaId_<meta id>`). The website still reads such a key until the player
   starts the new game build once, which links the login id. After that the
   old Title Data keys can be deleted.

### Game

`MetaAccountLink.cs` starts the Meta SDK on a Quest build, gets the Meta user
id from `Users.GetLoggedInUser()`, turns it into the org-scoped id with
`Users.GetOrgScopedID()`, and sends that to `LinkMetaId` once PlayFab is
logged in. It makes its own object at start, so no scene edit is needed.
The org-scoped id is the id the website gets from account linking, so the two
sides match.
The colour it sends with the link is the colour saved on that device
(`PlayerPrefs` key `Colour`), so the website shows the colour of the last save.

## Deploy on Vercel

1. Push this folder to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Set **Root Directory** to `website`.
4. Framework preset: **Other**. Build command: none. Output directory: `.`
5. Add the settings above, then deploy.

## Deploy on GitHub Pages

1. Push the repository to GitHub.
2. Choose **Settings → Pages**.
3. Source: **Deploy from a branch**, branch `main`, folder `/website`.
4. Save.

GitHub Pages serves static files only. The account page needs the Vercel API.

## Things to update

- **Store link.** The "Play on Meta Quest" and "Play in VR" buttons open the Meta Horizon Store page:
  `https://www.meta.com/en-gb/experiences/monkey-earth/1535874816266509/`
  If the store URL changes, update the button `href` in `index.html`, `privacy.html`, `terms.html` and `account.html`.
- **Email address.** `zavenvr@gmail.com` is used in the footer and the Play section.
- **Open Graph image.** To show a preview card on social sites, add `og:image` with a full URL.
