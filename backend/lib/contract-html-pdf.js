let parseHtml;
try {
  parseHtml = require('node-html-parser').parse;
} catch (_) {
  parseHtml = null;
}

function htmlToPlainText(content) {
  return decodeEntities(String(content || ''))
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeEntities(text) {
  return String(text || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function isContractHtml(content) {
  return /^<[a-z][\s\S]*>/i.test(String(content || '').trim());
}

function wrapWords(text, font, size, maxWidth) {
  const words = decodeEntities(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(test, size) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function pickFont(fonts, bold, italic) {
  if (bold && italic) return fonts.boldItalic;
  if (bold) return fonts.bold;
  if (italic) return fonts.italic;
  return fonts.regular;
}

function collectInlineSegments(node, style = { bold: false, italic: false, underline: false }) {
  const segments = [];
  if (!node) return segments;

  if (node.nodeType === 3) {
    const text = decodeEntities(node.rawText || '');
    if (text) segments.push({ text, ...style });
    return segments;
  }

  if (node.nodeType !== 1) return segments;

  const tag = node.tagName?.toLowerCase();
  const nextStyle = { ...style };
  if (tag === 'strong' || tag === 'b') nextStyle.bold = true;
  if (tag === 'em' || tag === 'i') nextStyle.italic = true;
  if (tag === 'u') nextStyle.underline = true;
  if (tag === 'br') {
    segments.push({ text: '\n', ...style });
    return segments;
  }

  for (const child of node.childNodes || []) {
    segments.push(...collectInlineSegments(child, nextStyle));
  }
  return segments;
}

function blockAlign(node) {
  const style = node.getAttribute('style') || '';
  if (/text-align:\s*center/i.test(style)) return 'center';
  if (/text-align:\s*right/i.test(style)) return 'right';
  return 'left';
}

function flattenBlocks(root) {
  const blocks = [];
  const walk = (node) => {
    if (!node || node.nodeType !== 1) return;
    const tag = node.tagName?.toLowerCase();
    if (['p', 'h1', 'h2', 'h3', 'h4', 'li', 'div'].includes(tag)) {
      const segments = collectInlineSegments(node);
      const text = segments.map((s) => s.text).join('').trim();
      if (text || tag === 'p' || tag === 'div') {
        blocks.push({
          segments,
          align: blockAlign(node),
          size: tag.startsWith('h') ? (tag === 'h2' ? 14 : 12) : 11,
          bold: tag.startsWith('h'),
          spacing: tag.startsWith('h') ? 6 : 3,
        });
      }
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      node.childNodes.forEach((child, index) => {
        if (child.tagName?.toLowerCase() !== 'li') return;
        const segments = collectInlineSegments(child);
        const prefix = tag === 'ol' ? `${index + 1}. ` : '• ';
        blocks.push({
          segments: [{ text: prefix, bold: false, italic: false, underline: false }, ...segments],
          align: 'left',
          size: 11,
          bold: false,
          spacing: 2,
        });
      });
      return;
    }
    node.childNodes.forEach(walk);
  };
  walk(root);
  if (!blocks.length) {
    const segments = collectInlineSegments(root);
    if (segments.length) blocks.push({ segments, align: 'left', size: 11, bold: false, spacing: 3 });
  }
  return blocks;
}

async function drawContractContent(ctx, content) {
  const { pageRef, fonts, margin, maxWidth, lineHeight, rgbColor } = ctx;
  let page = pageRef.current;
  let y = ctx.y;

  const ensureSpace = (needed = lineHeight) => {
    if (y - needed < margin + 100) {
      page = ctx.pdfDoc.addPage([595, 842]);
      pageRef.current = page;
      y = page.getHeight() - margin;
      ctx.y = y;
    }
  };

  const drawLineSegments = (segments, size, align, forceBold = false) => {
    const lineSegments = [];
    let currentLine = [];
    let currentWidth = 0;

    const flushLine = () => {
      if (currentLine.length) {
        lineSegments.push(currentLine);
        currentLine = [];
        currentWidth = 0;
      }
    };

    for (const seg of segments) {
      const parts = seg.text.split('\n');
      parts.forEach((part, idx) => {
        if (idx > 0) flushLine();
        if (!part) return;
        const font = pickFont(fonts, forceBold || seg.bold, seg.italic);
        const words = part.split(/\s+/).filter(Boolean);
        for (const word of words) {
          const space = currentLine.length ? ' ' : '';
          const chunk = `${space}${word}`;
          const chunkWidth = font.widthOfTextAtSize(chunk, size);
          if (currentWidth + chunkWidth > maxWidth && currentLine.length) {
            flushLine();
            const wWidth = font.widthOfTextAtSize(word, size);
            currentLine.push({ text: word, font, size, underline: seg.underline });
            currentWidth = wWidth;
          } else {
            currentLine.push({ text: chunk, font, size, underline: seg.underline });
            currentWidth += chunkWidth;
          }
        }
      });
    }
    flushLine();

    for (const line of lineSegments) {
      ensureSpace(size + 4);
      const lineWidth = line.reduce((sum, part) => sum + part.font.widthOfTextAtSize(part.text, part.size), 0);
      let x = margin;
      if (align === 'center') x = margin + Math.max(0, (maxWidth - lineWidth) / 2);
      if (align === 'right') x = margin + Math.max(0, maxWidth - lineWidth);

      for (const part of line) {
        page.drawText(part.text, { x, y, size: part.size, font: part.font, color: rgbColor });
        if (part.underline) {
          page.drawLine({
            start: { x, y: y - 2 },
            end: { x: x + part.font.widthOfTextAtSize(part.text, part.size), y: y - 2 },
            thickness: 0.5,
            color: rgbColor,
          });
        }
        x += part.font.widthOfTextAtSize(part.text, part.size);
      }
      y -= lineHeight;
    }
    ctx.y = y;
  };

  if (!isContractHtml(content)) {
    for (const line of wrapWords(content, fonts.regular, 11, maxWidth)) {
      ensureSpace();
      page.drawText(line, { x: margin, y, size: 11, font: fonts.regular, color: rgbColor });
      y -= lineHeight;
    }
    ctx.y = y;
    return;
  }

  if (!parseHtml) {
    for (const line of wrapWords(htmlToPlainText(content), fonts.regular, 11, maxWidth)) {
      ensureSpace();
      page.drawText(line, { x: margin, y, size: 11, font: fonts.regular, color: rgbColor });
      y -= lineHeight;
    }
    ctx.y = y;
    return;
  }

  const root = parseHtml(`<div>${content}</div>`);
  const blocks = flattenBlocks(root.querySelector('div') || root);
  for (const block of blocks) {
    y -= block.spacing;
    ctx.y = y;
    drawLineSegments(block.segments, block.size, block.align, block.bold);
    y = ctx.y;
  }
  ctx.y = y;
}

module.exports = {
  isContractHtml,
  drawContractContent,
};
