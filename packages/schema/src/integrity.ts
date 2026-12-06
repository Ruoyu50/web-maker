import type { Project } from './project';

export interface IntegrityIssue {
  message: string;
  path: (string | number)[];
}

/** Checks zod shapes can't express: unique ids and asset references. */
export function checkProjectIntegrity(project: Project): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const assetIds = new Set(project.assets.map((a) => a.id));
  const seen = new Set<string>();
  const unique = (id: string, path: (string | number)[]) => {
    if (seen.has(id)) issues.push({ message: `Duplicate id "${id}"`, path });
    seen.add(id);
  };

  project.sections.forEach((section, si) => {
    unique(section.id, ['sections', si, 'id']);
    section.elements.forEach((el, ei) => {
      const path = ['sections', si, 'elements', ei];
      unique(el.id, [...path, 'id']);
      if (el.type === 'image' && !assetIds.has(el.style.assetId)) {
        issues.push({ message: `Unknown asset "${el.style.assetId}"`, path: [...path, 'style', 'assetId'] });
      }
    });
  });
  return issues;
}
