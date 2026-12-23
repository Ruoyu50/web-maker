import { PROJECT_VERSION, ProjectSchema, type Project } from './project';

type RawProject = Record<string, unknown>;

/** A migration upgrades a raw project from version N to N + 1. */
export type Migration = (raw: RawProject) => RawProject;

type Raw = RawProject;

/** Registry: key N migrates version N → N + 1. Values are written out, not taken from defaults. */
export const migrations: Readonly<Record<number, Migration>> = {
  /** S2: sections can pin; elements get appear / move / parallax speed / feel. */
  1: (raw) => ({
    ...raw,
    version: 2,
    sections: ((raw.sections as Raw[] | undefined) ?? []).map((s) => ({
      ...s,
      pin: 0,
      elements: ((s.elements as Raw[] | undefined) ?? []).map((e) => ({
        ...e,
        appear: { type: 'none', stagger: false },
        move: null,
        speed: 1,
        feel: { preset: 'smooth', duration: 0.8, ease: 'power2.out' },
      })),
    })),
  }),
  /** S3: Appear can fade the element out again ("Fade out after"). */
  2: (raw) => ({
    ...raw,
    version: 3,
    sections: ((raw.sections as Raw[] | undefined) ?? []).map((s) => ({
      ...s,
      elements: ((s.elements as Raw[] | undefined) ?? []).map((e) => ({
        ...e,
        appear: { ...(e.appear as Raw), fadeOut: null },
      })),
    })),
  }),
  /** Enter / Leave: the one "Move while scrolling" becomes Enter and plays exactly as before. */
  3: (raw) => ({
    ...raw,
    version: 4,
    sections: ((raw.sections as Raw[] | undefined) ?? []).map((s) => ({
      ...s,
      elements: ((s.elements as Raw[] | undefined) ?? []).map(({ move, ...e }) => {
        const m = move as Raw | null | undefined;
        return { ...e, enter: m ? { pose: m.start, from: m.from, to: m.to, clearWindow: false } : null, leave: null };
      }),
    })),
  }),
};

export class ProjectFormatError extends Error {
  override name = 'ProjectFormatError';
}

/** Upgrade raw JSON to the current version and validate it. Throws ProjectFormatError. */
export function migrateProject(
  input: unknown,
  registry: Readonly<Record<number, Migration>> = migrations,
  targetVersion: number = PROJECT_VERSION,
): Project {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new ProjectFormatError('Not a project: expected an object');
  }
  let raw = input as RawProject;
  if (typeof raw.version !== 'number') {
    throw new ProjectFormatError('Not a project: missing numeric "version"');
  }
  if (raw.version > targetVersion) {
    throw new ProjectFormatError(
      `Project version ${raw.version} is newer than this app supports (${targetVersion})`,
    );
  }
  while ((raw.version as number) < targetVersion) {
    const from = raw.version as number;
    const step = registry[from];
    if (!step) throw new ProjectFormatError(`No migration from version ${from}`);
    raw = step(raw);
    if (raw.version !== from + 1) {
      throw new ProjectFormatError(`Migration from ${from} did not set version ${from + 1}`);
    }
  }
  const result = ProjectSchema.safeParse(raw);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ProjectFormatError(
      `Invalid project: ${first?.message ?? 'unknown error'} at ${first?.path.join('.') ?? ''}`,
    );
  }
  return result.data;
}
