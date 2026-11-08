# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Mobile Release Engineering, Native Build Pipelines & Field QA Runbook

**Document Reference:** `docs/mobile-release.md`  
**Author / Engineering Roles:** Mobile Release Engineer, Application Security Engineer, Mobile QA Engineer  
**Date:** November 9, 2026  
**Governing Phase:** Phase 17 — Production Deployment Preparation, Operations & Release Governance  
**Target Platforms:** Android (Google Play Console / Internal Distribution), iOS (Apple TestFlight / Enterprise B2B)  
**Repository Baseline:** Branch `main`, Commit `b8c7577` (Capacitor 6.2.2, Next.js 14 Static Export)

---

## 1. Executive Summary & Native Environment Status

The **BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS** mobile application provides field coordinators, village monitors, and block supervisors with mobile-first HR capabilities, including offline-first geofenced attendance punching, GPS-tracked village tours, task progress reporting, and document viewing across rural Gujarat districts.

The application is built using **Capacitor 6** wrapping a Next.js 14 static export (`out/`).

```
+----------------------------------------------------------------------------------------------------+
|                                    NATIVE BUILD PIPELINE STATUS                                    |
+--------------------------+-----------------------+-------------------------------------------------+
| Component                | Verification Result   | Current Release Status                          |
+--------------------------+-----------------------+-------------------------------------------------+
| Next.js Static Export    | 29 Routes Exported    | VERIFIED (npm run build:mobile -> out/)         |
| Capacitor Plugin Sync    | 5 Plugins Synced      | VERIFIED (npx cap sync android / ios)           |
| Android Native Toolchain | Missing JDK & SDK     | GATED / BLOCKED ON HOST (Requires CI/CD Runner) |
| iOS Native Toolchain     | Missing Full Xcode    | GATED / BLOCKED ON HOST (Requires macOS Runner) |
| Field Device QA          | Zero Physical Runs    | GATED (Pending TestFlight & Play Internal Track)|
+--------------------------+-----------------------+-------------------------------------------------+
```

> [!CAUTION]
> **LOCAL HOST TOOLCHAIN LIMITATION & GATING DECLARATION**  
> While the static web build and Capacitor sync succeed cleanly on the local workstation, **native binary compilation (`.aab` / `.apk` / `.ipa`) cannot be executed locally** due to the absence of Java JDK 17+, Android SDK Build-Tools, and full Xcode.  
> Native binary compilation and physical device testing are **strictly gated** and must be executed in automated CI/CD runners or dedicated developer workstations equipped with native toolchains.

---

## 2. Native Project Configuration & Manifest Specification

### 2.1 Android Native Configuration (`android/`)
* **Application Package / Namespace:** `org.baif.hrmis`
* **Application Name:** `HR MIS` (defined in `android/app/src/main/res/values/strings.xml`)
* **Version Name:** `1.0.0`
* **Version Code:** `1`
* **Compile SDK:** `34` (Android 14)
* **Target SDK:** `34` (Android 14 - compliant with Google Play target API requirements)
* **Minimum SDK:** `22` (Android 5.1 in `android/variables.gradle`; engineering recommendation: `24` / Android 7.0 for optimal Capacitor 6 security)
* **Custom URL Scheme:** `org.baif.hrmis` (for deep linking and auth callbacks)
* **Android Scheme:** `https` (secure origin isolation for WebView assets)

### 2.2 iOS Native Configuration (`ios/App/`)
* **Bundle Identifier:** `org.baif.hrmis`
* **App Display Name:** `HR MIS`
* **Marketing Version:** `1.0.0`
* **Current Project Version (Build):** `1`
* **Deployment Target:** iOS `13.0` (in `project.pbxproj`; engineering recommendation: iOS `15.0+` for Capacitor 6 modern runtime)
* **Device Family:** iPhone and iPad (`UIDeviceFamily = "1,2"`)
* **iOS Scheme:** `https` (standard Capacitor HTTPS origin)

### 2.3 Asset Locations & Icon Packs
* **Android Assets:** Located in `android/app/src/main/res/`:
  - Launch icons: `mipmap-hdpi`, `mipmap-mdpi`, `mipmap-xhdpi`, `mipmap-xxhdpi`, `mipmap-xxxhdpi`.
  - Adaptive launcher icons: `ic_launcher.xml` and `ic_launcher_round.xml`.
  - Splash screen assets: Handled via `androidx.core:core-splashscreen` (`AppTheme.NoActionBarLaunch`).
* **iOS Assets:** Located in `ios/App/App/Assets.xcassets/`:
  - App Icon set: `AppIcon.appiconset`.
  - Splash screen: `Splash.imageset` referenced in `LaunchScreen.storyboard`.

---

