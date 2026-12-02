/** Building blocks for A4 print sheets: letterhead, signature blocks and footer. */

export function PrintLetterhead({
  title,
  reference,
  subtitle,
}: {
  title: string;
  reference?: string;
  subtitle?: string;
}) {
  return (
    <header className="print-head">
      <div className="print-rule" />
      <div className="print-emblem" style={{ width: 72, height: 72, overflow: "hidden", margin: "0 auto 0.5rem" }}>
        <img
          src="/ptc-emblem.webp"
          alt="PTC Akola emblem"
          width={72}
          height={72}
          style={{ width: "100%", height: "100%", maxWidth: 72, maxHeight: 72, objectFit: "contain", display: "block" }}
        />
      </div>
      <p className="print-state">Government of Maharashtra · Maharashtra Police</p>
      <h1 className="print-office">Police Training Centre, Akola</h1>
      <p className="print-address">Gadanki, Old City, Akola 444002</p>
      <div className="print-title-row">
        <h2 className="print-title">{title}</h2>
        {reference && <span className="print-ref">Ref. {reference}</span>}
      </div>
      {subtitle && <p className="print-sub">{subtitle}</p>}
    </header>
  );
}

export function PrintSignatures({ blocks }: { blocks: { role: string; name?: string | null }[] }) {
  return (
    <div className="print-sign">
      {blocks.map((block) => (
        <div key={block.role}>
          {block.name && <span>{block.name}</span>}
          {block.role}
        </div>
      ))}
    </div>
  );
}

export function PrintFooter({ left, right }: { left: string; right?: string }) {
  return (
    <div className="print-foot">
      <span>{left}</span>
      {right && <span>{right}</span>}
    </div>
  );
}
