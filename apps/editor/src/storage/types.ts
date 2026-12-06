import type { Project } from '@mg/schema';

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: number;
}

/**
 * Where projects live. The editor only talks to this interface, so a cloud backend
 * can replace IndexedDB later without touching the UI.
 */
export interface ProjectStorage {
  list(): Promise<ProjectSummary[]>;
  /** Returns the migrated, validated project, or null if missing. */
  load(id: string): Promise<Project | null>;
  save(project: Project): Promise<void>;
  remove(id: string): Promise<void>;
}
