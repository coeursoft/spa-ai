// Reads spec/style.md and writes the theme CSS from it.
import { SpecType } from './constants.js';
import { parseSpec, settings } from './parse.js';
import type { ColorToken, Theme } from './types.js';

export const THEME_PATH = 'src/theme.css';

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const MODES = ['system', 'light', 'dark'];
const SYSTEM_FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

const colorRows = (section = ''): Array<ColorToken> => {
  return section
    .split('\n')
    .filter(line => line.startsWith('|'))
    .map(line =>
      line
        .split('|')
        .slice(1, -1)
        .map(cell => cell.trim()),
    )
    .slice(2)
    .map(([name = '', light = '', dark = '']) => ({ name, light, dark }));
};

export const parseTheme = (source: string): Theme => {
  const { sections } = parseSpec(SpecType.App, 'spec/style.md', source);
  const mode = settings(sections.Mode);
  const typography = settings(sections.Typography);
  const spacing = settings(sections.Spacing);
  const size = settings(sections.Typography?.replaceAll('base size', 'size')).size;
  return {
    mode: mode.default ?? 'system',
    toggle: mode.toggle ?? 'no',
    colors: colorRows(sections.Colors),
    font: !typography.font || typography.font === 'system' ? SYSTEM_FONT : typography.font,
    fontSize: size ?? '16px',
    unit: spacing.unit ?? '4px',
    radius: spacing.radius ?? '8px',
  };
};

export const styleErrors = (source: string): Array<string> => {
  const theme = parseTheme(source);
  const names = theme.colors.map(color => color.name);
  const colors = theme.colors.flatMap(color => {
    const valid = /^[a-z][a-z0-9-]*$/.test(color.name);
    return [
      ...(valid ? [] : [`token "${color.name}" must use lowercase letters, digits and dashes`]),
      ...(['light', 'dark'] as const)
        .filter(mode => !HEX.test(color[mode]))
        .map(mode => `"${color.name}" needs a hex color for ${mode}`),
    ];
  });
  return [
    ...(theme.colors.length ? [] : ['the "Colors" table is empty or missing']),
    ...(MODES.includes(theme.mode) ? [] : ['mode "default" must be system, light or dark']),
    ...(['yes', 'no'].includes(theme.toggle) ? [] : ['mode "toggle" must be yes or no']),
    ...names.filter((name, index) => names.indexOf(name) !== index).map(name => `token "${name}" is listed twice`),
    ...colors,
  ].map(error => `spec/style.md: ${error}`);
};

// Color tokens a spec mentions, such as `$danger`.
export const tokenReferences = (source: string): Array<string> => {
  return [...source.matchAll(/\$([a-z][a-z0-9-]*)/g)].map(match => match[1]);
};

const block = (selector: string, lines: Array<string>): string => {
  return `${selector} {\n${lines.map(line => `  ${line}`).join('\n')}\n}`;
};

const colorLines = (theme: Theme, mode: 'light' | 'dark'): Array<string> => {
  return [`color-scheme: ${mode};`, ...theme.colors.map(color => `--color-${color.name}: ${color[mode]};`)];
};

export const themeCss = (theme: Theme): string => {
  const base = theme.mode === 'dark' ? 'dark' : 'light';
  const system =
    theme.mode === 'system'
      ? [
          `@media (prefers-color-scheme: dark) {\n${block(":root:not([data-theme='light'])", colorLines(theme, 'dark'))}\n}`,
        ]
      : [];
  return [
    '/* Generated from spec/style.md. Do not edit. */',
    block(':root', [
      ...colorLines(theme, base),
      `--font-family: ${theme.font};`,
      `--font-size: ${theme.fontSize};`,
      `--space-unit: ${theme.unit};`,
      `--radius: ${theme.radius};`,
    ]),
    ...system,
    block(":root[data-theme='light']", colorLines(theme, 'light')),
    block(":root[data-theme='dark']", colorLines(theme, 'dark')),
    '',
  ].join('\n\n');
};
