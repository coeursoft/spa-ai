import { describe, expect, it } from 'vitest';
import { parseTheme, styleErrors, themeCss, tokenReferences } from './style.js';

const source = `## Mode
- default: system
- toggle: yes

## Colors
| Token | Light | Dark |
| --- | --- | --- |
| primary | #2563eb | #60a5fa |

## Typography
- base size: 18px

## Spacing
- radius: 4px
`;

describe('parseTheme', () => {
  it('reads mode, colors, typography and spacing', () => {
    expect(parseTheme(source)).toMatchObject({
      mode: 'system',
      toggle: 'yes',
      colors: [{ name: 'primary', light: '#2563eb', dark: '#60a5fa' }],
      fontSize: '18px',
      unit: '4px',
      radius: '4px',
    });
  });
});

describe('styleErrors', () => {
  it('accepts a valid guide', () => {
    expect(styleErrors(source)).toEqual([]);
  });

  it('reports a missing or invalid color and a bad mode', () => {
    const bad = '## Mode\n- default: auto\n## Colors\n| T | L | D |\n| - | - | - |\n| primary | blue |\n';
    expect(styleErrors(bad)).toEqual([
      'spec/style.md: mode "default" must be system, light or dark',
      'spec/style.md: "primary" needs a hex color for light',
      'spec/style.md: "primary" needs a hex color for dark',
    ]);
  });
});

describe('themeCss', () => {
  it('writes variables for both modes and follows the system', () => {
    const css = themeCss(parseTheme(source));
    expect(css).toContain('--color-primary: #2563eb;');
    expect(css).toContain('@media (prefers-color-scheme: dark)');
    expect(css).toContain(":root[data-theme='dark']");
    expect(css).toContain('--radius: 4px;');
  });

  it('starts dark without a system rule when dark is the default', () => {
    const css = themeCss(parseTheme(source.replace('default: system', 'default: dark')));
    expect(css).not.toContain('@media');
    expect(css.indexOf('#60a5fa')).toBeLessThan(css.indexOf('#2563eb'));
  });
});

describe('tokenReferences', () => {
  it('finds tokens and ignores prices and placeholders', () => {
    expect(tokenReferences('Use `$danger` and $on-primary, not $5 or {id}.')).toEqual(['danger', 'on-primary']);
  });
});
