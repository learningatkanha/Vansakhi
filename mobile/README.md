# Vansakhi Android app

A thin Android shell around the live site (https://vansakhi.vercel.app). Every update pushed to the website
reaches the app straight away; the app itself only needs rebuilding when something in this `mobile` folder changes.

What the app adds that a website can't do on Android:

- **🎤 Speak** in journal entries: the phone turns speech into text **on the device** (Hindi or English), like
  WhatsApp's transcripts. Nothing is sent anywhere. (The speech add-on is patched to work offline only: see
  `patches/`.) The first time, the phone may need its offline speech pack: Settings → Google → Voice →
  Offline speech recognition → download Hindi and English (India).
- The phone's Back button goes back a page.

## How the app gets built

GitHub builds it automatically (`.github/workflows/android.yml`) whenever this folder changes, or by hand from
GitHub → Actions → "Android app" → "Run workflow". The finished file appears on the release page called
**Android app** (GitHub → Releases) as `Vansakhi.apk`. Download it on an Android phone, open it, and allow
"install unknown apps" if asked. Updates install over the old app.

## The signing key

Every version must be signed with the same key, or phones refuse the update. The key is **not** in the code.
It lives in four GitHub secrets (Settings → Secrets and variables → Actions): `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. A copy of the key and a sheet with
these values is kept outside the code (Forest Documentation Software → "Vansakhi app key"). Keep a backup: if the key is lost, the
team has to uninstall and reinstall the app once.
