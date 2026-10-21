# Enterprise HR MIS: Responsive Layout & Mobile Ergonomics Specification

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status:** Approved Layout Architecture Baseline  
**Date:** October 2026  

---

## 1. Responsive Breakpoint Framework

The HR MIS interface is engineered to seamlessly adapt across desktop monitors, field tablets, and budget Android/iOS mobile devices using a uniform 12-column flex/grid system:

| Breakpoint Name | CSS Prefix | Viewport Width | Target Devices | Primary Layout Behavior |
|:---|:---:|:---:|:---|:---|
| **Mobile (Compact)** | `< sm` | `< 640px` | Android phones (e.g. Redmi, Samsung Galaxy A-series), iPhone SE/14/15 | Single-column forms; bottom navigation bar; 44px+ touch targets; sticky top header. |
| **Tablet (Medium)** | `sm:` / `md:` | `640px – 1023px`| iPad, Samsung Galaxy Tab, field inspection tablets | Two-column form layouts; collapsible navigation drawer; hybrid action headers. |
| **Desktop (Large)** | `lg:` | `1024px – 1279px`| Standard office laptops (13"–14" MacBooks / ThinkPads) | Fixed 256px left sidebar; structured multi-column data tables; top breadcrumb bar. |
| **Wide Desktop (XL)**| `xl:` / `2xl:` | `≥ 1280px` | External desktop monitors (1080p, 1440p) | Side-by-side split panels (e.g., Master roster list on left, detail view on right). |

---

## 2. Platform-Specific Layout Patterns

```mermaid
graph TB
    subgraph DesktopLayout ["Desktop Administrative Layout (≥ 1024px)"]
        D_Side["Fixed Left Sidebar<br/>(256px / w-64)"]
        D_Head["Top Header Bar<br/>(h-14 / 56px)<br/>Breadcrumbs + Sync Pill + Role Switcher"]
        D_Content["Structured Data Workspace<br/>(DataTables, Multi-filters, Excel/PDF Exports)"]
        D_Side --- D_Head
        D_Head --- D_Content
    end

    subgraph MobileLayout ["Mobile Field Staff Layout (< 768px - Capacitor Native)"]
        M_Head["Mobile Safe Header<br/>(Safe-Area-Top + 56px)<br/>Title + Sync Badge"]
        M_Content["Touch-Optimized Vertical Flow<br/>(min 44px Tap Targets, Camera/GPS Widgets)"]
        M_Bottom["Bottom App Bar<br/>(h-14 / 56px + Safe-Area-Bottom)<br/>4 Core Actions + Menu Drawer"]
        M_Head --- M_Content
        M_Content --- M_Bottom
    end
```

---

## 3. Mobile Touch Ergonomics & Capacitor Adaptations

### 3.1. Apple iOS & Android Safe Area Inset Management
When executed inside the Capacitor native runtime container, the mobile viewport intersects with hardware features:
- **iOS Dynamic Island & Top Notch**: Requires top safe-area padding.
- **iOS Home Indicator Bar**: Requires bottom safe-area padding.
- **Android System Navigation Bar**: Requires bottom navigation inset.

**Implementation**:
```css
/* Configured in src/styles/globals.css */
.safe-top {
  padding-top: env(safe-area-inset-top, 0px);
}

.safe-bottom {
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
```
All primary action buttons and bottom navigation bars include `.safe-bottom` to guarantee interactive controls are never obscured by device navigation bars.

### 3.2. Minimum Touch Target Sizing (44px Rule)
To prevent mis-taps by field staff operating in rural environments (often in direct sunlight or while moving):
- All interactive controls (buttons, dropdown selectors, checkboxes, date pickers) have a **minimum touch height of 44px** (`min-h-[44px]`).
- Spacing between adjacent buttons is minimum 10px (`gap-2.5`).
- Dropdown select elements utilize the native mobile OS picker wheels for ergonomic one-thumb selection.

### 3.3. Elimination of Desktop-Only Interaction Patterns
- **Zero Hover Dependency**: No critical information, tooltips, or actions rely on hover states (`:hover`). All actions are explicitly triggered by click/tap.
- **Touch Feedback**: Active states (`active:bg-slate-100`, `active:scale-[0.98]`) provide instantaneous tactile visual response without lag.
- **Tap Highlight Suppression**: `-webkit-tap-highlight-color: transparent;` prevents unsightly grey flash boxes on WebKit/Blink WebViews.

---

## 4. Desktop Administrative Layout Specifications

1. **Fixed Sidebar Chrome**:
   - Fixed 256px width (`w-64`).
   - Grouped headings in uppercase 10px bold text (`tracking-wider text-slate-400`).
   - Active route highlighted in solid slate-900 with white text (`bg-slate-900 text-white`).
2. **Dense Data Tables**:
   - Compact table row height (44px) to maximize visible records per viewport.
   - Fixed header with sticky horizontal scrolling for wide financial and attendance ledgers.
   - Column sort indicators (`ArrowUpDown`) and multi-column filter facets.
   - Pinned pagination controls ("Showing 1 to 10 of 124 records").
3. **Modal Dialogs**:
   - Centered with subtle backdrop blur (`bg-slate-900/40 backdrop-blur-[2px]`).
   - Maximum width constraints: `sm` (384px), `md` (448px), `lg` (512px).
   - Dismissible via physical `Escape` key or backdrop click.
