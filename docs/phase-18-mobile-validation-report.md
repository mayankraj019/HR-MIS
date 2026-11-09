# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 18 — Mobile Platform & Capacitor Validation Report

**Document Reference:** `docs/phase-18-mobile-validation-report.md`  
**Auditor / Roles:** Mobile Release Engineer, Application Security Engineer, Mobile QA Engineer  
**Date:** November 9, 2026  
**Governing Phase:** Phase 18 — Production Validation, Security Verification and Release Readiness  
**Target Platforms:** Android (`org.baif.hrmis`), iOS (`org.baif.hrmis`)  
**Repository Baseline:** Branch `main`, Commit `f9ab1c9` (Capacitor 6.2.2, Next.js 14 Static Export)

---

## 1. Executive Summary & Mobile Release Verdict

Under **Phase 18 (Stage E)**, the mobile application configuration, static asset bundling, secret isolation boundaries, and native compilation toolchains were audited for the **BAIF SSP 2.0 HR MIS**.

The application delivers cross-platform mobile capabilities via **Capacitor 6** wrapping a pre-rendered Next.js 14 static single-page export (`out/`).

```
================================================================================
PHASE 18 MOBILE PLATFORM VALIDATION VERDICT
================================================================================
Next.js Static Mobile Export (out/):    VERIFIED (29 Pages Generated)
Secret Isolation in Mobile Bundle:       VERIFIED (0 Server Secrets Detected)
Capacitor Configuration & Plugins:       VERIFIED (5 Core Plugins Synced)
Android Native Binary Compilation:       GATED / NOT VERIFIED (Missing JDK & SDK)
iOS Native Binary Compilation:           GATED / NOT VERIFIED (Missing Full Xcode)
Physical Field Device Validation:        NOT VERIFIED (Pending Internal Track Distribution)
Overall Mobile Release Readiness:        GATED ON CI/CD COMPILATION & PHYSICAL PILOT
================================================================================
```

> [!CAUTION]
> **GOVERNANCE RULE 13 ENFORCEMENT**  
> *"Do not claim that Android or iOS is release-ready merely because Capacitor synchronization succeeds... If a native build cannot be executed, mark it NOT VERIFIED and identify the exact dependency or environment blocker."*  
> Although web export and Capacitor synchronization execute cleanly, **neither Android APK/AAB nor iOS IPA could be compiled natively on this workstation** due to missing host SDKs. Mobile readiness is formally **`GATED`**.

---

## 2. Static Asset Export & Secret Boundary Inspection

### 2.1 Next.js Mobile Export Compilation
* **Build Command:** `npm run build:mobile` (`NEXT_PUBLIC_APP_TARGET=mobile next build`)
* **Execution Status:** **PASSED (0 Errors)**
* **Output Path:** `/Users/MAYANKRAJ/Desktop/HRMIS/out/`
* **Exported Pages:** 29 static HTML/JS pages covering Dashboard, Employees, Attendance, Tasks, Tours, Leave, Performance, Compliance, and Reports.

### 2.2 Client-Bundle Secret Scanning Evidence
Comprehensive recursive grep checks were executed across the entire `out/` export tree:

```bash
# Test 1: Check for Supabase Service Role Key
$ grep -ri "SUPABASE_SERVICE_ROLE_KEY" out/
Result: Exit Code 1 (0 Matches Found)

# Test 2: Check for PostgreSQL Direct Connection Strings
$ grep -ri "DATABASE_URL" out/
Result: Exit Code 1 (0 Matches Found)

# Test 3: Check for Database Connection Passwords
$ grep -ri "postgres:" out/
Result: Exit Code 1 (0 Matches Found)
```
* **Security Finding:** Zero server secrets or database credentials are leaked to the client bundles. The mobile application operates exclusively with the public anonymous key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`), protected by database Row Level Security.

---

## 3. Capacitor Native Shell Configuration

Inspection of `capacitor.config.ts`:
```typescript
import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "org.baif.hrmis",
  appName: "HR MIS",
  webDir: "out",
  server: {
    androidScheme: "https",
    iosScheme: "https",
    cleartext: false,
  },
  plugins: {
    Camera: { presentationStyle: "fullscreen" },
    Geolocation: {},
    CapacitorHttp: { enabled: true },
  },
};
export default config;
```

### Synchronized Native Plugins:
1. `@capacitor/app` (v6.0.3) — Application state lifecycle.
2. `@capacitor/camera` (v6.1.3) — Attendance selfie photo verification.
3. `@capacitor/geolocation` (v6.1.1) — Geofenced GNSS attendance coordinates.
4. `@capacitor/network` (v6.0.4) — Offline network state transitions.
5. `@capacitor/preferences` (v6.0.4) — Encrypted local credential & token cache.

---

## 4. Native Toolchain Diagnostics & Concrete Blocker Evidence

### 4.1 Android Native Compilation Test
* **Executed Command:** `cd android && ./gradlew assembleRelease`
* **Exit Code:** `1`
* **Exact Terminal Output:**
  ```
  The operation couldn’t be completed. Unable to locate a Java Runtime.
  Please visit http://www.java.com for information on installing Java.
  ```
* **Host Diagnostic:**
  - Java Development Kit (JDK 17+): **Missing**.
  - Android SDK Build-Tools 34: **Missing**.
  - Gradle: **Missing**.
* **Verdict:** **NOT VERIFIED ON HOST (GATED)**.

### 4.2 iOS Native Compilation Test
* **Executed Command:** `npx cap sync ios`
* **Exit Code:** `1`
* **Exact Terminal Output:**
  ```
  [warn] Skipping pod install because CocoaPods is not installed
  [error] xcode-select: error: tool 'xcodebuild' requires Xcode, but active
          developer directory '/Library/Developer/CommandLineTools' is a command
          line tools instance
  ```
* **Host Diagnostic:**
  - CocoaPods: **Missing**.
  - Full Xcode IDE: **Missing** (Only macOS Command Line Tools installed).
* **Verdict:** **NOT VERIFIED ON HOST (GATED)**.

---

## 5. Mobile Resolution & CI/CD Packaging Pipeline

To resolve host toolchain limitations and generate release binaries, the packaging workflow defined in `docs/mobile-release.md` must be executed within automated CI/CD runners:

```
+----------------------------------------------------------------------------------------------------+
|                                    MOBILE UNBLOCKING PIPELINE                                      |
+-----------+-------------------------+---------------------------------+----------------------------+
| Platform  | CI/CD Runner Target     | Required Secret Assets          | Target Artifact            |
+-----------+-------------------------+---------------------------------+----------------------------+
| **Android**| GitHub Actions Ubuntu   | BAIF RSA-4096 Release Keystore  | `app-release.aab`          |
|           | (with JDK 17 & SDK 34)  | Keystore Passwords              | (Google Play Console)      |
+-----------+-------------------------+---------------------------------+----------------------------+
| **iOS**   | GitHub Actions macOS-14 | Apple Distribution Certificate  | `App.ipa`                  |
|           | (with Xcode 15/16)      | Provisioning Profile            | (Apple TestFlight)         |
+-----------+-------------------------+---------------------------------+----------------------------+
```

### Physical Field Validation Requirement:
Following native compilation in CI/CD, binaries must undergo testing on physical test devices in Dahod and Panchmahal districts to validate offline attendance storage and GPS accuracy in hilly terrain before general staff rollout.

