import { z } from 'zod';
import { ColorSchema, IdSchema } from './common';
import { SectionSchema } from './section';
import { checkProjectIntegrity } from './integrity';

/** Bump when the stored shape changes, and add a migration in migrate.ts. */
export const PROJECT_VERSION = 1;

export const TypeRoleSchema = z.object({
  /** Design pixels. */
  size: z.number().positive(),
  weight: z.number().int().min(100).max(900),
  /** Multiplier of size. */
  lineHeight: z.number().positive(),
  /** Em. */
  letterSpacing: z.number(),
});
export type TypeRole = z.infer<typeof TypeRoleSchema>;

/** One font family, two headline sizes and a body size. */
export const TypeScaleSchema = z.object({
  /** CSS font-family list. */
  family: z.string().min(1),
  h1: TypeRoleSchema,
  h2: TypeRoleSchema,
  body: TypeRoleSchema,
});
export type TypeScale = z.infer<typeof TypeScaleSchema>;

/** Images, stored inline as data URLs so the project and the export are self-contained. */
export const AssetSchema = z.object({
  id: IdSchema,
  name: z.string(),
  mime: z.string().min(1),
  dataUrl: z.string().startsWith('data:'),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
  bytes: z.number().int().nonnegative(),
});
export type Asset = z.infer<typeof AssetSchema>;

const ProjectShape = z.object({
  version: z.literal(PROJECT_VERSION),
  id: IdSchema,
  name: z.string(),
  /** Swatches offered by every color field. */
  palette: z.array(ColorSchema),
  type: TypeScaleSchema,
  /** Top to bottom. */
  sections: z.array(SectionSchema).min(1),
  assets: z.array(AssetSchema),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const ProjectSchema = ProjectShape.superRefine((project, ctx) => {
  for (const issue of checkProjectIntegrity(project)) {
    ctx.addIssue({ code: 'custom', message: issue.message, path: issue.path });
  }
});
export type Project = z.infer<typeof ProjectShape>;
