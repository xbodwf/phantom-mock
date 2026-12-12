import fs from 'fs';
import path from 'path';

const templatePath = path.join(process.cwd(), 'dist/client/index.html');

export function loadTemplate(): string {
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Template not found: ${templatePath}`);
  }
  return fs.readFileSync(templatePath, 'utf-8');
}

export function renderTemplate(html: string, initialState: any = {}): string {
  const safeStateJson = JSON.stringify(initialState).replace(/</g, '\\u003c');
  const stateScript = `<script>window.__INITIAL_STATE__=${safeStateJson};</script>`;
  if (html.includes('<script>window.__INITIAL_STATE__;</script>')) {
    return html.replace('<script>window.__INITIAL_STATE__;</script>', stateScript);
  }
  return html.replace('</head>', `  ${stateScript}\n  </head>`);
}
