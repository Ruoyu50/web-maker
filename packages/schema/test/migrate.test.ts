import { describe, expect, it } from 'vitest';
import { PROJECT_VERSION, ProjectFormatError, createProject, migrateProject, migrations, type Migration } from '../src';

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
    // Pretend an old "v0" stored the title as `title`; v0 → v1 renames it, then the real steps run.
    const current = createProject('Renamed');
    const { name: _name, ...rest } = current;
    const v0 = { ...rest, version: 0, title: 'Renamed' };
    const registry: Record<number, Migration> = {
      ...migrations,
      0: ({ title, ...raw }) => ({ ...raw, name: title, version: 1 }),
    };
    expect(migrateProject(v0, registry)).toEqual(current);
  });

  it('v1 → v2 adds an empty timeline sequence to every section', () => {
    const current = createProject();
    const v1 = {
      ...current,
      version: 1,
      sections: current.sections.map(({ sequence: _s, ...s }) => s),
    };
    const migrated = migrateProject(JSON.parse(JSON.stringify(v1)));
    expect(migrated.version).toBe(2);
    expect(migrated.sections[0]!.sequence).toEqual([]);
  });

  it('fails when a migration step is missing', () => {
    expect(() => migrateProject({ version: 0 }, {}, 1)).toThrow(/No migration from version 0/);
  });

  it('reports validation errors with a path', () => {
    const bad = { ...createProject(), sections: [] };
    expect(() => migrateProject(bad)).toThrow(/sections/);
  });
});
