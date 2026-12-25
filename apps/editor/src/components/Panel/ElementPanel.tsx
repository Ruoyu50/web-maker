import { PHASES, type Element, type Phase, type Project, type Section, type TextRole } from '@mg/schema';
import { getElements } from '../../model/sectionOps';
import { deleteSelection, duplicateSelection, editSelected, zOrder } from '../../store/actions';
import { useUi } from '../../store/uiStore';
import { ColorField } from '../fields/ColorField';
import { NumberField } from '../fields/NumberField';
import { Segmented } from '../fields/Segmented';
import { shared } from '../fields/mixed';
import { selectedGhosts } from '../../store/selectors';
import { PoseFields, ScrollFields } from './ScrollFields';

const TITLES: Record<Element['type'], string> = { rect: 'Rectangle', ellipse: 'Circle', text: 'Text', image: 'Image' };

const MOVE_NAMES: Record<Phase, string> = { enter: 'Enter', leave: 'Leave' };

const ROLES: { value: TextRole; label: string; title: string }[] = [
  { value: 'h1', label: 'H1', title: 'Big headline' },
  { value: 'h2', label: 'H2', title: 'Small headline' },
  { value: 'body', label: 'Body', title: 'Body text' },
];

/** Style of the selected element(s). Type-specific fields show when all selected share a type. */
export function ElementPanel({ project, section }: { project: Project; section: Section }) {
  const ids = useUi((s) => s.selectedIds);
  const ghostRefs = useUi((s) => s.ghosts);
  const els = getElements(section, ids);
  const ghosts = selectedGhosts(section, ghostRefs);
  if (els.length === 0) {
    if (ghosts.length === 0) return null;
    const [first] = ghosts;
    return (
      <>
        <header className="floating-panel__title">{ghosts.length === 1 ? `${TITLES[first!.el.type]} · ${MOVE_NAMES[first!.phase]}` : `${ghosts.length} selected`}</header>
        <PoseFields project={project} ghosts={ghosts} />
      </>
    );
  }
  const type = shared(els, (e) => e.type);
  const name = els.length === 1 ? TITLES[els[0]!.type] : `${els.length} elements`;
  const title = [name, ...PHASES.filter((p) => ghosts.some((g) => g.phase === p)).map((p) => MOVE_NAMES[p])].join(' + ');
  const palette = project.palette;

  return (
    <>
      <header className="floating-panel__title">{title}</header>
      {type === 'rect' && (
        <>
          <ColorField label="Fill" palette={palette} value={shared(els, (e) => (e as Extract<Element, { type: 'rect' }>).style.fill)} onChange={(v, live) => editSelected((e) => { if (e.type === 'rect') e.style.fill = v; }, live)} testId="field-fill" />
          <NumberField label="Corners" value={shared(els, (e) => (e as Extract<Element, { type: 'rect' }>).style.radius)} min={0} max={1000} onChange={(f, live) => editSelected((e) => { if (e.type === 'rect') e.style.radius = f(e.style.radius); }, live)} testId="field-radius" />
        </>
      )}
      {type === 'ellipse' && (
        <ColorField label="Fill" palette={palette} value={shared(els, (e) => (e as Extract<Element, { type: 'ellipse' }>).style.fill)} onChange={(v, live) => editSelected((e) => { if (e.type === 'ellipse') e.style.fill = v; }, live)} testId="field-fill" />
      )}
      {type === 'text' && (
        <>
          <Segmented label="Style" options={ROLES} value={shared(els, (e) => (e as Extract<Element, { type: 'text' }>).style.role)} onChange={(v) => editSelected((e) => { if (e.type === 'text') e.style.role = v; })} testId="field-role" />
          <ColorField label="Color" palette={palette} value={shared(els, (e) => (e as Extract<Element, { type: 'text' }>).style.color)} onChange={(v, live) => editSelected((e) => { if (e.type === 'text') e.style.color = v; }, live)} testId="field-color" />
          <Segmented
            label="Align"
            options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }] as const}
            value={shared(els, (e) => (e as Extract<Element, { type: 'text' }>).style.align)}
            onChange={(v) => editSelected((e) => { if (e.type === 'text') e.style.align = v; })}
          />
        </>
      )}
      {type === 'image' && (
        <>
          <Segmented
            label="Fit"
            options={[{ value: 'cover', label: 'Fill' }, { value: 'contain', label: 'Fit' }] as const}
            value={shared(els, (e) => (e as Extract<Element, { type: 'image' }>).style.fit)}
            onChange={(v) => editSelected((e) => { if (e.type === 'image') e.style.fit = v; })}
          />
          <NumberField label="Corners" value={shared(els, (e) => (e as Extract<Element, { type: 'image' }>).style.radius)} min={0} max={1000} onChange={(f, live) => editSelected((e) => { if (e.type === 'image') e.style.radius = f(e.style.radius); }, live)} />
        </>
      )}
      <NumberField label="Opacity" value={shared(els, (e) => e.opacity)} scale={100} min={0} max={1} suffix="%" onChange={(f, live) => editSelected((e) => { e.opacity = f(e.opacity); }, live)} testId="field-opacity" />
      <ScrollFields els={els} section={section} />
      <div className="floating-panel__actions">
        <button title="Duplicate (⌘D)" onClick={duplicateSelection}>Duplicate</button>
        <button title="Bring forward (⌘])" aria-label="Bring forward" onClick={() => zOrder('forward')}>↑</button>
        <button title="Send backward (⌘[)" aria-label="Send backward" onClick={() => zOrder('backward')}>↓</button>
        <button className="danger" title="Delete (⌫)" onClick={deleteSelection} data-testid="delete-element">Delete</button>
      </div>
    </>
  );
}
