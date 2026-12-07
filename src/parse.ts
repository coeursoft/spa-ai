import { parse as parseYaml } from 'yaml';
import { SpecType } from './constants.js';
import type { Operation, Spec, SpecTypeName } from './types.js';

const HEADER = /^---\n([\s\S]*?)\n---\n?/;

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const text = (value: unknown): string | undefined => {
  return typeof value === 'string' ? value : undefined;
};

const list = (value: unknown): Array<string> => {
  if (typeof value === 'string') {
    return [value];
  }
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
};

const readSections = (body: string): Record<string, string> => {
  const parts = body.split(/^## /m).slice(1);
  return Object.fromEntries(
    parts.map(part => {
      const [title, ...rest] = part.split('\n');
      return [title.trim(), rest.join('\n').trim()];
    }),
  );
};

export const parseSpec = (type: SpecTypeName, path: string, source: string, code?: string): Spec => {
  const raw = source.replaceAll('\r\n', '\n');
  const match = raw.match(HEADER);
  const parsed: unknown = match ? parseYaml(match[1]) : {};
  const header = isRecord(parsed) ? parsed : {};
  const key = list(header.key);
  return {
    type,
    declaredType: text(header.type),
    name: type === SpecType.App ? SpecType.App : (text(header.name) ?? ''),
    path,
    meta: {
      uses: list(header.uses),
      key: key.length ? key : ['id'],
      pattern: text(header.pattern),
      store: text(header.store),
      view: text(header.view),
      code: text(header.code),
      route: text(header.route),
    },
    sections: readSections(match ? raw.slice(match[0].length) : raw),
    raw,
    code,
  };
};

const items = (section = ''): Array<string> => {
  return section.split('\n').filter(line => line.startsWith('- '));
};

// Names are the backticked words before the first colon of each item.
export const fieldNames = (section?: string): Array<string> => {
  return items(section).flatMap(line => [...line.split(':')[0].matchAll(/`(\w+)`/g)].map(match => match[1]));
};

export const operations = (section?: string): Array<Operation> => {
  return items(section).flatMap(line => {
    const match = line.match(/^- `(\w+)\(([^)]*)\)`/);
    if (!match) {
      return [];
    }
    const params = match[2]
      .split(',')
      .map(param => param.trim())
      .filter(Boolean);
    return [{ name: match[1], params }];
  });
};

export const settings = (section?: string): Record<string, string> => {
  return Object.fromEntries(
    items(section).flatMap(line => {
      const match = line.match(/^- (\w+):\s*(.+)$/);
      return match ? [[match[1], match[2].trim()]] : [];
    }),
  );
};
