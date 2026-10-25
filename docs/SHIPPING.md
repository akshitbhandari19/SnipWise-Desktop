# Shipping SnipWise to other people

The Windows test bundle (`Start-SnipWise-Test.cmd`) runs a private copy of the
account API on your PC and connects it straight to your Neon database. That is
fine for you and impossible to ship: everyone would need your database
password. A shippable build has three parts:

1. **One hosted API** that holds the database credential as a server secret.
2. **A Google OAuth consent screen in production**, so anyone can sign in.
3. **A release `SnipWise.exe`** with the API address and Google client baked
   in, so people just double-click it.

Clipboard content never touches the API in any of this. It only handles
accounts, devices and entitlements. Encrypted clips go straight from each PC to
the user's own Google Drive.

## Why you see "Access blocked: Snipwise-Desktop has not completed the Google verification process"

Your OAuth consent screen is in **Testing** mode. In Testing, only Google
accounts on the test-user list can sign in, and everyone else gets
`Error 403: access_denied`.

**To test sync today (2 minutes):**

1. Open [Google Cloud Console → Google Auth Platform → Audience](https://console.cloud.google.com/auth/audience)
   for the project that owns the Desktop OAuth client.
2. Under **Test users**, click **Add users** and add every Google account you
   will test with (for example `akshitbhandaricodes@gmail.com` and your second
   account). Up to 100 are allowed.
3. Try **Continue with Google** again. You will see an "unverified app" warning
   screen; choose **Continue**. That warning is expected in Testing.

**To let anyone sign in (before launch):**

1. In **Branding**, set the app name, support email, logo, a homepage, a privacy
   policy URL and a terms URL on a domain you own. Verify that domain in Google
   Search Console.
2. In **Audience**, click **Publish app** (Testing → In production).
3. SnipWise asks only for `openid`, `email` and `drive.appdata`. All three are
   **non-sensitive** scopes, so Google needs brand verification only (usually a
   few days), not a security assessment. Do not add broader Drive scopes, or
   that changes.

## You only run the launcher once

`Start-SnipWise-Test.cmd` is needed only the first time (to save the Neon
connection string and Google client details in your Windows profile). After
that, double-click `SnipWise.exe`, or let it start with Windows: it starts the
local account API itself, restarts it if it stops, and the API creates or
updates its database tables on startup.

## If sign-in says "account service is not ready" or "account unavailable"

The API is running but its database has no SnipWise tables. This happens when
the launcher was given the connection string of a different Neon branch (for
example `main` instead of `development`). Either:

- run `Reset-SnipWise-Test.cmd`, then `Start-SnipWise-Test.cmd`, and paste the
  **development** branch connection string (Neon → Connect → branch
  `development`, database `snipwise`, pooled); or
- restart SnipWise: the API now applies any missing tables itself on startup.

The launcher now stops with the exact reason, and the app shows it too.

## Testing sync end to end

Do this on two Windows profiles or two PCs, after adding both Google accounts
(or one account on both machines) as test users.

1. **PC A:** Settings → **Continue with Google** → consent in the browser →
   SnipWise shows 24 recovery words. Write them down, tick the box, **Finish
   sign-in**. The title-bar pill changes from *Sync off* to a sync status.
2. If the pill says **Connect Drive**, click it and approve the Drive
   permission.
3. Copy a few clips (text and an image), put one in a folder, and press the pill
   (*Sync now*). It should say how many changes went up. You can also sync one
   folder (cloud icon on the folder in the sidebar) or one clip (card menu → *Sync
   this clip*).
4. **PC B:** install the same build, **Continue with Google** with the same
   account. SnipWise asks for your recovery words (the vault already exists);
   enter them and **Unlock**. Press *Sync now*: the clips and folder from PC A
   appear, including the image.
5. Edit or pin a clip on B, sync, then sync A. The change appears on A.
6. Failure checks: turn Wi-Fi off and copy (capture still works, the pill shows
   *Sync failed · Retry* only if you press it), turn Wi-Fi back on and retry.

While testing with the local API, both PCs must reach the same API. A second PC
cannot reach `127.0.0.1` on your machine, so real two-PC testing needs the
hosted API below. A second Windows user profile on the same PC can use the
local test bundle.

## 1. Host the API (Fly.io example)

```bash
fly auth login
fly launch --no-deploy --copy-config --config infra/fly/api.fly.toml
fly secrets set --config infra/fly/api.fly.toml SNIPWISE_DATABASE_URL="postgresql://…neon…/snipwise?sslmode=require" SNIPWISE_GOOGLE_CLIENT_ID="…apps.googleusercontent.com"
fly deploy --config infra/fly/api.fly.toml
curl https://snipwise-api.fly.dev/readyz
```

Use a Neon **production** branch (not `development`). The API creates and
updates its tables on startup, so no separate migration step is needed. The API listens on `PORT`, forces
HTTPS at Fly's edge, and rate-limits sign-in attempts per client IP using
`Fly-Client-IP`. Railway or Render work the same way: set the same environment
variables and use `infra/dockerfiles/api.Dockerfile`.

## 2. Build the release app

```bash
SNIPWISE_RELEASE_API_URL=https://snipwise-api.fly.dev \
SNIPWISE_RELEASE_GOOGLE_CLIENT_ID=…apps.googleusercontent.com \
SNIPWISE_RELEASE_GOOGLE_CLIENT_SECRET=… \
SNIPWISE_RELEASE_VERSION=0.2.0 \
bash scripts/package-windows-release.sh
```

`dist/SnipWise-0.2.0/` then contains `SnipWise.exe` and `www/`. Double-clicking
`SnipWise.exe` is enough: no launcher, no local API, no database credential.
Google treats a Desktop OAuth client secret as non-confidential (the sign-in
uses PKCE and a loopback redirect), so baking it into the app is the documented
pattern for installed apps.

## 3. Still required before a public launch

- **Code signing.** Unsigned `.exe` files trigger SmartScreen warnings. Buy an
  OV or EV code-signing certificate (or use Azure Trusted Signing) and sign
  `SnipWise.exe` in CI.
- **Installer and updates.** Wrap the bundle in an installer (Inno Setup or
  WiX/MSIX) that installs per-user, adds a Start-menu entry, bundles the
  WebView2 bootstrapper, and offers start-with-Windows. Add an update check.
- **macOS** is a separate milestone (`PROJECT.md` §12 phase 2).
- **Privacy policy and terms** on your domain (also needed for Google).
- **Run the private beta** in `docs/PRODUCT-ENGINEERING-PLAN.md` before charging.
