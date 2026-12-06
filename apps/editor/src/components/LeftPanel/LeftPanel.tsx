import { SectionList } from './SectionList';
import { LayerTree } from './LayerTree';

export function LeftPanel() {
  return (
    <aside className="left-panel">
      <SectionList />
      <LayerTree />
    </aside>
  );
}
