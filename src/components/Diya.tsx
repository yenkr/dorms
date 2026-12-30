/** Small oil-lamp mark used as the logo. */
export function Diya({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <path className="flicker origin-bottom" d="M32 6c5 9 8 14 8 19a8 8 0 0 1-16 0c0-5 3-10 8-19z" fill="#f9c74f" />
      <path d="M32 14c2.5 5 4 8 4 11a4 4 0 0 1-8 0c0-3 1.5-6 4-11z" fill="#e8731a" />
      <path d="M6 38h52c-2 12-12 20-26 20S8 50 6 38z" fill="#c65a0c" />
      <path d="M6 38h52c-.4 2-1 3.6-1.8 5H7.8C7 41.6 6.4 40 6 38z" fill="#8b2e3c" />
    </svg>
  );
}