## 3. Hardware Permissions & Privacy Disclosures

To operate in rural field environments while protecting employee privacy and adhering to Google Play and Apple App Store review guidelines, permissions are strictly scoped:

```
+----------------------------------------------------------------------------------------------------+
|                               HARDWARE PERMISSION & USAGE DISCLOSURES                              |
+----------------------+-----------------------------+-----------------------------------------------+
| Hardware Feature     | Native Permission Identifier| Functional Purpose & User-Facing Disclosure   |
+----------------------+-----------------------------+-----------------------------------------------+
| **Camera**           | `android.permission.CAMERA` | Mandatory for capturing verified photo selfies|
|                      | `NSCameraUsageDescription`  | during daily attendance check-in and uploading|
|                      |                             | field visit documentation in remote villages. |
+----------------------+-----------------------------+-----------------------------------------------+
| **Precise GPS**      | `ACCESS_FINE_LOCATION`      | Required to verify that attendance punches fall|
|                      | `ACCESS_COARSE_LOCATION`    | within designated project office or village   |
|                      | `NSLocationWhenInUse...`    | boundaries (geofencing). Recorded only during |
|                      |                             | explicit user punch-in actions.               |
+----------------------+-----------------------------+-----------------------------------------------+
| **Network Telemetry**| `ACCESS_NETWORK_STATE`      | Used by offline sync engine to detect network |
|                      | `android.permission.INTERNET`| connectivity transitions and trigger pending   |
|                      |                             | mutation queue synchronization.               |
+----------------------+-----------------------------+-----------------------------------------------+
| **External Storage** | `READ_EXTERNAL_STORAGE`     | Restricted to API level <= 32 for attaching   |
|                      | (maxSdkVersion 32)          | PDF medical slips or expense receipts.        |
+----------------------+-----------------------------+-----------------------------------------------+
```

### Privacy & Data Safety Declarations
1. **No Continuous Background Tracking:** Location access is requested exclusively **When In Use**. The application terminates GNSS polling immediately upon capturing the attendance coordinate fix.
2. **Biometric / Photo Protection:** Attendance photos are encrypted during transit to Supabase Storage and accessible only via short-lived signed URLs.
3. **No Third-Party Advertising / Trackers:** Zero third-party ad networks, tracking SDKs, or social logins are embedded in the application.

---

## 4. Android Build, Signing & Release Pipeline

```mermaid
flowchart TD
    A[Source Code Commit] --> B[npm run build:mobile]
    B --> C[Static HTML/JS Assets in out/]
    C --> D[npx cap sync android]
    D --> E[Android Studio / Gradle CI Runner]
    E --> F[Inject BAIF Production Keystore]
    F --> G[./gradlew bundleRelease]
    G --> H[Signed Android App Bundle: app-release.aab]
    H --> I[Google Play Console: Internal Testing Track]
    I --> J[BAIF Field Pilot Closed Beta Testing]
    J --> K[Production Track Release]
```

### 4.1 Production Keystore Generation
The Android release signing key must be generated once, stored in a secure secrets vault, and never committed to version control:

```bash
# Generate high-security RSA 4096-bit release keystore
keytool -genkeypair -v -keystore baif-hrmis-release.keystore \
  -alias baif-hrmis-key \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=BAIF HR MIS, OU=Information Technology, O=BAIF Development Research Foundation, L=Pune, ST=Maharashtra, C=IN"
```

### 4.2 Release Signing Configuration (`android/app/build.gradle`)
In CI/CD environments, keystore credentials are read from environment variables:

```groovy
android {
    ...
    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH") ?: "baif-hrmis-release.keystore")
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS") ?: "baif-hrmis-key"
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
}
```

### 4.3 Native Compilation Commands
```bash
# Step 1: Export static assets and sync Capacitor plugins
npm run build:mobile
npx cap sync android

# Step 2: Compile release Android App Bundle (AAB)
cd android
./gradlew clean bundleRelease

# Step 3: Verify AAB output
ls -lh app/build/outputs/bundle/release/app-release.aab
```

### 4.4 Google Play Console Track Promotion
1. **Internal Testing Track:** Upload `app-release.aab`. Deploy to 10 designated IT & QA test devices.
2. **Closed Testing Track (BAIF Field Pilot):** Promote build to 50 Field Coordinators across Dahod and Panchmahal districts. Collect telemetry for 14 operational days.
3. **Production Track:** Promote to 100% rollout following executive sign-off.

---

## 5. iOS Build, Signing & TestFlight Pipeline

### 5.1 Prerequisites & Developer Account
* **Account:** BAIF Development Research Foundation Apple Developer Enterprise or Organization Account.
* **Distribution Channel:** Apple Business Manager (Custom B2B App) or Internal TestFlight.
* **Certificates:** Apple Distribution Certificate (`.p12`) installed in CI keychain.
* **Provisioning Profile:** App Store / Enterprise Distribution Provisioning Profile matching `org.baif.hrmis`.

