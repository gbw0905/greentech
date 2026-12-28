import { Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cellText } from "@/features/documents/cell-text";
import type { InspectorDocument, InspectorRecord } from "../contracts";
import { parseCsv } from "../csv";
import { DocumentSkeleton } from "./Skeleton";

const MAX_ROWS = 300;
const ZOOMS = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3];

/** Digits only, so "134,400 MMBtu" and 134400 compare equal. */
const figures = (text: string) =>
  (text.replace(/(\d)[,\s](?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) ?? []).map(Number);

type Reading = Pick<InspectorRecord, "amount" | "location"> | null;

export function DocumentPreview({
  document,
  bytes,
  reading,
  onPage,
}: {
  document: InspectorDocument;
  bytes: ArrayBuffer;
  reading: Reading;
  /** Told which PDF page is open, so a figure typed from it keeps its place. */
  onPage: (page: number) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [unseen, setUnseen] = useState(document.type === "xls");
  return (
    <>
      <div className="inspector-position">
        <strong title={document.name}>{document.name}</strong>
        {!unseen && (
          <span className="inspector-zoom-bar" role="group" aria-label="Zoom">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={zoom === ZOOMS[0]}
              onClick={() => setZoom(ZOOMS[ZOOMS.indexOf(zoom) - 1]!)}
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <output>{zoom * 100}%</output>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={zoom === ZOOMS.at(-1)}
              onClick={() => setZoom(ZOOMS[ZOOMS.indexOf(zoom) + 1]!)}
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </span>
        )}
      </div>
      {unseen ? (
        <NoPreview document={document} bytes={bytes} />
      ) : document.type === "pdf" ? (
        <PdfPreview
          name={document.name}
          bytes={bytes}
          reading={reading}
          zoom={zoom}
          onPage={onPage}
        />
      ) : document.type === "xlsx" || document.type === "csv" ? (
        <TablePreview
          type={document.type}
          bytes={bytes}
          amount={reading ? Math.abs(reading.amount) : null}
          zoom={zoom}
        />
      ) : (
        // Safari shows HEIC photos; other browsers do not.
        <ImagePreview
          document={document}
          bytes={bytes}
          zoom={zoom}
          onFail={() => setUnseen(true)}
        />
      )}
    </>
  );
}

function useObjectUrl(bytes: ArrayBuffer, type: string) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(new Blob([bytes], { type }));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [bytes, type]);
  return url;
}

/** Brings the highlighted figure into its scroll area without moving the page. */
function scrollToMark(area: HTMLElement | null) {
  const mark = area?.querySelector("[data-mark]")?.getBoundingClientRect();
  if (!area || !mark) return;
  const box = area.getBoundingClientRect();
  const seenDown = mark.top >= box.top && mark.bottom <= box.top + area.clientHeight;
  const seenAcross = mark.left >= box.left && mark.right <= box.left + area.clientWidth;
  area.scrollBy({
    top: seenDown ? 0 : mark.top - box.top - area.clientHeight / 3,
    left: seenAcross ? 0 : mark.right - box.left - area.clientWidth * 0.8,
  });
}

/** The document at full width, smaller in the middle, or larger inside its own scroll area. */
function Zoom({
  name,
  zoom,
  focus,
  children,
}: {
  name: string;
  zoom: number;
  /** Changes when the highlighted figure does; the area then scrolls to it. */
  focus?: unknown;
  children: ReactNode;
}) {
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => scrollToMark(area.current), [zoom, focus]);
  return (
    <div
      className="inspector-zoom"
      ref={area}
      tabIndex={0}
      role="region"
      aria-label={`Document ${name}`}
    >
      <div style={{ width: `${zoom * 100}%` }}>{children}</div>
    </div>
  );
}

function NoPreview({ document, bytes }: { document: InspectorDocument; bytes: ArrayBuffer }) {
  const url = useObjectUrl(bytes, "application/octet-stream");
  return (
    <div className="inspector-note">
      <p>
        This browser cannot show {document.type.toUpperCase()} files. The file is saved. Open it on
        your computer to read its figures.
      </p>
      <a className="inspector-link" href={url || undefined} download={document.name}>
        Open {document.name}
      </a>
    </div>
  );
}

