import { TopBar } from './components/TopBar/TopBar';
import { LeftPanel } from './components/LeftPanel/LeftPanel';
import { Canvas } from './components/Canvas/Canvas';
import { Inspector } from './components/Inspector/Inspector';
import { Timeline } from './components/Timeline/Timeline';
import { PreviewOverlay } from './components/Preview/PreviewOverlay';
import { useShortcuts } from './hooks/useShortcuts';
import { useUi } from './store/uiStore';

export function App() {
  useShortcuts();
  const previewOpen = useUi((s) => s.previewOpen);
  return (
    <div className="app">
      <TopBar />
      <LeftPanel />
      <Canvas />
      <Inspector />
      <Timeline />
      {previewOpen && <PreviewOverlay />}
    </div>
  );
}
