export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 52 52">
        <path d="M9 22 26 10l17 12" />
        <path d="M26 11v29" />
        <path d="M26 40c0 6-10 6-10 0" />
      </svg>
    </span>
  );
}

export function Brand({ titleId }: { titleId?: string }) {
  return (
    <a className="brand" href="#login" aria-label="Chrok sign in">
      <BrandMark />
      <span>
        <b id={titleId}>CHROK</b>
        <small>ច្រក</small>
      </span>
    </a>
  );
}