function ImagePreview({
  document,
  bytes,
  zoom,
  onFail,
}: {
  document: InspectorDocument;
  bytes: ArrayBuffer;
  zoom: number;
  onFail: () => void;
}) {
  const url = useObjectUrl(bytes, `image/${document.type === "jpg" ? "jpeg" : document.type}`);
  return url ? (
    <Zoom name={document.name} zoom={zoom}>
      <img src={url} alt={`Uploaded document ${document.name}`} onError={onFail} />
    </Zoom>
  ) : null;
}

type Pdf = import("pdfjs-dist").PDFDocumentProxy;

function PdfPreview({
  name,
  bytes,
  reading,
  zoom,
  onPage,
}: {
  name: string;
  bytes: ArrayBuffer;
  reading: Reading;
  zoom: number;
  onPage: (page: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<Pdf | null>(null);
  const [page, setPage] = useState(1);
  const [marks, setMarks] = useState<
    { left: number; top: number; width: number; height: number }[]
  >([]);
  const [searched, setSearched] = useState(false);
  const [failed, setFailed] = useState(false);
  const amount = reading ? Math.abs(reading.amount) : null;

  useEffect(() => {
    let task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    let cancelled = false;
    setPdf(null);
    setFailed(false);
    void (async () => {
      try {
        const [pdfjs, { default: worker }] = await Promise.all([
          import("pdfjs-dist"),
          import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        ]);
        if (cancelled) return;
        pdfjs.GlobalWorkerOptions.workerSrc = worker;
        // pdf.js takes ownership of the buffer it is given.
        task = pdfjs.getDocument({ data: bytes.slice(0), maxImageSize: 40_000_000 });
        const loaded = await task.promise;
        if (!cancelled) setPdf(loaded);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      void task?.destroy().catch(() => {});
    };
  }, [bytes]);

  const wanted = Number(/page\s*(\d+)/i.exec(reading?.location ?? "")?.[1] ?? 1);
  useEffect(() => {
    if (pdf) setPage(Math.min(Math.max(1, wanted), pdf.numPages));
  }, [pdf, wanted]);
  useEffect(() => onPage(page), [page, onPage]);

  useEffect(() => {
    const target = canvas.current;
    if (!pdf || !target) return;
    let cancelled = false;
    let render: { cancel: () => void; promise: Promise<unknown> } | undefined;
    setMarks([]);
    setSearched(false);
    void (async () => {
      try {
        const sheet = await pdf.getPage(Math.min(page, pdf.numPages));
        // Sharp enough to read when enlarged, without a huge canvas for poster-sized pages.
        const scale = Math.min(3, 2400 / sheet.getViewport({ scale: 1 }).width);
        const viewport = sheet.getViewport({ scale });
        const text = await sheet.getTextContent();
        if (cancelled) return;
        target.width = viewport.width;
        target.height = viewport.height;
        render = sheet.render({ canvas: target, viewport });
        await render.promise;
        if (cancelled) return;
        const found = text.items.flatMap((item) => {
          if (!("str" in item) || amount === null || !figures(item.str).includes(amount)) return [];
          const [, , , , x, y] = item.transform as number[];
          const [x1, y1, x2, y2] = viewport.convertToViewportRectangle([
            x!,
            y! - item.height * 0.25,
            x! + item.width,
            y! + item.height,
          ]) as [number, number, number, number];
          return [
            {
              left: (Math.min(x1, x2) / viewport.width) * 100,
              top: (Math.min(y1, y2) / viewport.height) * 100,
              width: (Math.abs(x2 - x1) / viewport.width) * 100,
              height: (Math.abs(y2 - y1) / viewport.height) * 100,
            },
          ];
        });
        setMarks(found);
        // A scanned page has no text to search.
        setSearched(text.items.length > 0);
      } catch (error) {
        if (!cancelled && (error as Error)?.name !== "RenderingCancelledException") setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      render?.cancel();
    };
  }, [pdf, page, amount]);

  if (failed) return <p role="alert">This PDF could not be displayed.</p>;
  if (!pdf) return <DocumentSkeleton />;
  return (
    <>
      <Zoom name={name} zoom={zoom} focus={marks}>
        <div className="inspector-paper">
          <canvas ref={canvas} aria-label={`Page ${page} of the document`} role="img" />
          {marks.map((mark, index) => (
            <span
              key={index}
              data-mark
              style={{
                left: `${mark.left}%`,
                top: `${mark.top}%`,
                width: `${mark.width}%`,
                height: `${mark.height}%`,
              }}
            />
          ))}
        </div>
      </Zoom>
      {amount !== null && searched && !marks.length && (
        <p className="inspector-note">
          This amount was not found in the text of page {page}. Check it closely.
        </p>
      )}
      {pdf.numPages > 1 && (
        <div className="inspector-pager">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          Page {page} of {pdf.numPages}
          <button type="button" disabled={page >= pdf.numPages} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  );
}

function TablePreview({
  type,
  bytes,
  amount,
  zoom,
}: {
  type: "xlsx" | "csv";
  bytes: ArrayBuffer;
  amount: number | null;
  zoom: number;
}) {
  const [sheets, setSheets] = useState<{ name: string; rows: string[][] }[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setSheets(null);
    setPicked(null);
    setFailed(false);
    void (async () => {
      try {
        let next: { name: string; rows: string[][] }[];
        if (type === "csv")
          next = [{ name: "", rows: parseCsv(new TextDecoder().decode(bytes), MAX_ROWS) }];
        else {
          const { default: ExcelJS } = await import("exceljs");
          const workbook = new ExcelJS.Workbook();
          await workbook.xlsx.load(bytes);
          next = workbook.worksheets.map((sheet) => {
            const rows: string[][] = [];
            sheet.eachRow((row) => {
              if (rows.length < MAX_ROWS)
                rows.push(
                  Array.from({ length: Math.min(row.cellCount, 40) }, (_, column) =>
                    cellText(row.getCell(column + 1).value),
                  ),
                );
            });
            return { name: sheet.name, rows };
          });
        }
        if (!cancelled) setSheets(next);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [type, bytes]);

  // The sheet the member picked, until another figure is opened.
  const [picked, setPicked] = useState<{ sheet: number; amount: number | null } | null>(null);
  const holds = (cell: string) => amount !== null && figures(cell).includes(amount);
  const open =
    picked && picked.amount === amount
      ? picked.sheet
      : Math.max(0, sheets?.findIndex(({ rows }) => rows.some((row) => row.some(holds))) ?? 0);

  const area = useRef<HTMLDivElement>(null);
  useEffect(() => scrollToMark(area.current), [sheets, open, amount, zoom]);

  if (failed) return <p role="alert">This spreadsheet could not be displayed.</p>;
  if (!sheets) return <DocumentSkeleton />;
  const rows = sheets[open]?.rows ?? [];
  return (
    <>
      <div
        key={open}
        ref={area}
        className="inspector-sheets"
        tabIndex={0}
        role="region"
        aria-label={sheets[open]?.name || "Spreadsheet contents"}
      >
        <table style={{ fontSize: `${14 * zoom}px` }}>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, column) => (
                  <td
                    key={column}
                    {...(holds(cell) ? { className: "marked", "data-mark": true } : {})}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length >= MAX_ROWS && <p>Only the first {MAX_ROWS} rows are shown.</p>}
      </div>
      {sheets.length > 1 && (
        <div className="inspector-sheet-tabs" role="group" aria-label="Sheets">
          {sheets.map(({ name }, index) => (
            <button
              key={index}
              type="button"
              aria-pressed={index === open}
              onClick={() => setPicked({ sheet: index, amount })}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
