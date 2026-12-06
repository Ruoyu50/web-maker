import { useRef, useState } from 'react';
import { childrenOf, type Element, type Section } from '@mg/schema';
import { useCurrentSection } from '../../store/selectors';
import { useUi } from '../../store/uiStore';
import { dropInTree } from '../../store/actions';
import type { DropPosition } from '../../model/structure';
import { LayerRow } from './LayerRow';

export interface DropTarget {
  id: string;
  position: DropPosition;
}

interface Row {
  el: Element;
  depth: number;
}

/** Flatten the tree front-to-back (top of the list = in front), skipping collapsed groups. */
function visibleRows(section: Section, collapsed: Record<string, boolean>): Row[] {
  const rows: Row[] = [];
  const visit = (parentId: string | null, depth: number) => {
    for (const el of [...childrenOf(section, parentId)].reverse()) {
      rows.push({ el, depth });
      if (el.type === 'group' && !collapsed[el.id]) visit(el.id, depth + 1);
    }
  };
  visit(null, 0);
  return rows;
}

export function LayerTree() {
  const section = useCurrentSection();
  const collapsed = useUi((s) => s.collapsedGroups);
  const selectedIds = useUi((s) => s.selectedIds);
  // A ref, not state: dragstart and drop can both fire before React re-renders.
  const dragIds = useRef<string[] | null>(null);
  const [drop, setDrop] = useState<DropTarget | null>(null);
  if (!section) return null;

  const rows = visibleRows(section, collapsed);
  const selected = new Set(selectedIds);

  const onDrop = (id: string, position: DropPosition) => {
    if (dragIds.current) dropInTree(dragIds.current, id, position);
    dragIds.current = null;
    setDrop(null);
  };

  return (
    <section className="panel-block panel-block--grow">
      <header className="panel-block__header">
        <span>Layers</span>
      </header>
      {rows.length === 0 ? (
        <p className="empty-hint">Draw a shape (R, O, T) or drop an image on the canvas.</p>
      ) : (
        <ul className="layer-tree" data-testid="layer-tree" onDragLeave={() => setDrop(null)}>
          {rows.map(({ el, depth }) => (
            <LayerRow
              key={el.id}
              el={el}
              depth={depth}
              selected={selected.has(el.id)}
              collapsed={!!collapsed[el.id]}
              drop={drop?.id === el.id ? drop.position : null}
              onDragStart={() => (dragIds.current = selected.has(el.id) ? selectedIds : [el.id])}
              onDragOverRow={(position) => setDrop({ id: el.id, position })}
              onDrop={(position) => onDrop(el.id, position)}
              onDragEnd={() => {
                dragIds.current = null;
                setDrop(null);
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
