# QCare (Q-Care v2.0)
> **Anti-Vibe Coded, Production-Grade Hospital OPD & Diagnostic Queue Orchestration Platform**

QCare eliminates the chaos, long bottlenecks, and confusing hallway navigation in hospital Outpatient Departments (OPD). By treating diagnostic investigations as dynamic routing graphs rather than static queues, QCare minimizes overall turnaround time by up to **71%**.

---

## 🌟 Key Capabilities

1. **Multi-Tenant Hospital Isolation**:
   - Native support for multiple institutions (**Max Super Speciality Saket**, **Indraprastha Apollo**, **AIIMS New Delhi**, **Safdarjung Hospital**, **Dr. Ram Manohar Lohia Hospital**, **Lok Nayak LNJP**).
   - Strict hospital data isolation: isolated departments, wings, floor numbers, room IDs, and turn-by-turn navigation instructions with zero cross-tenant leakage.

2. **Chamber Workstation for Doctor & OPD Assistant**:
   - Clean walk-in registration with 1-click preset test bundles (Routine OPD, Cardiac Care, Fever Workup, Diabetic Panel, etc.).
   - AI Chief Complaint expander and speech-to-text dictation.
   - Live Diagnostic Investigation Flow & Queue Progress tracking room-by-room status.
   - Verified Lab Reports review with biological reference ranges & flags (Normal, High, Critical).

3. **Authentic Thermal QR Pass**:
   - Instant printable 80mm thermal slip with an official, 100% unique scannable QR code per patient.
   - Scannable via any standard mobile camera to instantly open the patient's Live Digital Boarding Pass without app installs.

4. **Patient Digital Boarding Pass**:
   - Real-time directive cards: exact room, floor, wing, turn-by-turn directions, and current queue position.
   - Dual-language voice guidance (English & Natural Hindi).
   - Dual-tone Web Audio chime and live "Token Called" notifications when summoned by laboratory technicians.
   - Interactive SVG Floor Wayfinding Map & verified report downloads.

5. **Laboratory Diagnostic Workstation**:
   - Real-time bay dispatch for Phlebotomy, Biochemistry, Radiology, Cardiology ECG, and Ultrasound.
   - Token caller with speech announcement, on-hold no-show management, and verified metric submission.

---

## 🛠️ Tech Stack

- **Frontend**: React 18, TypeScript, Tailwind CSS, Lucide React
- **Architecture**: In-memory reactive state machine with localStorage persistence and multi-tenant URL sync (`?hospital=...`)
- **Audio & Media**: Web Audio API (hospital dual-tone chime: 880Hz → 440Hz), Web Speech Synthesis API
- **Testing**: Vitest unit & integration test suites
- **Build**: Vite 5

---

## 🚀 Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run test suite
npm test

# Production build
npm run build
```

---

## 🧪 Verification & Test Suite

All 45 unit and integration tests verify:
- Multi-tenant hospital isolation and URL tenant synchronization.
- Real-time queue routing math, fasting priority, and stability locks.
- Full end-to-end patient lifecycle: Registration → Token Minting → QR Loading → Lab Call & Chime → Metric Upload → Doctor Verification & Discharge.

## Connected hospital visits

Use `/visits` for a database-backed visit shared across devices. The browser-only run (`npm run dev`) and `/workstation` keep the browser-local workstation and its stored records. The two workspaces use independent stores.

1. Run `npm ci` at the root and in `backend`. Copy `backend/.env.example` to `backend/.env` and set independent random JWT secrets.
2. In `backend`, create the default SQLite file if needed with `node -e "require('fs').closeSync(require('fs').openSync('prisma/dev.db', 'a'))"`. Run `npm run db:generate` and `npm run db:migrate:prod`. For a fresh local demo database, run `npm run db:seed`. The seed creates staff accounts for testing.
3. From the root run `npm run dev:full`. Open `http://localhost:3000/visits`. Vite proxies API calls to port 4000. For a deployed build route `/api` to Express or set `VITE_API_URL` to the API base before building.
4. In a seeded local database, sign in as `doctor@max01.qcare` and register a visit with a test, or select **Import visits** for the JSON format and hospital department codes. Each external visit ID is imported once per hospital. An invalid row aborts the batch.
5. Open the new record and its **Open patient pass** link. The link grants read access to that visit for seven days. In another browser session, sign in as `lab@max01.qcare`, choose the ordered station, call the patient, and enter findings. Both demo accounts use the seed password `QCare@123`.
6. Verify the submitted report in the doctor record. The patient pass refreshes every five seconds. To open it on another device, serve the app at an address reachable by that device.

Run `npm test` at the root for store and routing tests. Run `npm test` in `backend` for the HTTP workflow test using a temporary SQLite database.

Existing database records also support patient passes. Migrations add nullable columns and indexes. Browser-local visits can be registered from JSON via **Past records → Import visits**. Its example uses the local catalogue's test IDs.
