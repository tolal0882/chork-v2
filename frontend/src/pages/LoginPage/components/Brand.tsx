export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true" style={{ width: 'auto', background: '#fff', borderRadius: 10, padding: '2px 6px', display: 'inline-flex', alignItems: 'center' }}>
      <img src={`${import.meta.env.BASE_URL}chrok-logo.png`} alt="" height={30} style={{ display: 'block', height: 30, width: 'auto' }} />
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
