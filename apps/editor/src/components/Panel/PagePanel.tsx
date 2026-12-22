import { SYSTEM_SANS, type Project, type TextRole } from '@mg/schema';
import { useDocument } from '../../store/documentStore';
import { updateProject } from '../../store/actions';
import { NumberField } from '../fields/NumberField';
import { SelectField } from '../fields/SelectField';

const FONTS = [
  { value: SYSTEM_SANS, label: 'Inter / Helvetica' },
  { value: '"Avenir Next", Avenir, "Segoe UI", sans-serif', label: 'Avenir' },
  { value: 'Futura, "Century Gothic", sans-serif', label: 'Futura' },
  { value: '"Gill Sans", "Gill Sans MT", Calibri, sans-serif', label: 'Gill Sans' },
  { value: 'system-ui, -apple-system, "Segoe UI", sans-serif', label: 'System UI' },
];

const ROLE_LABELS: Record<TextRole, string> = { h1: 'Headline 1', h2: 'Headline 2', body: 'Body' };

/** Page-wide look: the palette every color field offers, and the type scale. */
export function PagePanel({ project }: { project: Project }) {
  const fonts = FONTS.some((f) => f.value === project.type.family)
    ? FONTS
    : [...FONTS, { value: project.type.family, label: 'Custom' }];
  return (
    <div className="page-panel" data-testid="page-panel" onPointerDown={(e) => e.stopPropagation()}>
      <header className="floating-panel__title">Page style</header>
      <SelectField label="Font" value={project.type.family} options={fonts} onChange={(v) => updateProject((p) => void (p.type.family = v))} />
      {(['h1', 'h2', 'body'] as const).map((role) => (
        <NumberField
          key={role}
          label={ROLE_LABELS[role]}
          value={project.type[role].size}
          min={8}
          max={400}
          suffix="px"
          onChange={(f, live) => updateProject((p) => void (p.type[role].size = Math.round(f(p.type[role].size))), live)}
          testId={`field-size-${role}`}
        />
      ))}
      <div className="field field--palette">
        <span className="field__label">Palette</span>
        <div className="swatches">
          {project.palette.map((c, i) => (
            <label key={i} className="swatch" style={{ background: c }} title={c}>
              <input
                type="color"
                aria-label={`Palette color ${i + 1}`}
                value={/^#[0-9a-f]{6}$/i.test(c) ? c : '#000000'}
                onChange={(e) => {
                  useDocument.getState().beginGesture();
                  updateProject((p) => void (p.palette[i] = e.target.value.toUpperCase()), true);
                }}
                onBlur={() => useDocument.getState().endGesture()}
              />
            </label>
          ))}
        </div>
      </div>
      <p className="field-hint">Palette edits change the swatches offered, not colors already used.</p>
    </div>
  );
}
