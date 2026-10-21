# Enterprise HR MIS: UI/UX Component Inventory

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status:** Component Architecture Specification  
**Date:** October 2026  

---

## 1. Component Architecture Overview

All UI components are developed in **TypeScript** using **React 18+** and styled via **Tailwind CSS**. Components are architected to be 100% shared between the Next.js desktop web application and the Capacitor mobile application.

```mermaid
graph TD
    subgraph Primitives ["Layer 1: Design Primitives"]
        Btn["Button"]
        Inp["Input & Textarea"]
        Sel["Select"]
        Badge["StatusBadge"]
        CardP["Card / Header / Content / Footer"]
        ModalP["Modal Dialog"]
    end

    subgraph Specialized ["Layer 2: Specialized HR & Field Patterns"]
        DepDrop["DependentDropdown (State → Village)"]
        GPSComp["GPSLocationCapture"]
        PhotoComp["PhotoUploadCapture"]
        ApprComp["ApprovalControls (Approve / Reject)"]
        SyncComp["SyncStatusIndicator"]
        TableComp["DataTable (Sort, Filter, Pagination, Export)"]
    end

    subgraph Feedback ["Layer 3: Feedback & State Boundaries"]
        Skel["SkeletonLoader"]
        Empty["EmptyState"]
        Err["ErrorBanner"]
        Perm["PermissionDenied (403)"]
    end

    subgraph Shell ["Layer 4: Application Shells"]
        DeskSide["DesktopSidebar"]
        TopHead["TopHeader"]
        MobNav["MobileNavigation (Bottom Bar)"]
        AppSh["AppShell Container"]
    end

    Primitives --> Specialized
    Primitives --> Feedback
    Specialized --> Shell
    Feedback --> Shell
```

---

## 2. Component Specifications

### 2.1. Primitives

#### `Button` (`src/components/ui/Button.tsx`)
- **Purpose**: Primary interactive trigger for submissions, dialog actions, and navigation.
- **Props**:
  - `variant`: `'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success'`
  - `size`: `'sm' (32px) | 'md' (36px) | 'lg' (44px min-touch-target)`
  - `isLoading`: `boolean` (renders accessible animated spinner and sets `disabled`)
  - `icon`: `React.ReactNode`
- **Accessibility**: Includes `focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2`. When `isLoading=true`, it announces `aria-busy="true"` and suppresses clicks.
- **Mobile Behavior**: Primary submit actions adopt `size="lg"` (`min-h-[44px]`) to meet Apple iOS Human Interface Guidelines and Android Material touch standards.

#### `Input` & `Textarea` (`src/components/ui/Input.tsx`, `Textarea.tsx`)
- **Purpose**: Text, numeric, and date data entry with integrated labels and validation error text.
- **Props**:
  - `label`: `string`
  - `requiredIndicator`: `boolean` (renders red asterisk `*`)
  - `error`: `string` (renders error message and applies `border-red-500`)
  - `helperText`: `string`
- **Accessibility**: Programmatically binds `aria-invalid={!!error}` and `aria-describedby` linking the input ID to the error/helper text ID.

#### `Select` (`src/components/ui/Select.tsx`)
- **Purpose**: Accessible dropdown selection with clean custom chevron icon.
- **Props**: `options: SelectOption[]`, `placeholder?: string`, `error?: string`, `requiredIndicator?: boolean`.
- **Behavior**: Native `<select>` element rendered under the hood to ensure seamless keyboard tabbing on desktop and native picker wheels on iOS/Android.

#### `StatusBadge` (`src/components/ui/StatusBadge.tsx`)
- **Purpose**: Understated workflow state representation.
- **States Supported**: `DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`, `CANCELLED`, `CLOSED`, `PRESENT`, `ABSENT`, `HALF_DAY`, `REGULARISED`.
- **Visual Design**: Subtle pill badge with colored dot indicator, pastel border, and high-contrast text. Never uses glowing borders.

