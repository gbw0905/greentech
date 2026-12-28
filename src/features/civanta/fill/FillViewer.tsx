import { useEffect, useState } from "react";
import { DocumentPreview } from "@/features/inspector/components/DocumentPreview";
import { DocumentSkeleton } from "@/features/inspector/components/Skeleton";
import type { AddedFile } from "./FillDialog";

const ignorePage = () => {};

/** The chosen file, shown and swept while AI reads it, the way Inspector shows its documents. */
export function FillViewer({ upload }: { upload: AddedFile }) {
  const { id, file, type, status } = upload;
  const [loaded, setLoaded] = useState<{ id: string; bytes: ArrayBuffer } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void file.arrayBuffer().then((bytes) => {
      if (!cancelled) setLoaded({ id, bytes });
    });
    return () => {
      cancelled = true;
    };
  }, [id, file]);
  return (
    <section
      className="inspector-viewer"
      aria-label={`Document ${file.name}`}
      data-scanning={status === "reading" || undefined}
    >
      {loaded?.id === id ? (
        <DocumentPreview
          key={id}
          document={{ id, name: file.name, type, size: file.size, sha256: "", uploadedAt: "" }}
          bytes={loaded.bytes}
          reading={null}
          onPage={ignorePage}
        />
      ) : (
        <DocumentSkeleton />
      )}
    </section>
  );
}
