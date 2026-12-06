const svg = { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3 };

export function LockIcon({ locked }: { locked: boolean }) {
  return (
    <svg {...svg}>
      <rect x="3" y="6.5" width="8" height="5.5" rx="1" />
      <path d={locked ? 'M4.8 6.5V4.8a2.2 2.2 0 014.4 0v1.7' : 'M4.8 6.5V4.8a2.2 2.2 0 014.3-.6'} />
    </svg>
  );
}

export function EyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg {...svg}>
      <path d="M1.5 7s2-3.8 5.5-3.8S12.5 7 12.5 7 10.5 10.8 7 10.8 1.5 7 1.5 7z" />
      {hidden ? <path d="M2.5 11.5l9-9" /> : <circle cx="7" cy="7" r="1.6" />}
    </svg>
  );
}