#### `Card` (`src/components/ui/Card.tsx`)
- **Purpose**: Container for grouping related data or form sections.
- **Sub-components**: `CardHeader`, `CardContent`, `CardFooter`.
- **Visual Design**: Clean 1px border (`border-slate-200`), white background, 8px border radius (`rounded-lg`), subtle shadow (`shadow-subtle`).

#### `Modal` (`src/components/ui/Modal.tsx`)
- **Purpose**: Action dialogs, confirmation popups, and rejection reason forms.
- **Accessibility**: Traps focus inside the modal; closes on `Escape` key; locks background scroll (`document.body.style.overflow = "hidden"`).
- **Mobile Behavior**: Automatically adapts width with responsive margins; touch scrollable inner container.

---

### 2.2. Specialized HR & Field Patterns

#### `DependentDropdown` (`src/components/forms/DependentDropdown.tsx`)
- **Purpose**: Hierarchical selection enforcing parent-child referential integrity (`BR-02`).
- **Hierarchy Supported**:
  1. `State` (Gujarat)
  2. `District` (Dahod, Panchmahal, Chhota Udepur)
  3. `Block / Taluka` (Jhalod, Fatepura, Limkheda, Godhra, etc.)
  4. `Village` (Mahuwa, Kalisankrai, Sukhsar, etc.)
- **Cascading Logic**: Selecting a new parent automatically resets all child selections to empty, clearing stale or invalid child references.

#### `GPSLocationCapture` (`src/components/forms/GPSLocationCapture.tsx`)
- **Purpose**: Hardware GNSS location capture for attendance and field visit verification (`FR-006`, `BR-08`).
- **Data Captured**: Latitude, Longitude (to 6 decimal places), Accuracy Radius (meters), Epoch Timestamp.
- **Accuracy Quality Tiers**:
  - `High Accuracy`: $\le 25\text{m}$ (Green badge)
  - `Acceptable`: $26\text{m} - 75\text{m}$ (Blue badge)
  - `Low Accuracy`: $> 75\text{m}$ (Amber warning badge)
- **Error States**: Explains explicit permission denial, GPS hardware disabled, or satellite reception timeout.

#### `PhotoUploadCapture` (`src/components/forms/PhotoUploadCapture.tsx`)
- **Purpose**: Camera and gallery evidence capture (`FR-027`, `BR-09`).
- **Capabilities**:
  - `capture="environment"` attribute activates the native back camera directly on mobile devices.
  - Client-side size validation against 1MB ceiling.
  - Image preview thumbnail with file size in KB and instant remove trigger.

#### `ApprovalControls` (`src/components/forms/ApprovalControls.tsx`)
- **Purpose**: Decision actions for line managers and HR admins (`BR-03`, `BR-04`).
- **Actions**:
  - **Approve**: One-click confirmation.
  - **Reject**: Opens mandatory rejection reason modal. Submitting an empty reason is prevented by inline validation.
  - **Request Revision**: Sends record back with review notes.

#### `DataTable` (`src/components/tables/DataTable.tsx`)
- **Purpose**: Structured administrative data listing for desktop browsers (`FR-031`).
- **Capabilities**:
  - Search filter with instant debounced filtering.
  - Multi-column sort indicators.
  - Dropdown filter facets (e.g. by District or Project).
  - Clean pagination controls ("Showing X of Y records").
  - Export action triggers for Excel (XLSX) and PDF (`FR-025`).

---

### 2.3. Feedback & State Boundaries

- **`SkeletonLoader` / `SkeletonCard`**: Non-blocking pulsing grey geometric shapes shown while queries are in-flight.
- **`EmptyState`**: Minimal icon, friendly headline, guidance copy, and a primary CTA button (e.g., *"+ Log First Field Visit"*).
- **`ErrorBanner`**: Dismissible alert banner with explicit error messaging and a retry button.
- **`PermissionDenied`**: Clean 403 screen explaining why a user cannot access a given module based on their role.
- **`SyncStatusIndicator`**:
  - *Compact*: Header pill displaying real-time sync state.
  - *Banner*: Sticky top banner shown during offline mode with a manual "Sync Now" button.
