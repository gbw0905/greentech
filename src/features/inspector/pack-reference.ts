import type { FactorRow, PackReference } from "./pack-factors.ts";

interface Engine {
  __modules: {
    "gbw-workspace/engine/source/ci-model.mjs": { backgroundFactors: () => FactorRow[] };
  };
  DAIRY: { LCFS_EF: { grid: Record<string, number> } };
}

/** The same factor library and logo the CIVanta calculator puts in its own Excel report. */
export async function loadPackReference(): Promise<PackReference> {
  const at = (path: string) => new URL(path, window.location.origin).href;
  const [engine, logo] = await Promise.all([
    import(/* @vite-ignore */ at("/tools/workspace-engine.mjs")) as Promise<Engine>,
    fetch(at("/civanta-workspace/assets/client-workbook-logo.png")),
  ]);
  if (!logo.ok) throw new Error("The Excel file's logo could not be loaded.");
  return {
    factors: engine.__modules["gbw-workspace/engine/source/ci-model.mjs"].backgroundFactors(),
    grids: engine.DAIRY.LCFS_EF.grid,
    logo: new Uint8Array(await logo.arrayBuffer()),
  };
}
