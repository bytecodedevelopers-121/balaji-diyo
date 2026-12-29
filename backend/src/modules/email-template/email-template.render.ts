import sanitizeHtml from 'sanitize-html';
import { renderEmail } from '../../lib/email-template';
import type { EmailContent, EmailTemplateDefinition } from './email-template.definitions';

const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

// Plain values only: nothing that can load a resource or run code.
const SAFE_STYLE = [/^(?!.*(?:url|expression|javascript|@import))[\w\s#%.,()'"-]+$/i];
const STYLE_NAMES = [
  'color', 'background-color', 'font-size', 'font-family', 'font-weight', 'font-style', 'line-height', 'text-align', 'text-decoration', 'vertical-align',
  'margin', 'margin-left', 'padding', 'border', 'border-left', 'border-collapse', 'width', 'max-width', 'height',
];

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'code', 'span', 'mark', 'a', 'img', 'ul', 'ol', 'li', 'blockquote', 'hr',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  ],
  allowedAttributes: { '*': ['style'], a: ['href', 'target', 'rel'], img: ['src', 'alt', 'width', 'height'], th: ['colspan', 'rowspan'], td: ['colspan', 'rowspan'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowProtocolRelative: false,
  allowedStyles: { '*': Object.fromEntries(STYLE_NAMES.map((name) => [name, SAFE_STYLE])) },
};

// Mail clients drop <style> blocks, so each tag carries its look; the editor's own styles come after and win.
const CELL = 'padding:9px 14px;font-size:14px;text-align:left;vertical-align:top;border:1px solid #f0e2c8';
const HEADING = 'margin:20px 0 8px;line-height:1.3;color:#a81219';
const BASE_STYLE: Record<string, string> = {
  p: 'margin:0 0 14px',
  h1: `${HEADING};font-size:22px`,
  h2: `${HEADING};font-size:18px`,
  h3: `${HEADING};font-size:16px`,
  h4: `${HEADING};font-size:15px`,
  a: 'color:#a81219',
  ul: 'margin:0 0 14px;padding:0 0 0 22px',
  ol: 'margin:0 0 14px;padding:0 0 0 22px',
  li: 'margin:0 0 4px',
  blockquote: 'margin:0 0 14px;padding:4px 0 4px 14px;border-left:4px solid #e21e26',
  table: 'width:100%;border-collapse:collapse;margin:16px 0;background-color:#fffaf2',
  th: CELL,
  td: CELL,
  img: 'max-width:100%;height:auto',
};

const RENDER_OPTIONS: sanitizeHtml.IOptions = {
  ...OPTIONS,
  transformTags: Object.fromEntries(
    Object.entries(BASE_STYLE).map(([tag, base]) => [
      tag,
      (tagName: string, attribs: sanitizeHtml.Attributes) => ({ tagName, attribs: { ...attribs, style: `${base};${attribs.style ?? ''}` } }),
    ]),
  ),
};

/** What gets stored: the editor's HTML minus anything an email may not contain. */
export const sanitizeBody = (html: string): string => sanitizeHtml(html, OPTIONS).trim();

/** Why this text can't be used, or null: every {{placeholder}} must be complete and known to the template. */
export function placeholderProblem(text: string, definition: EmailTemplateDefinition): string | null {
  const known = new Set(definition.variables.map((v) => v.name));
  const unknown = [...text.matchAll(PLACEHOLDER)].map((m) => m[1] as string).find((name) => !known.has(name));
  if (unknown) return `Unknown placeholder {{${unknown}}}`;
  return /\{\{|\}\}/.test(text.replace(PLACEHOLDER, ''))
    ? 'A placeholder is broken. Remove it and insert it again from the list (formatting must not split it)'
    : null;
}

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const fill = (text: string, values: Record<string, string>, format: (s: string) => string): string =>
  text.replace(PLACEHOLDER, (_match, name: string) => format(values[name] ?? ''));

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** Builds the finished email. Throws when the content uses a placeholder the template doesn't have. */
export function renderTemplate(
  definition: EmailTemplateDefinition,
  content: EmailContent,
  values: Record<string, string>,
): { subject: string; html: string } {
  for (const text of [content.subject, content.heading, content.bodyHtml, content.buttonLabel]) {
    const problem = placeholderProblem(text, definition);
    if (problem) throw new Error(problem);
  }
  const plain = (text: string) => oneLine(fill(text, values, (s) => s));
  const subject = plain(content.subject);
  // Sanitized after the values go in, so a value placed inside a link can't become a javascript: address.
  const filled = fill(content.bodyHtml, values, (s) => escapeHtml(s).replace(/\r?\n/g, '<br>'));
  const bodyHtml = sanitizeHtml(filled, RENDER_OPTIONS)
    // The editor wraps cell and list text in paragraphs, whose spacing would double up there.
    .replace(/(<(?:td|th|li)\b[^>]*>)<p style="margin:0 0 14px/g, '$1<p style="margin:0');
  const html = renderEmail('editable', {
    subject,
    heading: plain(content.heading),
    bodyHtml,
    buttonLabel: plain(content.buttonLabel),
    buttonUrl: values[definition.buttonVariable] ?? '',
  });
  return { subject, html };
}
