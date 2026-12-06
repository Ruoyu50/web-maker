import { describe, expect, it } from 'vitest';
import { PROJECT_VERSION, ProjectFormatError, createProject, migrateProject, type Migration } from '../src';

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
    // Pretend the current project shape is "v1" and an old "v0" stored the title as `title`.
    const current = createProject('Renamed');
    const { name: _name, ...rest } = current;
    const v0 = { ...rest, version: 0, title: 'Renamed' };
    const registry: Record<number, Migration> = {
      0: ({ title, ...raw }) => ({ ...raw, name: title, version: 1 }),
    };
    expect(migrateProject(v0, registry, 1)).toEqual(current);
  });

  it('fails when a migration step is missing', () => {
    expect(() => migrateProject({ version: 0 }, {}, 1)).toThrow(/No migration from version 0/);
  });

  it('reports validation errors with a path', () => {
    const bad = { ...createProject(), sections: [] };
    expect(() => migrateProject(bad)).toThrow(/sections/);
  });
});