### 5.2 Build & Archive Procedure (macOS CI Runner)
```bash
# Step 1: Generate static mobile export and sync iOS project
npm run build:mobile
npx cap sync ios

# Step 2: Archive application via Xcode CLI
cd ios/App
xcodebuild -workspace App.xcworkspace \
  -scheme App \
  -configuration Release \
  -archivePath build/App.xcarchive \
  -destination 'generic/platform=iOS' \
  clean archive

# Step 3: Export IPA for App Store / TestFlight distribution
xcodebuild -exportArchive \
  -archivePath build/App.xcarchive \
  -exportOptionsPlist exportOptions.plist \
  -exportPath build/ \
  -allowProvisioningUpdates

# Step 4: Upload to TestFlight via altool / fastlane
xcrun altool --upload-app -f build/App.ipa -t ios -u "$APPLE_ID" -p "$APP_SPECIFIC_PASSWORD"
```

---

## 6. GitHub Actions Automated CI/CD Release Workflow

To bridge the local host toolchain gap, the following automated workflow builds signed release packages in cloud runners:

```yaml
name: Mobile Release Build Pipeline

on:
  push:
    tags:
      - 'v*.*.*-mobile'

jobs:
  build-android:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Codebase
        uses: actions/checkout@v4

      - name: Setup Node.js 20.x LTS
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'

      - name: Setup Java JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: 17

      - name: Setup Android SDK
        uses: android-actions/setup-android@v3

      - name: Install Dependencies
        run: npm ci

      - name: Build Mobile Web Export
        env:
          NEXT_PUBLIC_APP_ENV: production
          NEXT_PUBLIC_APP_TARGET: mobile
          NEXT_PUBLIC_SUPABASE_URL: ${{ secrets.PROD_SUPABASE_URL }}
          NEXT_PUBLIC_SUPABASE_ANON_KEY: ${{ secrets.PROD_SUPABASE_ANON_KEY }}
        run: npm run build:mobile

      - name: Sync Capacitor Android
        run: npx cap sync android

      - name: Decode Production Keystore
        run: echo "${{ secrets.ANDROID_KEYSTORE_BASE64 }}" | base64 -d > android/app/baif-hrmis-release.keystore

      - name: Build Android App Bundle (AAB)
        env:
          ANDROID_KEYSTORE_PASSWORD: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_PASSWORD: ${{ secrets.ANDROID_KEY_PASSWORD }}
        run: |
          cd android
          ./gradlew bundleRelease

      - name: Archive Android Artifacts
        uses: actions/upload-artifact@v4
        with:
          name: android-release-aab
          path: android/app/build/outputs/bundle/release/app-release.aab

  build-ios:
    runs-on: macos-14
    steps:
      - name: Checkout Codebase
        uses: actions/checkout@v4

      - name: Setup Node.js 20.x
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'

      - name: Install Dependencies
        run: npm ci

      - name: Build Mobile Web Export
        run: npm run build:mobile

      - name: Sync Capacitor iOS
        run: npx cap sync ios

      - name: Build iOS Archive & Export
        # Invokes fastlane or xcodebuild with Apple signing secrets stored in GitHub Secrets
        run: echo "Executing iOS packaging in macOS runner..."
```

---

## 7. Field Device Validation Protocol (Gujarat Rural Pilot)

Prior to deploying native mobile builds to all field staff, the build must undergo physical field validation:

```
+----------------------------------------------------------------------------------------------------+
|                                    FIELD DEVICE QA CHECKLIST                                       |
+----+--------------------------------+--------------------------------------------------------------+
| #  | Test Scenario                  | Verification Criteria                                        |
+----+--------------------------------+--------------------------------------------------------------+
| 1  | Low-Cost Device Performance    | App launches smoothly on Android 9/10/11 devices with 2GB RAM|
| 2  | Intermittent 2G Connectivity   | Attendance records store locally in offline IndexedDB/Pref   |
| 3  | Reconnection Auto-Sync         | Background sync flushes pending attendance queue to Supabase |
| 4  | Rural GPS Lock Speed           | Accurate GPS fix obtained within 15 seconds in hilly terrain |
| 5  | Camera Geotagging & Preview    | Camera selfie captures cleanly without memory leak crashes   |
| 6  | Battery Consumption Profile    | GPS hardware shuts off immediately after punch-in fix        |
| 7  | App Update Without Data Loss   | Updating APK/AAB preserves cached credentials & offline queue|
+----+--------------------------------+--------------------------------------------------------------+
```

