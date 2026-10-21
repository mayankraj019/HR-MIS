# Enterprise HR MIS: UI/UX Design System Specification

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status:** Approved UI/UX Design System Baseline  
**Date:** October 2026  

---

## 1. Design Philosophy & Visual Principles

The Enterprise HR MIS design system adheres to a philosophy of **restrained enterprise utility, high contrast, and Apple iOS-inspired functional clarity**:

1. **Understated & Purposeful**: Visual decoration is minimized. Every border, color tint, and icon exists solely to communicate hierarchy, state, or affordance.
2. **Zero Neomorphism / Zero Glassmorphism**: Blurry glass layers, glowing neon borders, heavy gradient cards, and decorative drop-shadows are strictly forbidden. Backgrounds are clean, opaque surfaces.
3. **Restrained Semantic Palette**: Colors are reserved for meaningful status indicators (Active/Approved, Pending/Sync, Error/Rejected). Neutral slate tones dominate chrome and data displays.
4. **Desktop Information Density vs. Mobile Touch Ergonomics**:
   - Desktop views prioritize structured data tables, compact filters, keyboard navigation, and side-by-side data layouts.
   - Mobile views prioritize 44px+ touch targets, single-column workflows, and thumb-accessible bottom app bars.
5. **Universal Accessibility (WCAG 2.1 AA)**: Minimum text contrast ratio of 4.5:1, visible 2px focus rings (`focus-visible:ring-2 focus-visible:ring-blue-600`), and zero reliance on color alone to communicate state.

---

## 2. Design Tokens

### 2.1. Color Palette

```
/* Neutral Chrome & Text Scales */
--canvas:            #f8fafc (slate-50)   /* Page background */
--surface-card:      #ffffff (white)      /* Card and table background */
--surface-subtle:    #f1f5f9 (slate-100)  /* Table headers and muted containers */
--text-primary:      #0f172a (slate-900)  /* Main headlines and data values */
--text-secondary:    #475569 (slate-600)  /* Sub-labels and metadata */
--text-muted:        #94a3b8 (slate-400)  /* Placeholder text and timestamps */
--border-subtle:     #f1f5f9 (slate-100)  /* Inner divider lines */
--border-default:    #e2e8f0 (slate-200)  /* 1px Card and input borders */
--border-hover:      #cbd5e1 (slate-300)  /* Hover state borders */

/* Brand & Interactive */
--brand-primary:     #0f172a (slate-900)  /* Primary action buttons */
--brand-primary-hover:#1e293b (slate-800)
--focus-ring:        #2563eb (blue-600)   /* 2px accessible focus outline */

/* Semantic Status Colors */
--status-approved-bg: #ecfdf5 (emerald-50)  --status-approved-text: #065f46 (emerald-800)
--status-pending-bg:  #eff6ff (blue-50)     --status-pending-text:  #1e40af (blue-800)
--status-warning-bg:  #fffbeb (amber-50)    --status-warning-text:  #92400e (amber-800)
--status-rejected-bg: #fef2f2 (red-50)      --status-rejected-text: #991b1b (red-800)
--status-neutral-bg:  #f1f5f9 (slate-100)   --status-neutral-text:  #334155 (slate-700)
```

### 2.2. Typography

The design system utilizes the native system font stack (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`) to ensure instant zero-latency rendering and native platform feel on iOS, Android, and macOS/Windows.

| Scale Token | Font Size | Line Height | Font Weight | Standard Usage |
|:---|:---:|:---:|:---:|:---|
| `text-2xl` | 24px (1.5rem) | 32px | Bold (700) | Primary page titles (Desktop) |
| `text-xl` | 20px (1.25rem) | 28px | Bold (700) | Primary view titles (Mobile) |
| `text-lg` | 18px (1.125rem) | 28px | Semibold (600) | Section titles, modal headers |
| `text-base` | 16px (1.0rem) | 24px | Medium (500) | Important highlights, mobile form labels |
| `text-sm` | 14px (0.875rem) | 20px | Regular / Medium | Standard body, table data, buttons |
| `text-xs` | 12px (0.75rem) | 16px | Medium / Semibold | Desktop form labels, badges, table headers |
| `text-[11px]` | 11px (0.6875rem) | 14px | Regular / Mono | Metadata, audit timestamps, system codes |

### 2.3. Spacing & Layout Grid
- **Base Grid Unit**: 4px (`0.25rem`).
- **Standard Increments**: 4px, 8px, 12px, 16px, 20px, 24px, 32px, 48px.
- **Card Padding**:
  - Desktop: 20px (`p-5`)
  - Mobile: 16px (`p-4`)
- **Desktop Sidebar**: Fixed 256px width (`w-64`).
- **Mobile Bottom Navigation**: Fixed 56px height (`h-14`) + safe area bottom padding (`env(safe-area-inset-bottom)`).

### 2.4. Borders & Elevation
- **Card Border**: Strict 1px solid `#e2e8f0` (`border border-slate-200`).
- **Border Radius**:
  - `rounded-md` (6px): Inputs, buttons, dropdowns, table cells.
  - `rounded-lg` (8px): Cards, modals, containers.
  - `rounded-full`: Status pills and avatar chips.
  - *Oversized pills (24px+) on square cards are explicitly prohibited.*
- **Box Shadows**:
  - Default: `shadow-subtle` (`0 1px 2px 0 rgba(0, 0, 0, 0.05)`).
  - Hover / Interactive: `shadow-card` (`0 1px 3px 0 rgba(0, 0, 0, 0.07)`).
  - Modals / Dropdowns: `shadow-dropdown` (`0 4px 6px -1px rgba(0, 0, 0, 0.08)`).

### 2.5. Iconography Rules
- **Library**: `lucide-react` (clean, un-styled stroke-based icons).
- **Stroke Width**: Uniform 1.75px stroke.
- **Standard Sizing**:
  - Inline metadata / table icons: 14px × 14px (`w-3.5 h-3.5`).
  - Standard button / navigation icons: 16px × 16px (`w-4 h-4`).
  - Mobile bottom navigation: 20px × 20px (`w-5 h-5`).
  - Empty state illustrations: 24px × 24px (`w-6 h-6`).
- **Icon Colors**: Monochromatic slate (`text-slate-500`) by default; semantic green/red/amber only when denoting explicit status.
