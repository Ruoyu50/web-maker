import Dexie, { type Table } from 'dexie';
import { migrateProject, type Project } from '@mg/schema';
import type { ProjectStorage, ProjectSummary } from './types';

interface ProjectRow {
  id: string;
  name: string;
  updatedAt: number;
  /** Stored raw so older versions can be migrated on load. */
  data: unknown;
}

class MgDatabase extends Dexie {
  projects!: Table<ProjectRow, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({ projects: 'id, updatedAt' });
  }
}

/** `mg-scroll`: the scroll-page format. Projects from the earlier slide prototype (`mg-tool`) are not read. */
export function createDexieStorage(dbName = 'mg-scroll'): ProjectStorage {
  const db = new MgDatabase(dbName);
  return {
    async list(): Promise<ProjectSummary[]> {
      const rows = await db.projects.orderBy('updatedAt').reverse().toArray();
      return rows.map(({ id, name, updatedAt }) => ({ id, name, updatedAt }));
    },
    async load(id) {
      const row = await db.projects.get(id);
      return row ? migrateProject(row.data) : null;
    },
    async save(project: Project) {
      await db.projects.put({ id: project.id, name: project.name, updatedAt: project.updatedAt, data: project });
    },
    async touch(id, at) {
      await db.projects.update(id, { updatedAt: at });
    },
    async remove(id) {
      await db.projects.delete(id);
    },
  };
}
