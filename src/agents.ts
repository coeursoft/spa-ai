import { describeEvent, resultText } from './claude-stream.js';
import { AgentName } from './constants.js';
import type { Agent, AgentId, CommandRunner, Config } from './types.js';

const claude = (readOnly: boolean): Array<string> => {
  const access = readOnly ? ['--tools', 'Read,Glob,Grep'] : ['--permission-mode', 'acceptEdits'];
  const stream = ['--output-format', 'stream-json', '--verbose'];
  return ['claude', '-p', '--restricted', '--permission-prompts', 'none', ...stream, ...access];
};

const codex = (readOnly: boolean): Array<string> => {
  return ['codex', 'exec', '--sandbox', readOnly ? 'read-only' : 'workspace-write', '-'];
};

export const createAgent = (id: AgentId, config: Config, exec: CommandRunner): Agent => {
  const custom = config.customCommand;
  if (id === AgentName.Custom && !custom?.length) {
    throw new Error('The custom agent needs "customCommand" in spa.config.json');
  }
  return async (prompt, options) => {
    const isClaude = id === AgentName.Claude;
    const command = isClaude
      ? claude(options.readOnly)
      : id === AgentName.Codex
        ? codex(options.readOnly)
        : (custom ?? []);
    // Claude prints events to translate; other agents' output is shown as it comes.
    const onLine = (line: string): void => {
      const activity = isClaude ? describeEvent(line, options.cwd) : [line].filter(item => item.trim());
      activity.forEach(item => options.onActivity?.(item));
    };
    const result = await exec(command, { cwd: options.cwd, input: prompt, onLine });
    return isClaude ? { ok: result.ok, output: resultText(result.output) ?? result.output } : result;
  };
};
