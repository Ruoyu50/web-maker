import { useProject, useCurrentSection } from '../../store/selectors';
import { addSection, deleteSection, moveSection, selectSection, updateSection } from '../../store/actions';
import { InlineText } from '../common/InlineText';

export function SectionList() {
  const project = useProject();
  const current = useCurrentSection();
  if (!project) return null;
  const sections = project.sections;

  return (
    <section className="panel-block">
      <header className="panel-block__header">
        <span>Sections</span>
        <button className="icon-btn" title="Add section" onClick={addSection} data-testid="add-section">+</button>
      </header>
      <ul className="section-list" data-testid="section-list">
        {sections.map((s, i) => (
          <li
            key={s.id}
            className={`section-row ${s.id === current?.id ? 'is-selected' : ''}`}
            onClick={() => selectSection(s.id)}
          >
            <span className="section-row__index">{i + 1}</span>
            <InlineText
              className="section-row__name"
              value={s.name}
              editOn="doubleClick"
              onCommit={(name) =>
                updateSection(s.id, (draft) => {
                  draft.name = name;
                })
              }
            />
            <span className="section-row__actions" onClick={(e) => e.stopPropagation()}>
              <button className="icon-btn" title="Move up" disabled={i === 0} onClick={() => moveSection(s.id, -1)}>↑</button>
              <button className="icon-btn" title="Move down" disabled={i === sections.length - 1} onClick={() => moveSection(s.id, 1)}>↓</button>
              <button className="icon-btn" title="Delete section" disabled={sections.length <= 1} onClick={() => deleteSection(s.id)}>×</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
