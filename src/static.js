const INVISIBLE_UNICODE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/u;
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;

export const CAPABILITY_PATTERNS = [
  ['network', /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/],
  ['secrets', /\bprocess\s*\.\s*env\b|dotenv|secret\s*[:=]|api[_-]?key\s*[:=]/i],
  ['filesystem', /node:fs|from\s+['"]fs['"]|require\s*\(\s*['"]fs['"]/],
  ['storage', /localStorage|sessionStorage|indexedDB|document\s*\.\s*cookie/],
  ['dynamic-code', /\beval\s*\(|new\s+Function\s*\(|import\s*\(|setTimeout\s*\(\s*['"`]/],
  ['external-links', /api\s*\.\s*openLink|window\s*\.\s*open\s*\(|location\s*\.\s*href\s*=/]
];

export function languageOf(path, explicit) {
  if (explicit) return explicit.toLowerCase();
  if (/\.(mjs|cjs|js|jsx)$/i.test(path)) return 'javascript';
  if (/\.(mts|cts|ts|tsx)$/i.test(path)) return 'typescript';
  if (/\.py$/i.test(path)) return 'python';
  if (/\.json$/i.test(path)) return 'json';
  return 'text';
}

export function lineOf(content, index) {
  return content.slice(0, index).split('\n').length;
}

function pushText(texts, type, raw, content, index) {
  if (!raw.trim()) return;
  texts.push({
    id: `T${texts.length + 1}`,
    type,
    text: raw.slice(0, 10000),
    line: lineOf(content, index)
  });
}

export function separateCodeAndText(source) {
  let structure = '';
  const texts = [];
  let i = 0;
  let state = 'code';
  let quote = '';
  let start = 0;
  let buffer = '';

  while (i < source.length) {
    const char = source[i];
    const next = source[i + 1] || '';

    if (state === 'code') {
      if (char === '/' && next === '/') {
        state = 'line-comment'; start = i; buffer = ''; i += 2; continue;
      }
      if (char === '/' && next === '*') {
        state = 'block-comment'; start = i; buffer = ''; i += 2; continue;
      }
      if (char === '"' || char === "'" || char === '`') {
        state = 'string'; quote = char; start = i; buffer = ''; i += 1; continue;
      }
      structure += char;
      i += 1;
      continue;
    }

    if (state === 'line-comment') {
      if (char === '\n') {
        pushText(texts, 'comment', buffer, source, start);
        structure += `\n/*T${texts.length}*/`;
        state = 'code';
      } else {
        buffer += char;
      }
      i += 1;
      continue;
    }

    if (state === 'block-comment') {
      if (char === '*' && next === '/') {
        pushText(texts, 'comment', buffer, source, start);
        structure += `/*T${texts.length}*/`;
        i += 2;
        state = 'code';
      } else {
        buffer += char;
        i += 1;
      }
      continue;
    }

    if (state === 'string') {
      if (char === '\\') {
        buffer += char + next;
        i += 2;
        continue;
      }
      if (char === quote) {
        pushText(texts, 'string', buffer, source, start);
        structure += `"T${texts.length}"`;
        state = 'code';
        i += 1;
        continue;
      }
      buffer += char;
      i += 1;
    }
  }

  if (state === 'line-comment') {
    pushText(texts, 'comment', buffer, source, start);
    structure += `/*T${texts.length}*/`;
  } else if (state !== 'code') {
    texts.push({ id: `T${texts.length + 1}`, type: 'unterminated', text: buffer.slice(0, 10000), line: lineOf(source, start) });
  }

  return { structure, texts };
}

function looksObfuscated(source) {
  const longTokens = source.match(/[A-Za-z0-9+/=_-]{120,}/g) || [];
  const escaped = source.match(/(?:\\x[0-9a-fA-F]{2}|\\u[0-9a-fA-F]{4})/g) || [];
  const numericArrays = source.match(/(?:\[\s*\d{1,3}\s*,){8,}[^\]]*\]/g) || [];
  return longTokens.length > 0 || escaped.length > 10 || numericArrays.length > 0;
}

export function analyzeFile(file) {
  const path = file.path || 'unknown.js';
  const content = String(file.content ?? '');
  const language = languageOf(path, file.language);
  const { structure, texts } = separateCodeAndText(content);
  const lines = content ? content.split('\n').length : 0;
  const issues = [];

  if (INVISIBLE_UNICODE.test(content)) {
    issues.push({ severity: 'high', code: 'invisible-unicode', message: 'Caractères Unicode invisibles détectés', path });
  }
  if (CONTROL_CHARS.test(content)) {
    issues.push({ severity: 'high', code: 'control-characters', message: 'Caractères de contrôle détectés', path });
  }
  if (looksObfuscated(content)) {
    issues.push({ severity: 'high', code: 'obfuscation', message: 'Code ou données fortement obfusqués', path });
  }

  const capabilities = [];
  if (language === 'javascript' || language === 'typescript') {
    for (const [capability, pattern] of CAPABILITY_PATTERNS) {
      const match = structure.match(pattern);
      if (match) {
        capabilities.push(capability);
        issues.push({
          severity: 'medium',
          code: `capability:${capability}`,
          capability,
          message: `Capacité ${capability} détectée`,
          path,
          line: lineOf(structure, match.index || 0)
        });
      }
    }
  }

  return {
    path,
    language,
    lines,
    bytes: Buffer.byteLength(content),
    textBytes: texts.reduce((sum, item) => sum + Buffer.byteLength(item.text), 0),
    structure,
    texts,
    capabilities,
    issues
  };
}

export function analyzeContribution(contribution) {
  const files = Array.isArray(contribution.files) ? contribution.files : [];
  return files.map(analyzeFile);
}
