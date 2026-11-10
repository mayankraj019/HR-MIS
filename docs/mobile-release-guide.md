# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Native Mobile Release & Storage Antivirus Deployment Guide

**Document Reference:** `docs/mobile-release-guide.md`  
**Governing Roles:** DevOps Engineer, Mobile Application Engineer, Security Architect  
**Associated Requirements:** `REQ-MOB-01`, `REQ-MOB-02`, `REQ-SEC-01`  
**Last Updated:** November 10, 2026  

---

## 1. Overview & Architecture

The BAIF SSP 2.0 HR MIS mobile applications are built using Next.js 14 App Router statically exported to HTML/CSS/JavaScript and wrapped within native runtime containers using **Capacitor 6**:
* **Package / Application ID:** `org.baif.hrmis`
* **Target Android SDK:** API Level 34 (Android 14)
* **Minimum Android SDK:** API Level 22 (Android 5.1)
* **iOS Target:** iOS 14.0+
* **Automated CI/CD:** `.github/workflows/mobile-release.yml`

---

## 2. Android Keystore Generation & Secret Management

To publish release APKs and Android App Bundles (`.aab`) to the Google Play Store, the binary must be signed with BAIF's official release certificate.

### 2.1 Generating the Production Keystore

Run the following command in a secure terminal (outside version control):

```bash
keytool -genkey -v \
  -keystore baif-hrmis-release.keystore \
  -alias baif-hrmis \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -dname "CN=BAIF Development Research Foundation, OU=Swayamshree Project, O=BAIF, L=Pune, ST=Maharashtra, C=IN"
```

> [!CAUTION]
> Never commit `baif-hrmis-release.keystore` into the Git repository. Store the `.keystore` file and its passwords in the organization's secure password manager (e.g., 1Password, Bitwarden, or AWS Secrets Manager).

### 2.2 Base64 Encoding for GitHub Secrets

Convert the keystore file to a base64 string for CI/CD injection:

```bash
# macOS
base64 -i baif-hrmis-release.keystore | tr -d '\n' > keystore_base64.txt

# Linux
base64 -w 0 baif-hrmis-release.keystore > keystore_base64.txt
```

### 2.3 Required GitHub Actions Repository Secrets

Navigate to **GitHub Repository -> Settings -> Secrets and variables -> Actions** and configure:

| Secret Name | Description | Example / Format |
|---|---|---|
| `ANDROID_KEYSTORE_BASE64` | Base64-encoded content of `.keystore` | `MIIKVgIBAzCC...` |
| `KEYSTORE_PASSWORD` | Password protecting the keystore file | Secret passphrase |
| `KEY_ALIAS` | Private key alias inside the keystore | `baif-hrmis` |
| `KEY_PASSWORD` | Password protecting the key alias | Secret passphrase |
| `NEXT_PUBLIC_SUPABASE_URL` | Staging or Production Supabase URL | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public client anonymous JWT key | `eyJhbGciOi...` |

---

## 3. Automated Mobile Release Workflow

The GitHub Actions workflow `.github/workflows/mobile-release.yml` triggers automatically on:
1. Pushing a version tag (`v*.*.*`)
2. Manual execution via **GitHub Actions -> Mobile App Release Pipeline -> Run workflow**

### 3.1 Android Build Job Output
* Produces signed/unsigned APK: `android/app/build/outputs/apk/release/app-release.apk`
* Produces signed/unsigned Android App Bundle: `android/app/build/outputs/bundle/release/app-release.aab`
* Uploaded as artifact: `android-release-binaries` (retention: 14 days)

### 3.2 Google Play Console Publishing Checklist
1. Log in to [Google Play Console](https://play.google.com/console).
2. Create or select application: **BAIF SSP 2.0 HR MIS** (`org.baif.hrmis`).
3. Under **Testing -> Internal testing**, create a new release and upload `app-release.aab`.
4. Review declarations:
   * **Location Permission:** Foreground GNSS required for attendance clock-in within office geofences and advisory field locks.
   * **Camera Permission:** Required for KYC document uploads, field visit photographic evidence, and attendance proof.

---

## 4. iOS TestFlight & App Store Deployment

### 4.1 Prerequisites
* Apple Developer Program Account for BAIF Development Research Foundation.
* Team ID and App Store Connect API Key.
* Bundle ID: `org.baif.hrmis`.

### 4.2 Local or Cloud macOS Archive
1. In Xcode on macOS:
   ```bash
   npm run build:mobile
   npx cap sync ios
   npx cap open ios
   ```
2. Select target **App** and destination **Any iOS Device (arm64)**.
3. Select **Product -> Archive**.
4. Click **Distribute App -> App Store Connect -> Upload** for TestFlight distribution.

---

## 5. Supabase Storage ClamAV Antivirus Edge Webhook

To protect managerial staff from malicious files uploaded via KYC or field attachments, all uploads to Supabase Storage are inspected before managerial download.

### 5.1 Architecture

```
User App (Client)
   │
   ├── [1. Client-Side Pre-Check: Magic Bytes & Extension Match]
   ▼
Supabase Storage (hr-documents / attendance-photos)
   │
   ├── [2. OBJECT_CREATED Event Trigger]
   ▼
Supabase Edge Function (storage-antivirus-scan)
   │
   ├── [3. Stream bytes to ClamAV TCP / REST API]
   │
   ├── [4a. Clean] ──────► Log to system_activity_logs (CLEAN)
   │
   └── [4b. Infected] ───► Move to 'quarantine' bucket
                         ► Delete from active bucket
                         ► Update status = 'ARCHIVED'
                         ► Log SECURITY_EVENT to audit log
```

### 5.2 Deploying the Edge Function

Using the Supabase CLI:

```bash
# Link to project (staging or production)
supabase link --project-ref ubkrrwqfidedlvdgmwxj

# Deploy edge function
supabase functions deploy storage-antivirus-scan --no-verify-jwt

# Set environment variables
supabase secrets set \
  CLAMAV_HOST="clamav.internal" \
  CLAMAV_PORT="3310" \
  STORAGE_SCANNER_WEBHOOK_SECRET="<generated-random-secret>"
```

### 5.3 Configuring Supabase Storage Webhook

In the Supabase Project Dashboard:
1. Go to **Database -> Webhooks -> Create a new webhook**.
2. **Name:** `Storage Antivirus Object Created Scanner`
3. **Table:** `storage.objects`
4. **Events:** Check `INSERT`
5. **Webhook Type:** `Supabase Edge Function`
6. **Edge Function:** `storage-antivirus-scan`
7. **HTTP Headers:** `x-webhook-secret: <STORAGE_SCANNER_WEBHOOK_SECRET>`
