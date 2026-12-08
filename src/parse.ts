import { parse as parseYaml } from 'yaml';
import { SpecType } from './constants.js';
import type { Load, LoadParam, Operation, Spec, SpecTypeName } from './types.js';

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

export const parseSpec = (
  type: SpecTypeName,
  path: string,
  source: string,
  code: Record<string, string> = {},
): Spec => {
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
      code: list(header.code),
      route: text(header.route),
    },
    sections: readSections(match ? raw.slice(match[0].length) : raw),
    raw,
    code,
  };
};

export const listItems = (section = ''): Array<string> => {
  return section.split('\n').filter(line => line.startsWith('- '));
};

// Names are the backticked words before the first colon of each item.
export const fieldNames = (section?: string): Array<string> => {
  return listItems(section).flatMap(line => [...line.split(':')[0].matchAll(/`(\w+)`/g)].map(match => match[1]));
};

export const operations = (section?: string): Array<Operation> => {
  return listItems(section).flatMap(line => {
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
    listItems(section).flatMap(line => {
      const match = line.match(/^- (\w+):\s*(.+)$/);
      return match ? [[match[1], match[2].trim()]] : [];
    }),
  );
};

const LOAD_LINE = /^- `(\w+)`:\s*(\w+)(?:,\s*with\s+(.+))?$/;
const LOAD_PARAM = /^(\w+) from ([:?])(\w+)$/;

const parseLoadParam = (value: string): LoadParam | undefined => {
  const match = value.trim().match(LOAD_PARAM);
  return match ? { name: match[1], param: match[3], query: match[2] === '?' } : undefined;
};

export const parseLoad = (line: string): Load | undefined => {
  const match = line.trim().match(LOAD_LINE);
  if (!match) {
    return undefined;
  }
  const parts = match[3] ? match[3].split(',') : [];
  const params = parts.flatMap(part => parseLoadParam(part) ?? []);
  return params.length === parts.length ? { name: match[1], source: match[2], params } : undefined;
};
