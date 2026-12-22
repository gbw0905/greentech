/** The programs a verification file can be prepared for. */
export interface Program {
  label: string;
  /** How the program states carbon intensity; null when it uses none. */
  ciUnit: string | null;
  /** Where the reported CI should come from. */
  model: string;
  /** CIVanta's screening CI is on the same basis, so it can stand in until the real one is known. */
  acceptsCivantaCi: boolean;
  /** Records the program asks for that Inspector does not check. */
  alsoNeeds: readonly string[];
}

/** The highest emissions rate that can earn the credit, 26 U.S.C. 45Z(d)(5). */
export const MAX_45Z_CI = 50;

const GRAMS = "gCO₂e/MJ";

export const PROGRAMS = {
  lcfs: {
    label: "California LCFS",
    ciUnit: GRAMS,
    model: "Approved LCFS calculator",
    acceptsCivantaCi: true,
    alsoNeeds: [],
  },
  "45z": {
    label: "Federal 45Z",
    ciUnit: "kg CO₂e/MMBtu",
    model: "45ZCF-GREET or another approved 45Z method",
    acceptsCivantaCi: false,
    // Section 45Z and proposed 26 CFR 1.45Z-4(g) and 1.45Z-5, 91 FR 5160 (4 February 2026).
    alsoNeeds: [
      "Clean fuel producer registration",
      "Proof that feedstock used after 2025 came from the United States, Mexico or Canada",
      "Purchaser certificates for the qualified sales",
      "The date the facility was placed in service",
      "Fuel test results",
      "Certification by a qualified, unrelated certifier for aviation fuel",
    ],
  },
  cfp: {
    label: "Oregon CFP",
    ciUnit: GRAMS,
    model: "Approved Oregon CFP calculator",
    acceptsCivantaCi: true,
    alsoNeeds: [],
  },
  cfs: {
    label: "Washington CFS",
    ciUnit: GRAMS,
    model: "Approved Washington CFS calculator",
    acceptsCivantaCi: true,
    alsoNeeds: [],
  },
  rfs: {
    label: "US RFS (RINs)",
    ciUnit: null,
    model: "",
    acceptsCivantaCi: false,
    alsoNeeds: [],
  },
  cfr: {
    label: "Canada CFR",
    ciUnit: GRAMS,
    model: "Canada's Fuel LCA Model",
    // The Canadian model works on higher heating values, CIVanta on lower ones.
    acceptsCivantaCi: false,
    alsoNeeds: [],
  },
  other: {
    label: "Other program",
    ciUnit: GRAMS,
    model: "The program's approved method",
    acceptsCivantaCi: true,
    alsoNeeds: [],
  },
} as const satisfies Record<string, Program>;

export type ProgramId = keyof typeof PROGRAMS;
export const PROGRAM_IDS = Object.keys(PROGRAMS) as [ProgramId, ...ProgramId[]];
export const programOf = (id: ProgramId): Program => PROGRAMS[id];
