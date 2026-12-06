import { useState } from 'react';

interface Props {
  value: string;
  onCommit(value: string): void;
  className?: string;
  testId?: string;
  /** Start editing on double-click (default) or single click. */
  editOn?: 'click' | 'doubleClick';
}

/** Text that turns into an input for renaming. Enter/blur commits, Escape cancels. */
export function InlineText({ value, onCommit, className = '', testId, editOn = 'click' }: Props) {
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    const start = () => setDraft(value);
    return (
      <span
        className={`inline-text ${className}`}
        data-testid={testId}
        onClick={editOn === 'click' ? start : undefined}
        onDoubleClick={editOn === 'doubleClick' ? start : undefined}
        title={editOn === 'click' ? 'Click to rename' : 'Double-click to rename'}
      >
        {value || 'Untitled'}
      </span>
    );
  }

  const commit = () => {
    const next = draft.trim();
    setDraft(null);
    if (next && next !== value) onCommit(next);
  };

  return (
    <input
      className={`inline-text inline-text--editing ${className}`}
      data-testid={testId && `${testId}-input`}
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}
