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
