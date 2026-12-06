import type { PlaybackTemplate } from '@mg/schema';
import { useCurrentSection, useProject } from '../../../store/selectors';
import { updateSection } from '../../../store/actions';
import { ColorField } from '../fields/ColorField';
import { NumberField } from '../fields/NumberField';
import { SelectField } from '../fields/SelectField';

const TEMPLATES: { value: PlaybackTemplate; label: string }[] = [
  { value: 'auto', label: 'Auto play' },
  { value: 'click', label: 'Click to advance' },
  { value: 'scrollPinned', label: 'Scroll story (pinned)' },
  { value: 'scrollTrigger', label: 'Scroll trigger' },
];

const TEMPLATE_HINTS: Partial<Record<PlaybackTemplate, string>> = {
  auto: 'Plays once when the section scrolls into view.',
  click: 'Each entrance waits for a click or →. ← steps back.',
  scrollPinned: 'The section stays on screen while the visitor scrolls; scrolling moves the timeline forwards and back.',
  scrollTrigger: 'Scrolls like a normal page. Each element plays its entrance once as it comes into view; exits are skipped.',
};

const SIZES = [
  { value: '1920x1080', label: '16:9 · 1920 × 1080' },
  { value: '1440x1080', label: '4:3 · 1440 × 1080' },
  { value: '1080x1080', label: '1:1 · 1080 × 1080' },
  { value: '1080x1920', label: '9:16 · 1080 × 1920' },
];

/** Shown when nothing is selected: properties of the current section. */
export function SectionSettings() {
  const section = useCurrentSection();
  const project = useProject();
  if (!section || !project) return null;
  const sizeKey = `${section.stage.width}x${section.stage.height}`;
  const sizeOptions = SIZES.some((s) => s.value === sizeKey) ? SIZES : [...SIZES, { value: sizeKey, label: `Custom · ${section.stage.width} × ${section.stage.height}` }];

  const stageField = (key: 'width' | 'height') => (update: (old: number) => number, live: boolean) =>
    updateSection(section.id, (s) => {
      s.stage[key] = Math.max(1, Math.round(update(s.stage[key])));
    }, live);

  return (
    <div className="inspector-section" data-testid="section-settings">
      <h3 className="inspector-section__title">Section</h3>
      <SelectField
        label="Playback"
        value={section.template}
        options={TEMPLATES}
        testId="field-template"
        onChange={(template) =>
          updateSection(section.id, (s) => {
            s.template = template;
          })
        }
      />
      <p className="field-hint" data-testid="template-hint">{TEMPLATE_HINTS[section.template]}</p>
      {section.template === 'scrollPinned' && (
        <NumberField
          label="Scroll length"
          value={section.templateOptions.scrollLength}
          min={0.5}
          step={0.5}
          suffix="screens"
          testId="field-scroll-length"
          onChange={(update, live) =>
            updateSection(section.id, (s) => {
              s.templateOptions.scrollLength = Math.max(0.5, Math.round(update(s.templateOptions.scrollLength) * 10) / 10);
            }, live)
          }
        />
      )}
      <SelectField
        label="Stage"
        value={sizeKey}
        options={sizeOptions}
        onChange={(v) => {
          const [w, h] = v.split('x').map(Number);
          updateSection(section.id, (s) => {
            s.stage = { width: w!, height: h! };
          });
        }}
      />
      <div className="field-grid">
        <NumberField label="W" value={section.stage.width} min={1} onChange={stageField('width')} />
        <NumberField label="H" value={section.stage.height} min={1} onChange={stageField('height')} />
      </div>
      <ColorField
        label="Background"
        value={section.background.color}
        tokens={project.tokens}
        onChange={(color, live) =>
          updateSection(section.id, (s) => {
            s.background.color = color;
          }, live)
        }
      />
    </div>
  );
}
