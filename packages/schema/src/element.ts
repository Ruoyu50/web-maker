import { z } from 'zod';
import { ColorValueSchema, FontValueSchema, IdSchema } from './common';
import { TrackSchema } from './track';

export const ELEMENT_TYPES = ['rect', 'ellipse', 'text', 'image', 'group', 'svg', 'video'] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

/**
 * Geometry is in stage pixels and ABSOLUTE (relative to the stage, not the parent group).
 * x/y is the top-left of the unrotated box; rotation (degrees) is around the box center.
 * Z-order is the element's position in `section.elements` among its siblings (later = in front).
 */
const ElementBase = z.object({
  id: IdSchema,
  name: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
  rotation: z.number(),
  opacity: z.number().min(0).max(1),
  /** Id of the parent group, or null for top level. */
  parentId: IdSchema.nullable(),
  locked: z.boolean(),
  hidden: z.boolean(),
  tracks: z.array(TrackSchema),
});

const StrokeFields = {
  stroke: ColorValueSchema,
  /** 0 = no stroke. */
  strokeWidth: z.number().nonnegative(),
};

export const RectStyleSchema = z.object({
  fill: ColorValueSchema,
  ...StrokeFields,
  cornerRadius: z.number().nonnegative(),
});
export const EllipseStyleSchema = z.object({ fill: ColorValueSchema, ...StrokeFields });
export const TextStyleSchema = z.object({
  text: z.string(),
  fontFamily: FontValueSchema,
  fontSize: z.number().positive(),
  fontWeight: z.number().int().min(100).max(900),
  /** Multiplier of font size. */
  lineHeight: z.number().positive(),
  /** Pixels. */
  letterSpacing: z.number(),
  color: ColorValueSchema,
  align: z.enum(['left', 'center', 'right']),
});
export const ImageStyleSchema = z.object({
  assetId: IdSchema,
  fit: z.enum(['cover', 'contain', 'fill']),
  cornerRadius: z.number().nonnegative(),
});
export const SvgStyleSchema = z.object({ assetId: IdSchema });
export const VideoStyleSchema = z.object({
  assetId: IdSchema,
  fit: z.enum(['cover', 'contain', 'fill']),
  autoplay: z.boolean(),
  loop: z.boolean(),
  muted: z.boolean(),
});

export const RectElementSchema = ElementBase.extend({ type: z.literal('rect'), style: RectStyleSchema });
export const EllipseElementSchema = ElementBase.extend({
  type: z.literal('ellipse'),
  style: EllipseStyleSchema,
});
export const TextElementSchema = ElementBase.extend({ type: z.literal('text'), style: TextStyleSchema });
export const ImageElementSchema = ElementBase.extend({
  type: z.literal('image'),
  style: ImageStyleSchema,
  /** Alt text for screen readers. Empty string = decorative. */
  alt: z.string(),
});
/** A group's box is derived from its children; its rotation stays 0 in the editor. */
export const GroupElementSchema = ElementBase.extend({ type: z.literal('group') });
export const SvgElementSchema = ElementBase.extend({
  type: z.literal('svg'),
  style: SvgStyleSchema,
  alt: z.string(),
});
export const VideoElementSchema = ElementBase.extend({
  type: z.literal('video'),
  style: VideoStyleSchema,
  alt: z.string(),
});

export const ElementSchema = z.discriminatedUnion('type', [
  RectElementSchema,
  EllipseElementSchema,
  TextElementSchema,
  ImageElementSchema,
  GroupElementSchema,
  SvgElementSchema,
  VideoElementSchema,
]);

export type RectElement = z.infer<typeof RectElementSchema>;
export type EllipseElement = z.infer<typeof EllipseElementSchema>;
export type TextElement = z.infer<typeof TextElementSchema>;
export type ImageElement = z.infer<typeof ImageElementSchema>;
export type GroupElement = z.infer<typeof GroupElementSchema>;
export type SvgElement = z.infer<typeof SvgElementSchema>;
export type VideoElement = z.infer<typeof VideoElementSchema>;
export type Element = z.infer<typeof ElementSchema>;
export type TextStyle = z.infer<typeof TextStyleSchema>;
