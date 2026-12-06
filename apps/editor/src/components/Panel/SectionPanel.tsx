import { MAX_SECTION_HEIGHT, MIN_SECTION_HEIGHT, type Project, type Section } from '@mg/schema';
import { addSection, deleteSection, moveSection, updateSection } from '../../store/actions';
import { ColorField } from '../fields/ColorField';
import { NumberField } from '../fields/NumberField';

/** Settings of the selected section. */
export function SectionPanel({ project, section }: { project: Project; section: Section }) {
  const index = project.sections.findIndex((s) => s.id === section.id);
  return (
    <>
      <header className="floating-panel__title">
        <input
          key={section.id}
          className="floating-panel__name"
          aria-label="Section name"
          defaultValue={section.name}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (name && name !== section.name) updateSection(section.id, (s) => void (s.name = name));
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      </header>
      <NumberField
        label="Height"
        value={section.height}
        step={0.5}
        min={MIN_SECTION_HEIGHT}
        max={MAX_SECTION_HEIGHT}
        suffix="screens"
        onChange={(f, live) => updateSection(section.id, (s) => void (s.height = Math.round(f(s.height) * 2) / 2), live)}
        testId="field-section-height"
      />
      <ColorField
        label="Background"
        palette={project.palette}
        value={section.background}
        onChange={(v, live) => updateSection(section.id, (s) => void (s.background = v), live)}
        testId="field-background"
      />
      <div className="floating-panel__actions">
        <button aria-label="Move section up" title="Move up" disabled={index === 0} onClick={() => moveSection(section.id, -1)}>↑</button>
        <button aria-label="Move section down" title="Move down" disabled={index === project.sections.length - 1} onClick={() => moveSection(section.id, 1)}>↓</button>
        <button onClick={addSection} data-testid="add-section-below">Add below</button>
        <button className="danger" disabled={project.sections.length <= 1} onClick={() => deleteSection(section.id)} data-testid="delete-section">Delete</button>
      </div>
    </>
  );
}
