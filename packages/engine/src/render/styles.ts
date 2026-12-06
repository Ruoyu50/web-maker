import type { Asset, Element, TypeScale } from '@mg/schema';

export interface StyleContext {
  type: TypeScale;
  assets: readonly Asset[];
}

/** Geometry and common props, in stage pixels. Text height follows its content. */
export function applyBox(node: HTMLElement, el: Element): void {
  const s = node.style;
  s.left = `${el.x}px`;
  s.top = `${el.y}px`;
  s.width = `${el.width}px`;
  s.height = el.type === 'text' ? '' : `${el.height}px`;
  s.transform = el.rotation ? `rotate(${el.rotation}deg)` : '';
  s.opacity = el.opacity === 1 ? '' : String(el.opacity);
}

/** Type-specific visuals. */
export function applyVisual(node: HTMLElement, el: Element, ctx: StyleContext): void {
  const s = node.style;
  switch (el.type) {
    case 'rect':
      s.background = el.style.fill;
      s.borderRadius = el.style.radius ? `${el.style.radius}px` : '';
      break;
    case 'ellipse':
      s.background = el.style.fill;
      s.borderRadius = '50%';
      break;
    case 'text': {
      const role = ctx.type[el.style.role];
      s.color = el.style.color;
      s.fontFamily = ctx.type.family;
      s.fontSize = `${role.size}px`;
      s.fontWeight = String(role.weight);
      s.lineHeight = String(role.lineHeight);
      s.letterSpacing = role.letterSpacing ? `${role.letterSpacing}em` : '';
      s.textAlign = el.style.align;
      if (node.textContent !== el.style.text) node.textContent = el.style.text;
      break;
    }
    case 'image': {
      s.borderRadius = el.style.radius ? `${el.style.radius}px` : '';
      const img = ensureImg(node);
      const src = ctx.assets.find((a) => a.id === el.style.assetId)?.dataUrl ?? '';
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
      img.alt = el.alt;
      img.style.objectFit = el.style.fit;
      break;
    }
  }
}

function ensureImg(node: HTMLElement): HTMLImageElement {
  const first = node.firstElementChild;
  if (first instanceof node.ownerDocument.defaultView!.HTMLImageElement) return first;
  node.textContent = '';
  const img = node.ownerDocument.createElement('img');
  img.draggable = false;
  node.appendChild(img);
  return img;
}
