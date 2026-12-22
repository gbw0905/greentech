# CIVanta start page — `/civanta`

> **In one line:** The way into CIVanta. The visitor chooses between calculating a carbon intensity and checking the evidence behind one.
> **Route file:** `src/routes/civanta.tsx` (renders `src/features/civanta/CivantaHome.tsx`)

## Sections (top to bottom, as the user sees them)

### 1. "CIVanta." heading and two cards
**What the user sees:** The CIVanta title, one line on what CIVanta is for and two cards.

| Card | Opens | Route file |
|---|---|---|
| CIVanta Calculator | `/civanta/calculator`, the plants and calculator workspace | `src/routes/civanta_.calculator.tsx` |
| CIVanta Inspector | `/civanta/inspector`, the verification files | `src/routes/civanta_.inspector.index.tsx` |

The card text is hand-written in the `CHOICES` list and changes only when the code changes.

**Code:** `src/features/civanta/CivantaHome.tsx`

## "Fill from documents" in the Calculator (step 2, "Enter inputs & run")

**What the user sees:** A Pro button next to "Load example". The member adds bills and production records, agrees to share them with an outside AI service, and checks a table of values before any of them goes into the form.

| Piece | Shows | Comes from | How it gets here | Refreshes | Status |
|---|---|---|---|---|---|
| Original figures | Amount, unit, dates and printed line for each bill | The member's files | AI, through `/api/inspector-read` (the same reading as Inspector). Nothing is stored | Each scan | 🟡 |
| Values | Annual production, gas, electricity, haul distance and feedstock mass | Worked out in the browser from the figures, in `fill/values.ts` | Plain arithmetic, no AI | On every change | 🟢 |
| "From … documents" under a field | File names and period | Saved inside the plant (`_sources`) | User input | Until the value changes | 🟢 |

- Most inputs are per MJ of fuel: period total / (production x energy per unit). The energy per unit is the same as `productionBasis()` in `calculator.js`; `tests/civanta-fill.test.mjs` checks this for every pathway.
- Months without a record are left out of both the input and the production, and the table says so. Repeated bills are left out until the member ticks them.
- Dairy RNG and e-SAF have their own forms and are not covered. The button is hidden for them.
- Emission factors and upstream CI are never filled.

**Code:** `src/features/civanta/fill/*`, `public/civanta-workspace/document-fill.js`, `src/routes/civanta_.calculator.tsx`
