import { MAX_PIN, MAX_SECTION_HEIGHT, MIN_SECTION_HEIGHT, type Project, type Section } from '@mg/schema';
import { addSection, deleteSection, moveSection, setPin, updateSection } from '../../store/actions';
import { CheckField } from '../fields/CheckField';
import { ColorField } from '../fields/ColorField';
import { NumberField } from '../fields/NumberField';

const DEFAULT_PIN = 2;

/** Settings of the selected section. */
export function SectionPanel({ project, section }: { project: Project; section: Section }) {
  const index = project.sections.findIndex((s) => s.id === section.id);
  const pinned = section.pin > 0;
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
      {pinned ? (
        <div className="field" title="A pinned section is one screen tall; its pin length sets how long it stays">
          <span className="field__label">Height</span>
          <span className="field__static" data-testid="field-section-height-pinned">1 screen</span>
        </div>
      ) : (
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
      )}
      <CheckField
        label="Pin while scrolling"
        title="The section stays on screen while the page scrolls on; moves inside it play during that stretch"
        value={pinned}
        onChange={(on) => setPin(section.id, on ? DEFAULT_PIN : 0)}
        testId="field-pin"
      />
      {pinned && (
        <NumberField
          label="Pin for"
          value={section.pin}
          step={0.5}
          min={0.5}
          max={MAX_PIN}
          suffix="screens"
          onChange={(f, live) => setPin(section.id, (old) => Math.max(0.5, f(old)), live)}
          testId="field-pin-length"
        />
      )}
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
