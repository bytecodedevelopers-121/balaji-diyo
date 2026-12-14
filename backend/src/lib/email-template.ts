import fs from 'fs';
import path from 'path';
import pug from 'pug';
import { brand } from '../config/brand';

// backend/templates/emails — the same two levels up from src/lib and dist/lib.
const TEMPLATE_DIR = path.resolve(__dirname, '../../templates/emails');

/** Inline logo referenced as cid:brand-logo by layout.pug; attached by sendMail. */
export const EMAIL_LOGO_CID = 'brand-logo';
export const EMAIL_LOGO_PATH = path.join(TEMPLATE_DIR, 'logo.png');

let logoDataUri: string | null = null;
/** The logo as a data: URI, for documents shown in a browser (printed invoice) where cid: doesn't resolve. */
export function emailLogoDataUri(): string {
  logoDataUri ??= `data:image/png;base64,${fs.readFileSync(EMAIL_LOGO_PATH).toString('base64')}`;
  return logoDataUri;
}

const cache = new Map<string, pug.compileTemplate>();
// Recompile on every send in dev so template edits show up without a restart.
const useCache = process.env.NODE_ENV === 'production';

/** Renders templates/emails/<name>.pug. Pug escapes every `#{}`/`=` value, so user input is safe. */
export function renderEmail(name: string, locals: Record<string, unknown>): string {
  let template = useCache ? cache.get(name) : undefined;
  if (!template) {
    template = pug.compileFile(path.join(TEMPLATE_DIR, `${name}.pug`));
    if (useCache) cache.set(name, template);
  }
  return template({ ...locals, brand });
}

/** "24 August 2026" */
export function formatEmailDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
