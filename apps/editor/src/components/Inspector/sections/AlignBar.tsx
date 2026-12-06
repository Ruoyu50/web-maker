import { align, distribute } from '../../../store/actions';
import type { AlignOp } from '../../../model/align';

const ALIGN: { op: AlignOp; title: string; path: string }[] = [
  { op: 'left', title: 'Align left (⌥A)', path: 'M2 1v12M4 4h7M4 9h4' },
  { op: 'hcenter', title: 'Align horizontal centers (⌥H)', path: 'M7 1v12M3 4h8M5 9h4' },
  { op: 'right', title: 'Align right (⌥D)', path: 'M12 1v12M3 4h7M6 9h4' },
  { op: 'top', title: 'Align top (⌥W)', path: 'M1 2h12M4 4v7M9 4v4' },
  { op: 'vcenter', title: 'Align vertical centers (⌥V)', path: 'M1 7h12M4 3v8M9 5v4' },
  { op: 'bottom', title: 'Align bottom (⌥S)', path: 'M1 12h12M4 3v7M9 6v4' },
];

function Icon({ path }: { path: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d={path} />
    </svg>
  );
}

export function AlignBar({ count }: { count: number }) {
  return (
    <div className="inspector-section align-bar" data-testid="align-bar">
      {ALIGN.map((a) => (
        <button key={a.op} className="icon-btn" title={a.title} data-testid={`align-${a.op}`} onClick={() => align(a.op)}>
          <Icon path={a.path} />
        </button>
      ))}
      <button className="icon-btn" title="Distribute horizontal spacing (⌥⇧H)" disabled={count < 3} onClick={() => distribute('horizontal')} data-testid="distribute-h">
        <Icon path="M1 2v10M13 2v10M5 4h4v6H5z" />
      </button>
      <button className="icon-btn" title="Distribute vertical spacing (⌥⇧V)" disabled={count < 3} onClick={() => distribute('vertical')} data-testid="distribute-v">
        <Icon path="M2 1h10M2 13h10M4 5h6v4H4z" />
      </button>
    </div>
  );
}
