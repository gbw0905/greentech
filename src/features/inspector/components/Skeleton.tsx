/** Grey shapes in place of what is still loading, so the page does not jump when it arrives. */

const Label = ({ children }: { children: string }) => (
  <span className="sr-only" role="status">
    {children}
  </span>
);

/** A verification file: its name, the steps and the first cards. */
export function PageSkeleton() {
  return (
    <div className="inspector-loading page">
      <Label>Loading verification file…</Label>
      <i style={{ width: 220, height: 34 }} />
      <i style={{ width: "min(100%, 440px)", height: 18 }} />
      <div className="steps">
        <i />
        <i />
        <i />
        <i />
      </div>
      <i style={{ height: 150 }} />
      <i style={{ height: 320 }} />
    </div>
  );
}

export function ListSkeleton() {
  return (
    <div className="inspector-loading">
      <Label>Loading your files…</Label>
      <i style={{ height: 104 }} />
      <i style={{ height: 104 }} />
      <i style={{ height: 104 }} />
    </div>
  );
}

/** A sheet of paper with lines of text. */
export function DocumentSkeleton() {
  return (
    <div className="inspector-loading paper">
      <Label>Opening document…</Label>
      {[45, 100, 92, 100, 78, 100, 96, 60].map((width, index) => (
        <i key={index} style={{ width: `${width}%`, height: index ? 16 : 26 }} />
      ))}
    </div>
  );
}
