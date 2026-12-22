import { migrateProject, type Project } from '@mg/schema';
import type { ProjectStorage } from './types';

/** In-memory storage for tests. Stores JSON so it behaves like a real round trip. */
export function createMemoryStorage(): ProjectStorage {
  const rows = new Map<string, string>();
  return {
    async list() {
      return [...rows.values()]
        .map((json) => JSON.parse(json) as Project)
        .map(({ id, name, updatedAt }) => ({ id, name, updatedAt }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
    },
    async load(id) {
      const json = rows.get(id);
      return json ? migrateProject(JSON.parse(json)) : null;
    },
    async save(project) {
      rows.set(project.id, JSON.stringify(project));
    },
    async touch(id, at) {
      const json = rows.get(id);
      if (json) rows.set(id, JSON.stringify({ ...JSON.parse(json), updatedAt: at }));
    },
    async remove(id) {
      rows.delete(id);
    },
  };
}
