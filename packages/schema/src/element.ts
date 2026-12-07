import { z } from 'zod';
import { BehaviorFields } from './behavior';
import { ColorSchema, IdSchema } from './common';

export const ELEMENT_TYPES = ['rect', 'ellipse', 'text', 'image'] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

export const TEXT_ROLES = ['h1', 'h2', 'body'] as const;
export const TextRoleSchema = z.enum(TEXT_ROLES);
export type TextRole = z.infer<typeof TextRoleSchema>;

/**
 * Geometry is in design pixels relative to the section's stage (PAGE_WIDTH wide).
 * x/y is the top-left of the unrotated box; rotation (degrees) is around the box center.
 * Z-order is the element's position in `section.elements` (later = in front).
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
  ...BehaviorFields,
});

export const RectElementSchema = ElementBase.extend({
  type: z.literal('rect'),
  style: z.object({ fill: ColorSchema, radius: z.number().nonnegative() }),
});
/** Shown as "Circle"; a stretched one is an ellipse. */
export const EllipseElementSchema = ElementBase.extend({
  type: z.literal('ellipse'),
  style: z.object({ fill: ColorSchema }),
});
/** Size, weight and line height come from the page's type scale (`role`). Height follows the text. */
export const TextElementSchema = ElementBase.extend({
  type: z.literal('text'),
  style: z.object({
    text: z.string(),
    role: TextRoleSchema,
    color: ColorSchema,
    align: z.enum(['left', 'center', 'right']),
  }),
});
export const ImageElementSchema = ElementBase.extend({
  type: z.literal('image'),
  style: z.object({
    assetId: IdSchema,
    fit: z.enum(['cover', 'contain']),
    radius: z.number().nonnegative(),
  }),
  /** Alt text for screen readers. Empty string = decorative. */
  alt: z.string(),
});

export const ElementSchema = z.discriminatedUnion('type', [
  RectElementSchema,
  EllipseElementSchema,
  TextElementSchema,
  ImageElementSchema,
]);

export type RectElement = z.infer<typeof RectElementSchema>;
export type EllipseElement = z.infer<typeof EllipseElementSchema>;
export type TextElement = z.infer<typeof TextElementSchema>;
export type ImageElement = z.infer<typeof ImageElementSchema>;
export type Element = z.infer<typeof ElementSchema>;
