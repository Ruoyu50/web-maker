import type { Project } from '@mg/schema';

export interface ProjectSummary {
  id: string;
  name: string;
  /** When the page was last used: edited, created or opened. */
  updatedAt: number;
}

/**
 * Where projects live. The editor only talks to this interface, so a cloud backend
 * can replace IndexedDB later without touching the UI.
 */
export interface ProjectStorage {
  /** Most recently used first. */
  list(): Promise<ProjectSummary[]>;
  /** Returns the migrated, validated project, or null if missing. Rejects if it can't be read. */
  load(id: string): Promise<Project | null>;
  save(project: Project): Promise<void>;
  /** Note that a page was used, without rewriting its content. */
  touch(id: string, at: number): Promise<void>;
  remove(id: string): Promise<void>;
}
