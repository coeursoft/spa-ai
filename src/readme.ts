// The README written into each built app.
import { SpecType } from './constants.js';
import { FRAMEWORKS } from './frameworks.js';
import type { FrameworkName, Project } from './types.js';

// An app README holding this line is rewritten on every build and update.
export const README_MARKER = '<!-- Written by spa-from-readmes. Delete this line to keep your own edits. -->';

const code = (...lines: Array<string>): string => {
  return ['```bash', ...lines, '```'].join('\n');
};

const backend = (data: string, hasDataFile: boolean): Array<string> => {
  if (!hasDataFile) {
    return data ? ['## Backend', 'The app needs the backend its specs describe:', data] : [];
  }
  const port = data.match(/localhost:(\d+)/)?.[1] ?? '3000';
  return [
    '## Backend',
    'In a second terminal, from this folder:',
    code(`npx json-server ../../db.json --port ${port}`),
    ...(data ? [data] : []),
  ];
};

export const appReadme = (project: Project, framework: FrameworkName, hasDataFile: boolean): string => {
  const { install, dev, verify, requires } = FRAMEWORKS[framework];
  const app = project.specs.find(spec => spec.type === SpecType.App);
  return [
    README_MARKER,
    `# ${framework} app`,
    ...(app?.sections.Purpose ? [app.sections.Purpose] : []),
    ...(requires ? ['## Before you start', requires] : []),
    '## Run it locally',
    'From this folder:',
    code(install.join(' '), dev.join(' ')),
    ...backend(app?.sections.Data ?? '', hasDataFile),
    '## Check the build',
    code(...verify.map(command => command.join(' '))),
    '## Change the app',
    'Edit the READMEs in `../../spec`, then run this from the `spa-from-readmes` package:',
    code(`pnpm spa update ${framework} --dir <the folder that holds spec/ and apps/>`),
    '',
  ].join('\n\n');
};
