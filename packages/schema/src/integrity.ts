import type { FeelRef } from './feel';
import type { Project } from './project';

export interface IntegrityIssue {
  message: string;
  path: (string | number)[];
}

/**
 * Cross-reference checks zod's shape validation can't express:
 * unique ids, parent links, feel/asset/token references.
 */
export function checkProjectIntegrity(project: Project): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const add = (message: string, path: (string | number)[]) => issues.push({ message, path });

  const feelIds = new Set(project.feels.map((f) => f.id));
  const assetIds = new Set(project.assets.map((a) => a.id));
  const colorTokens = new Set(project.tokens.colors.map((t) => t.id));
  const fontTokens = new Set(project.tokens.fonts.map((t) => t.id));
  const seen = new Set<string>();
  const unique = (id: string, path: (string | number)[]) => {
    if (seen.has(id)) add(`Duplicate id "${id}"`, path);
    seen.add(id);
  };
  const checkFeel = (feel: FeelRef, path: (string | number)[]) => {
    if (feel.kind === 'preset' && !feelIds.has(feel.presetId)) {
      add(`Unknown feel preset "${feel.presetId}"`, path);
    }
  };
  const checkColor = (value: unknown, path: (string | number)[]) => {
    if (typeof value === 'object' && value && 'token' in value) {
      const token = (value as { token: string }).token;
      if (!colorTokens.has(token)) add(`Unknown color token "${token}"`, path);
    }
  };

  if (!feelIds.has(project.defaultFeelId)) add('defaultFeelId does not match a feel', ['defaultFeelId']);

  project.sections.forEach((section, si) => {
    const sp = ['sections', si];
    unique(section.id, [...sp, 'id']);
    checkFeel(section.transition.feel, [...sp, 'transition', 'feel']);
    checkColor(section.background.color, [...sp, 'background', 'color']);
    if (section.background.imageAssetId && !assetIds.has(section.background.imageAssetId)) {
      add('Unknown background asset', [...sp, 'background', 'imageAssetId']);
    }

    const byId = new Map(section.elements.map((e) => [e.id, e]));
    section.elements.forEach((el, ei) => {
      const ep = [...sp, 'elements', ei];
      unique(el.id, [...ep, 'id']);
      if (el.parentId !== null) {
        const parent = byId.get(el.parentId);
        if (!parent) add(`Parent "${el.parentId}" not found in section`, [...ep, 'parentId']);
        else if (parent.type !== 'group') add('Parent must be a group', [...ep, 'parentId']);
      }
      // Cycle check: walk up at most elements.length steps.
      let cursor = el.parentId;
      for (let steps = 0; cursor !== null; steps++) {
        if (cursor === el.id || steps > section.elements.length) {
          add('Parent cycle', [...ep, 'parentId']);
          break;
        }
        cursor = byId.get(cursor)?.parentId ?? null;
      }
      if ('style' in el) {
        const style = el.style as Record<string, unknown>;
        for (const key of ['fill', 'stroke', 'color']) {
          if (key in style) checkColor(style[key], [...ep, 'style', key]);
        }
        if ('fontFamily' in style) {
          const font = style.fontFamily;
          if (typeof font === 'object' && font && !fontTokens.has((font as { token: string }).token)) {
            add('Unknown font token', [...ep, 'style', 'fontFamily']);
          }
        }
        if ('assetId' in style && !assetIds.has(style.assetId as string)) {
          add(`Unknown asset "${String(style.assetId)}"`, [...ep, 'style', 'assetId']);
        }
      }
      el.tracks.forEach((track, ti) => {
        const tp = [...ep, 'tracks', ti];
        unique(track.id, [...tp, 'id']);
        checkFeel(track.feel, [...tp, 'feel']);
      });
    });
  });

  return issues;
}
