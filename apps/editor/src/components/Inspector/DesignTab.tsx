import { useProject, useSelectedElements } from '../../store/selectors';
import { AlignBar } from './sections/AlignBar';
import { TransformSection } from './sections/TransformSection';
import { ShapeSection } from './sections/ShapeSection';
import { TextSection } from './sections/TextSection';
import { ImageSection } from './sections/ImageSection';
import { SectionSettings } from './sections/SectionSettings';

/** Shows only the property groups every selected element has. */
export function DesignTab() {
  const project = useProject();
  const selected = useSelectedElements();
  if (!project) return null;
  if (selected.length === 0) return <SectionSettings />;

  const all = (pred: (t: string) => boolean) => selected.every((e) => pred(e.type));
  const ids = selected.map((e) => e.id);
  return (
    <>
      <AlignBar count={selected.length} />
      <TransformSection elements={selected} ids={ids} />
      {all((t) => t === 'rect' || t === 'ellipse') && <ShapeSection elements={selected} ids={ids} tokens={project.tokens} />}
      {all((t) => t === 'text') && <TextSection elements={selected} ids={ids} tokens={project.tokens} />}
      {all((t) => t === 'image') && <ImageSection elements={selected} ids={ids} />}
    </>
  );
}
