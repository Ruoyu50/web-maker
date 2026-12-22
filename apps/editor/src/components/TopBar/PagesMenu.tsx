import { useCallback, useEffect, useRef, useState } from 'react';
import { formatWhen } from '../../lib/when';
import type { ProjectSummary } from '../../storage/types';
import { deletePage, listPages, newPage, openPageById } from '../../store/pages';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';

/** The "Pages" button and its list: open, create and delete the pages saved in this browser. */
export function PagesMenu() {
  const open = useUi((s) => s.pagesOpen);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!hostRef.current?.contains(e.target as Node)) close();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [open]);

  return (
    <div className="topbar__popover-host pages" ref={hostRef}>
      <button
        className={`btn ${open ? 'is-active' : ''}`}
        title="Your pages: open, create or delete"
        aria-expanded={open}
        data-testid="pages"
        onClick={() => useUi.getState().set({ pagesOpen: !open, pagePanelOpen: false })}
      >
        Pages
      </button>
      {open && <PagesList />}
    </div>
  );
}

const close = () => useUi.getState().set({ pagesOpen: false });

function PagesList() {
  const [pages, setPages] = useState<ProjectSummary[] | 'loading' | 'failed'>('loading');
  const currentId = useDocument((s) => s.project?.id);
  const currentName = useDocument((s) => s.project?.name);

  const refresh = useCallback(async () => {
    try {
      setPages(await listPages());
    } catch (err) {
      console.error('Could not list the pages', err);
      setPages('failed');
    }
  }, []);
  useEffect(() => void refresh(), [refresh, currentId]);

  const onDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete “${name}”? This can’t be undone.`)) return;
    await deletePage(id, name);
    await refresh();
  };

  return (
    <div className="pages__menu" data-testid="pages-menu">
      <button className="btn pages__new" data-testid="new-page" onClick={async () => (await newPage()) && close()}>
        New page
      </button>
      {pages === 'failed' && <p className="field-hint pages__message">Couldn’t read the pages saved in this browser.</p>}
      {Array.isArray(pages) && (
        <ul className="pages__list">
          {pages.map((p) => {
            const current = p.id === currentId;
            // The open page may have been renamed a moment ago and not saved yet.
            const name = (current ? currentName : p.name) || 'Untitled';
            return (
              <li key={p.id} className={`pages__row ${current ? 'pages__row--current' : ''}`} data-testid="page-row">
                <button
                  className="pages__open"
                  title={name}
                  aria-current={current ? 'page' : undefined}
                  onClick={async () => (await openPageById(p.id, name)) && close()}
                >
                  <span className="pages__name">{name}</span>
                  {current && <span className="pages__current">Current</span>}
                  <span className="pages__when" title="Last used">{formatWhen(p.updatedAt)}</span>
                </button>
                <button className="icon-btn pages__delete" title="Delete page" aria-label={`Delete ${name}`} onClick={() => void onDelete(p.id, name)}>
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
