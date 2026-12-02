# Bujhar Coaching Centre — Android APK Project

## How to Build the APK on GitHub

1. Extract this ZIP file (`bujhar-coaching-centre-app.zip`).
2. Create a new repository on GitHub (e.g., `bujhar-coaching-centre-app`).
3. Upload all extracted files and folders to the repository root:
   - `.github/workflows/build-apk.yml`
   - `capacitor.config.json`
   - `package.json`
   - `www/` (`index.html`, `app.js`, `firebase-sync.js`, `styles.css`, `logo.svg`)
   > **Note:** On GitHub Web UI, if `.github` is hidden on your phone/PC, either enable "Show Hidden Files" before uploading, or create `.github/workflows/build-apk.yml` manually via **Add file -> Create new file** and paste its contents.
4. Open the **Actions** tab in GitHub -> select **Build Bujhar Coaching Centre APK** -> click **Run workflow**.
5. Once the workflow finishes with a green checkmark, scroll down to **Artifacts** and download **`Bujhar-Coaching-Centre-APK`**.
6. Extract the downloaded artifact to get **`Bujhar-Coaching-Centre.apk`** (~18-20 MB, Android 7.0+ compatible, shareable via WhatsApp & Bluetooth).

## Firebase Online/Offline Setup
- Log in as **Admin** (`9000000001` / `admin123`).
- Go to **Users & Firebase** tab.
- Paste your **Firebase Realtime Database URL** (e.g., `https://your-project-default-rtdb.firebaseio.com`) and click **Save Firebase Settings**.
- When offline, all Attendance, Homework, and Fee entries stay queued on the device and automatically sync to Firebase once back online.
