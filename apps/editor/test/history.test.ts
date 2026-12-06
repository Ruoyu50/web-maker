import { beforeEach, describe, expect, it } from 'vitest';
import { createProject } from '@mg/schema';
import { useDocument } from '../src/store/documentStore';

const doc = () => useDocument.getState();
const rename = (name: string) =>
  doc().commit((p) => {
    p.name = name;
  });

beforeEach(() => doc().load(createProject('start')));

describe('document history', () => {
  it('undoes and redoes commits', () => {
    rename('a');
    rename('b');
    doc().undo();
    expect(doc().project!.name).toBe('a');
    doc().undo();
    expect(doc().project!.name).toBe('start');
    doc().redo();
    expect(doc().project!.name).toBe('a');
  });

  it('a new commit clears the redo stack', () => {
    rename('a');
    doc().undo();
    rename('c');
    expect(doc().future).toHaveLength(0);
  });

  it('ignores no-op commits', () => {
    rename('start');
    expect(doc().past).toHaveLength(0);
  });

  it('a gesture with many updates is one undo step', () => {
    doc().beginGesture();
    for (const n of ['g1', 'g2', 'g3']) {
      doc().updateGesture((p) => {
        p.name = n;
      });
    }
    doc().endGesture();
    expect(doc().project!.name).toBe('g3');
    expect(doc().past).toHaveLength(1);
    doc().undo();
    expect(doc().project!.name).toBe('start');
  });

  it('gesture updates are applied to the starting state, not cumulatively', () => {
    doc().commit((p) => {
      p.sections[0]!.height = 2;
    });
    doc().beginGesture();
    doc().updateGesture((p) => {
      p.sections[0]!.height += 1;
    });
    doc().updateGesture((p) => {
      p.sections[0]!.height += 1;
    });
    doc().endGesture();
    expect(doc().project!.sections[0]!.height).toBe(3);
  });

  it('amend corrects derived data without an undo step, also inside a gesture', () => {
    doc().amend((p) => {
      p.sections[0]!.height = 4;
    });
    expect(doc().past).toHaveLength(0);
    doc().beginGesture();
    doc().amend((p) => {
      p.sections[0]!.background = '#000000';
    });
    doc().updateGesture((p) => {
      p.name = 'g';
    });
    // The gesture's re-applied recipe keeps the amended value.
    expect(doc().project!.sections[0]!.background).toBe('#000000');
    doc().endGesture();
    doc().undo();
    expect(doc().project!.name).toBe('start');
    expect(doc().project!.sections[0]!.background).toBe('#000000');
  });

  it('cancelGesture restores the starting state', () => {
    doc().beginGesture();
    doc().updateGesture((p) => {
      p.name = 'x';
    });
    doc().cancelGesture();
    expect(doc().project!.name).toBe('start');
    expect(doc().past).toHaveLength(0);
  });
});
