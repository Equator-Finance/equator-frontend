/** Equator mark: a globe with the gold equator line (the locked rate). */
export default function Mark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <line x1="1" y1="16" x2="31" y2="16" stroke="#D99A16" strokeWidth="3" />
    </svg>
  );
}
