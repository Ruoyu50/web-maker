import { describe, expect, it } from 'vitest';
import { PROJECT_VERSION, ProjectFormatError, createProject, createRect, migrateProject, migrations, type Migration } from '../src';

describe('migrateProject', () => {
  it('accepts a current-version project unchanged', () => {
    const p = createProject();
    expect(migrateProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('rejects non-projects', () => {
    expect(() => migrateProject(null)).toThrow(ProjectFormatError);
    expect(() => migrateProject({ name: 'x' })).toThrow(/version/);
  });

  it('rejects projects from a newer app', () => {
    expect(() => migrateProject({ ...createProject(), version: PROJECT_VERSION + 1 })).toThrow(/newer/);
  });

  it('runs registered migrations in order', () => {
    // Pretend an old "v0" stored the title as `title`; v0 → v1 renames it.
    const current = createProject('Renamed');
    const { name: _name, ...rest } = current;
    const v0 = { ...rest, version: 0, title: 'Renamed' };
    const registry: Record<number, Migration> = {
      ...migrations,
      0: ({ title, ...raw }) => ({ ...raw, name: title, version: 1 }),
    };
    expect(migrateProject(v0, registry)).toEqual(current);
  });

  it('upgrades a v1 (S1) project: no pin, no behaviors', () => {
    const p = createProject();
    p.sections[0]!.elements.push(createRect({ x: 1, y: 2 }));
    const v1 = JSON.parse(JSON.stringify(p));
    v1.version = 1;
    delete v1.sections[0].pin;
    for (const key of ['appear', 'move', 'speed', 'feel']) delete v1.sections[0].elements[0][key];
    expect(migrateProject(v1)).toEqual(p);
  });

  it('fails when a migration step is missing', () => {
    expect(() => migrateProject({ version: 0 }, {}, 1)).toThrow(/No migration from version 0/);
  });

  it('reports validation errors with a path', () => {
    const bad = { ...createProject(), sections: [] };
    expect(() => migrateProject(bad)).toThrow(/sections/);
  });
});
