export default function Logo({ small = false }) {
  return (
    <span className={`logo ${small ? 'logo-small' : ''}`}>
      <svg className="logo-mark" viewBox="0 0 64 28" aria-hidden="true">
        <path d="M3 6h24c1 0 2 1 2 2.3-.3 7.6-4.5 13.7-12 13.7C9 22 4 17 3 8.5 2.8 7 2 6 3 6zM61 6H37c-1 0-2 1-2 2.3.3 7.6 4.5 13.7 12 13.7 8 0 13-5 14-13.5.2-1.5 1-2.5 0-2.5z" fill="currentColor" />
        <path d="M29 9c1.2-1.4 4.8-1.4 6 0" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </svg>
      <span className="logo-word">
        SHADE<em>AR</em>
      </span>
    </span>
  );
}
