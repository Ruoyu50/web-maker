import type { Element } from '@mg/schema';
import type { DropPosition } from '../../model/structure';
import { renameElement, toggleFlag } from '../../store/actions';
import { useUi } from '../../store/uiStore';
import { InlineText } from '../common/InlineText';
import { EyeIcon, LockIcon } from '../common/icons';

const TYPE_ICON: Record<Element['type'], string> = {
  rect: '▭',
  ellipse: '◯',
  text: 'T',
  image: '▨',
  group: '▤',
  svg: '◇',
  video: '▶',
};

interface Props {
  el: Element;
  depth: number;
  selected: boolean;
  collapsed: boolean;
  drop: DropPosition | null;
  onDragStart(): void;
  onDragOverRow(position: DropPosition): void;
  onDrop(position: DropPosition): void;
  onDragEnd(): void;
}

export function LayerRow({ el, depth, selected, collapsed, drop, ...dnd }: Props) {
  const isGroup = el.type === 'group';

  const onClick = (e: React.MouseEvent) => {
    const ui = useUi.getState();
    if (e.shiftKey || e.metaKey || e.ctrlKey) ui.toggleSelect(el.id);
    else ui.select([el.id]);
  };

  const positionOf = (e: React.DragEvent<HTMLLIElement>): DropPosition => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = (e.clientY - r.top) / r.height;
    // Groups accept drops into their middle third.
    return isGroup && t > 0.3 && t < 0.7 ? 'inside' : t < 0.5 ? 'above' : 'below';
  };
  const onDragOver = (e: React.DragEvent<HTMLLIElement>) => {
    e.preventDefault();
    dnd.onDragOverRow(positionOf(e));
  };

  return (
    <li
      className={`layer-row ${selected ? 'is-selected' : ''} ${el.hidden ? 'is-hidden' : ''} ${drop ? `drop-${drop}` : ''}`}
      style={{ paddingLeft: 8 + depth * 14 }}
      data-testid="layer-row"
      data-id={el.id}
      draggable
      onClick={onClick}
      onPointerEnter={() => useUi.getState().set({ hoveredId: el.id })}
      onPointerLeave={() => useUi.getState().set({ hoveredId: null })}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', el.id);
        dnd.onDragStart();
      }}
      onDragOver={onDragOver}
      onDrop={(e) => {
        e.preventDefault();
        // From the event, not the last dragover: both can arrive before React re-renders.
        dnd.onDrop(positionOf(e));
      }}
      onDragEnd={dnd.onDragEnd}
    >
      {isGroup ? (
        <button
          className="layer-row__chevron"
          aria-label={collapsed ? 'Expand group' : 'Collapse group'}
          onClick={(e) => {
            e.stopPropagation();
            const ui = useUi.getState();
            ui.set({ collapsedGroups: { ...ui.collapsedGroups, [el.id]: !collapsed } });
          }}
        >
          {collapsed ? '▸' : '▾'}
        </button>
      ) : (
        <span className="layer-row__chevron" />
      )}
      <span className="layer-row__icon">{TYPE_ICON[el.type]}</span>
      <InlineText className="layer-row__name" value={el.name} editOn="doubleClick" onCommit={(v) => renameElement(el.id, v)} />
      <span className="layer-row__flags">
        <button
          className={`flag ${el.locked ? 'is-on' : ''}`}
          title={el.locked ? 'Unlock (⇧⌘L)' : 'Lock (⇧⌘L)'}
          data-testid="toggle-lock"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlag('locked', [el.id]);
          }}
        >
          <LockIcon locked={el.locked} />
        </button>
        <button
          className={`flag ${el.hidden ? 'is-on' : ''}`}
          title={el.hidden ? 'Show (⇧⌘H)' : 'Hide (⇧⌘H)'}
          data-testid="toggle-hide"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlag('hidden', [el.id]);
          }}
        >
          <EyeIcon hidden={el.hidden} />
        </button>
      </span>
    </li>
  );
}
