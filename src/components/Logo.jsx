/** LAWRENCE & MAYO – FESTIVE VISION wordmark (text-only campaign lock-up). */
export default function Logo({ small = false }) {
  return (
    <span className={`logo ${small ? 'logo-small' : ''}`}>
      <span className="logo-brand">LAWRENCE &amp; MAYO</span>
      <span className="logo-sub">Festive Vision</span>
    </span>
  );
}
