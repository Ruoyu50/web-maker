import { z } from 'zod';
import { IdSchema } from './common';
import { FeelPresetSchema } from './feel';
import { SectionSchema } from './section';
import { checkProjectIntegrity } from './integrity';

/** Bump when the stored shape changes, and add a migration in migrate.ts. */
export const PROJECT_VERSION = 1;

export const ColorTokenSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  value: z.string().min(1),
});
export const FontTokenSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  family: z.string().min(1),
  /** CSS fallback stack appended after the family. */
  fallback: z.string(),
});
export const TokensSchema = z.object({
  colors: z.array(ColorTokenSchema),
  fonts: z.array(FontTokenSchema),
});
export type ColorToken = z.infer<typeof ColorTokenSchema>;
export type FontToken = z.infer<typeof FontTokenSchema>;
export type Tokens = z.infer<typeof TokensSchema>;

/** Binary media, stored inline as a data URL so the project and export are self-contained. */
export const AssetSchema = z.object({
  id: IdSchema,
  name: z.string(),
  kind: z.enum(['image', 'svg', 'video']),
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
  tokens: TokensSchema,
  feels: z.array(FeelPresetSchema).min(1),
  /** Feel used by newly added tracks. */
  defaultFeelId: IdSchema,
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
