const PAGE_SIZES = Object.freeze({
  a4: { width: 595, height: 842 },
  letter: { width: 612, height: 792 },
});
const SUPPORTED_TEMPLATE_ID = 'resume-1-1';

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function finite(value, fallback = 0) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

function cssColor(value, fallback = 'transparent') {
  if (typeof value !== 'string') return fallback;
  const color = value.trim();
  return /^(#[0-9a-f]{3,8}|transparent|black|white)$/i.test(color) ? color : fallback;
}

function cssFontFamily(value) {
  const families = {
    System: 'sans-serif',
    Serif: 'serif',
    Mono: 'monospace',
    Rounded: 'sans-serif-medium',
    Script: 'cursive',
    Light: 'sans-serif-light',
  };
  return families[value] || 'sans-serif';
}

function estimateLineCount(text, width, fontSize) {
  const charsPerLine = Math.max(1, Math.floor(width / Math.max(1, fontSize * 0.55)));
  return String(text).split('\n').reduce((total, line) => (
    total + Math.max(1, Math.ceil(line.length / charsPerLine))
  ), 0);
}

function renderResumeHtml(design, { pageSize = 'a4', imageDataUris = {} } = {}) {
  if (!design || design.templateId !== SUPPORTED_TEMPLATE_ID
      || !Number.isFinite(design.width) || design.width <= 0
      || !Number.isFinite(design.height) || design.height <= 0
      || !Array.isArray(design.elements)) {
    throw new Error(`A ${SUPPORTED_TEMPLATE_ID} resume design with positive dimensions and an elements list is required.`);
  }

  const page = PAGE_SIZES[pageSize] || PAGE_SIZES.a4;
  const scale = Math.min(page.width / design.width, page.height / design.height);
  const canvasWidth = design.width * scale;
  const canvasHeight = design.height * scale;
  const left = (page.width - canvasWidth) / 2;
  const warnings = [];
  const imageFor = (uri, label) => {
    if (!uri) return null;
    const dataUri = imageDataUris[uri];
    if (typeof dataUri === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(dataUri)) {
      return dataUri;
    }
    warnings.push(`${label} was omitted because its local image could not be embedded.`);
    return null;
  };

  if (scale < 0.999) {
    warnings.push('This proof of concept creates one page and does not paginate. The design was scaled to fit; long resumes may be too small to read.');
  }

  const backgroundImage = imageFor(design.background?.uri, 'The background image');
  const elements = design.elements.map((element, index) => {
    if (!element || element.visible === false) return '';
    const x = finite(element.x) * scale;
    const y = finite(element.y) * scale;
    const width = Math.max(0, finite(element.w)) * scale;
    const height = Math.max(0, finite(element.h)) * scale;
    const rotation = finite(element.rotation);
    const opacity = Math.max(0, Math.min(1, finite(element.opacity, 1)));
    const common = [
      'position:absolute',
      `left:${x}pt`,
      `top:${y}pt`,
      `width:${width}pt`,
      `height:${height}pt`,
      `opacity:${opacity}`,
      `transform:rotate(${rotation}deg)`,
      'transform-origin:center center',
      'box-sizing:border-box',
      'overflow:hidden',
      'z-index:' + (index + 1),
    ];

    if (element.type === 'text') {
      const fontSize = Math.max(1, finite(element.fontSize, 14)) * scale;
      const lineCount = estimateLineCount(element.text || '', Math.max(1, finite(element.w)), Math.max(1, finite(element.fontSize, 14)));
      const estimatedHeight = lineCount * Math.max(1, finite(element.fontSize, 14)) * 1.2;
      if (estimatedHeight > Math.max(1, finite(element.h)) * 1.15) {
        warnings.push(`Text element ${index + 1} may be clipped; its content exceeds its saved text box.`);
      }
      const weight = /^(normal|bold|[1-9]00)$/.test(String(element.fontWeight)) ? element.fontWeight : '400';
      const style = element.fontStyle === 'italic' ? 'italic' : 'normal';
      const alignment = ['left', 'center', 'right', 'justify'].includes(element.align) ? element.align : 'left';
      const textStyle = [
        ...common,
        `font-family:${cssFontFamily(element.fontFamily)}`,
        `font-size:${fontSize}pt`,
        `font-weight:${weight}`,
        `font-style:${style}`,
        `color:${cssColor(element.color, '#1b1b2f')}`,
        `text-align:${alignment}`,
        `background-color:${cssColor(element.bg)}`,
        `border-radius:${Math.max(0, finite(element.radius)) * scale}pt`,
        `border:${Math.max(0, finite(element.borderWidth)) * scale}pt solid ${cssColor(element.borderColor, 'transparent')}`,
        'white-space:pre-wrap',
        'overflow-wrap:anywhere',
        'line-height:1.2',
        'margin:0',
      ].join(';');
      return `<div style="${textStyle}">${escapeHtml(element.text || '')}</div>`;
    }

    if (element.type === 'shape') {
      const shapeStyle = [
        ...common,
        `background-color:${cssColor(element.bg)}`,
        `border-radius:${Math.max(0, finite(element.radius)) * scale}pt`,
        `border:${Math.max(0, finite(element.borderWidth)) * scale}pt solid ${cssColor(element.borderColor, 'transparent')}`,
      ].join(';');
      return `<div aria-hidden="true" style="${shapeStyle}"></div>`;
    }

    if (element.type === 'image') {
      const source = imageFor(element.uri, `Image element ${index + 1}`);
      if (!source) return '';
      const imageStyle = [
        ...common,
        `border-radius:${Math.max(0, finite(element.radius)) * scale}pt`,
        `border:${Math.max(0, finite(element.borderWidth)) * scale}pt solid ${cssColor(element.borderColor, 'transparent')}`,
        'object-fit:cover',
      ].join(';');
      return `<img alt="" src="${source}" style="${imageStyle}"/>`;
    }

    warnings.push(`Element ${index + 1} has unsupported type "${escapeHtml(element.type || 'unknown')}" and was omitted.`);
    return '';
  }).join('');

  const backgroundStyle = [
    `position:absolute;left:0;top:0;width:${canvasWidth}pt;height:${canvasHeight}pt`,
    `background-color:${cssColor(design.background?.color, '#ffffff')}`,
    'overflow:hidden',
  ].join(';');
  const background = backgroundImage
    ? `<img alt="" src="${backgroundImage}" style="${backgroundStyle};object-fit:cover"/>`
    : `<div style="${backgroundStyle}"></div>`;
  const canvasStyle = `position:absolute;left:${left}pt;top:0;width:${canvasWidth}pt;height:${canvasHeight}pt;overflow:hidden`;
  const html = `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><style>@page{size:${page.width}pt ${page.height}pt;margin:0}html,body{width:${page.width}pt;height:${page.height}pt;margin:0;padding:0;overflow:hidden}.page{position:relative;width:${page.width}pt;height:${page.height}pt;overflow:hidden;page-break-after:avoid}</style></head><body><main class="page"><section style="${canvasStyle}">${background}${elements}</section></main></body></html>`;

  return {
    html,
    page,
    warnings: [...new Set(warnings)],
    templateId: design.templateId || null,
  };
}

module.exports = { PAGE_SIZES, SUPPORTED_TEMPLATE_ID, escapeHtml, renderResumeHtml };
