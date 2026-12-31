import type { ReactNode } from 'react';

interface Props {
  title?: string;
  onBack: () => void;
  /** Further elements after the title. */
  children?: ReactNode;
}

/** Top of every screen except the first one. The app has no other visible way back when it is installed. */
export default function ScreenHeader({ title, onBack, children }: Props) {
  return (
    <header className="bar">
      <button className="icon" aria-label="Zurück" onClick={onBack}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      {title && <h1>{title}</h1>}
      {children}
    </header>
  );
}
