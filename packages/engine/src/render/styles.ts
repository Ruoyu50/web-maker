import { resolveColor, resolveFont, type Element, type Tokens } from '@mg/schema';
import type { RenderContext } from './types';

/** Geometry and common props. Children are positioned relative to their parent group. */
export function applyBox(node: HTMLElement, el: Element, parent: Element | undefined): void {
  const s = node.style;
  s.position = 'absolute';
  s.boxSizing = 'border-box';
  s.left = `${el.x - (parent?.x ?? 0)}px`;
  s.top = `${el.y - (parent?.y ?? 0)}px`;
  s.width = `${el.width}px`;
  s.height = `${el.height}px`;
  s.transform = el.rotation ? `rotate(${el.rotation}deg)` : '';
  s.transformOrigin = '50% 50%';
  s.opacity = el.opacity === 1 ? '' : String(el.opacity);
}

function stroke(s: CSSStyleDeclaration, color: string, width: number) {
  s.border = width > 0 ? `${width}px solid ${color}` : '';
}

/** Type-specific visuals. `content` is the node itself, or its <img> for images. */
export function applyVisual(node: HTMLElement, el: Element, ctx: RenderContext): void {
  const s = node.style;
  const color = (v: Parameters<typeof resolveColor>[0]) => resolveColor(v, ctx.tokens);
  switch (el.type) {
    case 'rect':
      s.background = color(el.style.fill);
      s.borderRadius = `${el.style.cornerRadius}px`;
      stroke(s, color(el.style.stroke), el.style.strokeWidth);
      break;
    case 'ellipse':
      s.background = color(el.style.fill);
      s.borderRadius = '50%';
      stroke(s, color(el.style.stroke), el.style.strokeWidth);
      break;
    case 'text':
      applyText(node, el.style, ctx.tokens);
      break;
    case 'image': {
      s.borderRadius = `${el.style.cornerRadius}px`;
      s.overflow = el.style.cornerRadius ? 'hidden' : '';
      const img = ensureChild(node, 'img') as HTMLImageElement;
      const src = ctx.assets.find((a) => a.id === el.style.assetId)?.dataUrl ?? '';
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
      img.alt = el.alt;
      img.draggable = false;
      Object.assign(img.style, {
        width: '100%',
        height: '100%',
        display: 'block',
        objectFit: el.style.fit,
        pointerEvents: 'none',
        userSelect: 'none',
      });
      break;
    }
    case 'svg':
    case 'video':
      // Rendered in a later milestone; keep a visible placeholder box.
      s.outline = '1px dashed currentColor';
      break;
    case 'group':
      break;
  }
}

function applyText(node: HTMLElement, style: Extract<Element, { type: 'text' }>['style'], tokens: Tokens) {
  const s = node.style;
  s.color = resolveColor(style.color, tokens);
  s.fontFamily = resolveFont(style.fontFamily, tokens);
  s.fontSize = `${style.fontSize}px`;
  s.fontWeight = String(style.fontWeight);
  s.lineHeight = String(style.lineHeight);
  s.letterSpacing = `${style.letterSpacing}px`;
  s.textAlign = style.align;
  s.whiteSpace = 'pre-wrap';
  s.overflowWrap = 'break-word';
  if (node.textContent !== style.text) node.textContent = style.text;
}

function ensureChild(node: HTMLElement, tag: string): HTMLElement {
  const first = node.firstElementChild;
  if (first && first.tagName.toLowerCase() === tag) return first as HTMLElement;
  node.textContent = '';
  const child = node.ownerDocument.createElement(tag);
  node.appendChild(child);
  return child;
}
