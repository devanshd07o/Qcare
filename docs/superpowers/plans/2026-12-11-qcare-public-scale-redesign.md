# QCare Public Pages (`/` & `/login`) Systematic Scale & Interaction Plan

**Goal:** Redesign QCare's two public entry pages ([LandingPage.tsx](file:///d:/LetsCode/My_Project/Q-care/src/components/public/LandingPage.tsx) and [AuthScreen.tsx](file:///d:/LetsCode/My_Project/Q-care/src/components/auth/AuthScreen.tsx)) so they scale effortlessly from 6 to 1,800+ hospitals, eliminate fake "1 doctor per hospital" domain errors, replace dead static card boxes with tactile interactive components from `D:\LetsCode\UI_COMPONENTS`, and enforce visual + responsive polish verified via self-critique screenshots.

**Architecture:** Replace hardcoded flat hospital lists and single-doctor hospital badges with a scalable searchable Hospital Finder + filtered preview (`QCareHospitalFinder`, adapted from `kokonutui/action-search-bar.tsx`), department/diagnostic-driven hospital profiles, pointer-reactive `QCareMagicCard` (`magicui/magic-card.tsx`), architectural `QCareDotPattern` (`magicui/dot-pattern.tsx`), and interactive step-by-step Clinical Pass & Queue walkthroughs (`kokonutui/boarding-pass.tsx` + `motion-primitives/transition-panel.tsx`).

**Tech Stack:** React 18, TypeScript, Tailwind CSS v3 + CSS semantic tokens (`src/index.css`), `motion/react` (`useReducedMotion`-guarded), `lucide-react`, Vitest, Tabbit Playwright.

---

## Global Constraints
- Palette & Tokens: Derive exclusively from `:root` tokens (`--bg-surface: #FFFFFF`, `--bg-canvas-tinted: #EAF3F5`, `--border-tint: #D3E4E8`, `--accent-primary: #087C80`, `--sidebar-bg: #102A43`, `--text-primary: #0F172A`, `--text-secondary: #64748B`). Zero hardcoded neon/purple gradients.
- Animation Discipline: Zero `transition: all`. Animate `transform` / `opacity` within `150ms–250ms` or guarded `motion/react` springs (`useReducedMotion`).
- Layout & Mobile First (`320px` to `4K`): `overflow-x: clip`, touch targets `>= 44px`, mobile inputs `>= 16px` (`text-base md:text-sm`), numeric data in `tabular-nums`, sticky header with lightweight faded blur (`.qc-sticky-header`).
- Honest Hospital Domain: Zero "1 hardcoded doctor per hospital" metadata in public listings; hospitals display departments & diagnostics count/tags; doctors enter their own name, department, and OPD chamber on staff sign-in.
- Scalability: Never dump unbounded hospital grids or footer badge grids directly into the DOM — render capped search-first views + city filters + instant query lookup.

---

## Tasks

### Task 1: Expand Reusable Interactive Primitives (`src/components/public/AnimatedControls.tsx` + `src/index.css`)
- **Files:** Modify `src/components/public/AnimatedControls.tsx`, `src/index.css`.
- **Add verified adapted components from `D:\LetsCode\UI_COMPONENTS`:**
  1. `QCareDotPattern`: Lightweight SVG architectural dot backdrop (`magicui/dot-pattern.tsx` MIT), CSS-token colored, zero layout shift, GPU-safe.
  2. `QCareMagicCard`: Cursor spotlight border + subtle warm gleam (`magicui/magic-card.tsx` MIT), QCare light-mode safe without broken `next-themes` dependencies.
  3. `QCareTransitionPanel`: Smooth crossfade / morph container (`motion-primitives/transition-panel.tsx` MIT), guarded by `useReducedMotion`.
  4. `QCareHospitalSearchBox`: Scalable instant Hospital Search & Command Combobox (`kokonutui/action-search-bar.tsx` MIT), supports filtering across `name`, `shortName`, `code`, `locality`, `city`, `departmentsList`, and `diagnosticServicesList`, keyboard arrow/Enter/Escape navigation, capped visible rows, and quick-filter city support.
  5. `QCarePassPreviewCard`: Interactive live notched Clinical Pass & Queue preview (`kokonutui/boarding-pass.tsx` MIT) supporting patient name, hospital badge, token stage, room routing, lab status, and pharmacy pickup states.

### Task 2: Rebuild Public Landing Page (`src/components/public/LandingPage.tsx`)
- Replace endless unsearchable hospital grid with **Scalable Hospital Finder**:
  - Instant search input + City filter pill strip + capped display (`<= 6` visible cards on screen, clean count summary `"Showing X of Y hospitals"`, zero endless walls even at 1,800 hospitals).
  - Refactor hospital preview cards using `QCareMagicCard`: replace fake `OPD DOCTOR: Dr. X` row with authentic **Departments & Diagnostics summary** (`e.g., 10 Specialities · Cardiology, Neurology, Diagnostics`) + `OPD Hours` + clear `Register Visit` & `Staff Login` triggers.
- Replace 4 static step cards (`#how-it-works`) with an interactive **Live Step Walkthrough**: left clickable step navigator (`01`–`04`) driving right `QCarePassPreviewCard` via `QCareTransitionPanel`.
- Simplify Footer Hospital Codes section so it does not render unbounded `REGISTERED_HOSPITALS.map(...)` grids directly into the DOM.

### Task 3: Systematize Dual-Track Login Portal (`src/components/auth/AuthScreen.tsx`)
- Maintain strict separation between **Patient Portal** (`Track My Pass` / `New Patient`) and **Hospital Staff** (`Doctor OPD` / `Lab Counter` / `Pharmacy`).
- Replace the raw `Quick Select Hospital` grid in the left briefing panel with a scalable **Live Contextual Stage**:
  - **Patient Track**: `QCarePassPreviewCard` that reflects the chosen hospital & live-typed patient name / token pass mode, plus selected hospital real departments/OPD hours (NO fake single-doctor claim).
  - **Staff Track**: Clean `QCareTransitionPanel` syncing with the selected desk (`Doctor OPD`, `Lab Counter`, `Pharmacy`) + selected hospital's real departments & diagnostic units.
- In **`Doctor OPD` login**:
  - Start `doctorNameInput`, `doctorDeptInput`, and `doctorRoomInput` empty by default so the signing-in doctor enters their own identity cleanly (only populated when user explicitly clicks `Demo fill`).
  - Provide department suggestions (`selectedHospital?.departmentsList` `<datalist>`/chips or clean selector) + Doctor Name + OPD Chamber + Mobile + PIN.
- Upgrade Hospital Picker inside Auth form to reuse scalable search filtering (`max 6` dropdown results at once when searching instead of unrestricted scrolling lists).

### Task 4: Verification Gate & Self-Critique Visual Loop
- Execute `npx tsc --noEmit`, `npx vitest run --run`, `npm run build`, and `cd backend && npm test`.
- Launch production preview (`npm run preview` / `dev:full`) and capture desktop (`1440x900`) and mobile (`390x844` & `320x700`) screenshots in Tabbit across:
  - `/` Top Hero + Interactive Walkthrough + Scalable Hospital Search
  - `/login?tab=patient` (`Track My Pass` & `New Patient`)
  - `/login?tab=staff` (`Doctor OPD` empty clean entry -> Demo fill -> login flow)
- Inspect EVERY screenshot via `read_file`, critique harshly (clutter, dead card feel, spacing, alignment, 320px overflow, header blur), refine if anything feels sub-par, and repeat before pushing/deploying live.
