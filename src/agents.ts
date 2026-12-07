import { AgentName } from './constants.js';
import type { Agent, AgentId, CommandRunner, Config } from './types.js';

const claude = (readOnly: boolean): Array<string> => {
  const access = readOnly ? ['--tools', 'Read,Glob,Grep'] : ['--permission-mode', 'acceptEdits'];
  return ['claude', '-p', '--restricted', '--permission-prompts', 'none', ...access];
};

const codex = (readOnly: boolean): Array<string> => {
  return ['codex', 'exec', '--sandbox', readOnly ? 'read-only' : 'workspace-write', '-'];
};

export const createAgent = (id: AgentId, config: Config, exec: CommandRunner): Agent => {
  const custom = config.customCommand;
  if (id === AgentName.Custom && !custom?.length) {
    throw new Error('The custom agent needs "customCommand" in spa.config.json');
  }
  return (prompt, options) => {
    const command =
      id === AgentName.Claude
        ? claude(options.readOnly)
        : id === AgentName.Codex
          ? codex(options.readOnly)
          : (custom ?? []);
    return exec(command, { cwd: options.cwd, input: prompt });
  };
};
