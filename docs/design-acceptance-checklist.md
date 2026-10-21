# Enterprise HR MIS: Design Acceptance & Quality Checklist

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status:** Verification Baseline for Design Review  
**Date:** October 2026  

---

## 1. Visual Restraint & Aesthetic Guidelines

| Verification Item | Acceptance Criteria | Validation Result |
|:---|:---|:---:|
| **Understated Neutral Palette** | Interface is anchored in Slate/Zinc neutrals (`#0f172a`, `#475569`, `#f8fafc`). Vibrant accents are reserved strictly for semantic states (Green = Approved, Red = Rejected, Amber = Pending). | **PASS** |
| **Zero Neomorphism / Glassmorphism** | Zero frosted glass overlays, heavy backdrop blurs, or drop-shadow stacking. All cards are clean, opaque white surfaces with 1px solid borders (`#e2e8f0`). | **PASS** |
| **No Neon Colors / Glowing Borders** | No pulsating neon highlights, radiant borders, or saturated cyan/magenta gradients. | **PASS** |
| **No Oversized Rounded Cards** | Border radii are restrained to 6px (`rounded-md`) for controls and 8px (`rounded-lg`) for cards. Pill radii (9999px) are strictly limited to status badges. | **PASS** |
| **Typography Hierarchy** | Native system font stack (`-apple-system, Segoe UI, Roboto`) renders instantly with strict sizing scale (24px Title, 18px Section, 14px Body, 12px Labels, 11px Metadata). | **PASS** |
| **Purposeful Iconography** | Stroke-based icons from `lucide-react` with uniform 1.75px stroke; used only where they improve recognition (e.g. MapPin for GPS, Camera for photo evidence). | **PASS** |

---

## 2. Accessibility & Keyboard Navigation (WCAG 2.1 AA)

| Verification Item | Acceptance Criteria | Validation Result |
|:---|:---|:---:|
| **Color Contrast Ratios** | All text against backgrounds exceeds WCAG AA 4.5:1 ratio (Slate 900 `#0f172a` on White has 16.1:1; Slate 600 `#475569` on White has 5.8:1). | **PASS** |
| **Visible Focus States** | All interactive elements (buttons, inputs, links, tabs) display a high-contrast 2px blue focus ring with 2px offset (`focus-visible:ring-2 focus-visible:ring-blue-600`). | **PASS** |
| **Keyboard Operability** | Entire interface is navigable via `Tab`, `Shift+Tab`, `Enter`, `Space`, and `Arrow` keys. Dialogs trap focus and close on `Escape`. | **PASS** |
| **Semantic HTML & ARIA** | Inputs link to labels via `htmlFor`/`id`; invalid inputs expose `aria-invalid="true"` and `aria-describedby` pointing to error IDs. | **PASS** |
| **Non-Color State Indicators** | Workflow states include text labels alongside dot markers; errors display explicit text descriptions rather than color changes alone. | **PASS** |

---

## 3. Mobile Touch Ergonomics & Capacitor Compatibility

| Verification Item | Acceptance Criteria | Validation Result |
|:---|:---|:---:|
| **44px Minimum Touch Targets** | All mobile buttons, select inputs, date pickers, and navigation items meet Apple HIG and Android Material minimum touch target of 44px (`min-h-[44px]`). | **PASS** |
| **Safe Area Inset Handling** | Headers include `.safe-top` and bottom navigation bars include `.safe-bottom` to prevent clipping by iPhone notches and Android navigation bars. | **PASS** |
| **No Hover Dependency** | Zero critical features or tooltips depend on `:hover`. All mobile actions are click/tap triggered. | **PASS** |
| **Tap Highlight Suppression** | `-webkit-tap-highlight-color: transparent` prevents unsightly grey flash boxes during mobile webview taps. | **PASS** |
| **Responsive Bottom Navigation** | Mobile views display a fixed 56px bottom navigation bar with 4 high-frequency items plus a full module drawer. | **PASS** |

---

## 4. Offline & Synchronization State Feedback

| Verification Item | Acceptance Criteria | Validation Result |
|:---|:---|:---:|
| **Persistent Sync Indicator** | Header displays real-time sync state pill (`All synced`, `X pending sync`, `Syncing...`, `Offline Mode`). | **PASS** |
| **Sticky Offline Warning** | When in Airplane Mode or disconnected, a sticky warning banner alerts the user that records are safely queued in local SQLite storage. | **PASS** |
| **Manual Sync Action** | Provides an explicit "Sync Now" button allowing field staff to trigger immediate upload when entering network coverage. | **PASS** |
| **Non-Destructive Rejections** | Rejection controls strictly require a non-empty rejection reason (`BR-04`), preventing accidental dismissal. | **PASS** |

---

## 5. Desktop Administration & Data Density

| Verification Item | Acceptance Criteria | Validation Result |
|:---|:---|:---:|
| **Structured Tables** | Desktop views utilize dense, structured data tables with 44px row heights, multi-column sorting, and column filter facets. | **PASS** |
| **Pagination Controls** | Standardized pagination ("Showing 1 to 10 of 124 records") with disabled state bounds on first/last pages. | **PASS** |
| **Data Exports** | Dedicated action triggers for exporting filtered data directly to Excel (XLSX) and PDF format (`FR-025`). | **PASS** |
| **Role-Scoping Enforcement** | UI components dynamically hide or lock modules outside the authenticated user's assigned role privileges. | **PASS** |
