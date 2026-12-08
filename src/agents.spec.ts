import { describe, expect, it } from 'vitest';
import { createAgent } from './agents.js';
import { AgentName } from './constants.js';
import type { Config, CommandRunner } from './types.js';

const config: Config = {
  agent: AgentName.Claude,
  frameworks: [],
  customCommand: ['my-agent', '--yes'],
  performance: false,
};
const echo: CommandRunner = async (command, options) => {
  return { ok: true, output: `${command.join(' ')} | ${options.input}` };
};

describe('createAgent', () => {
  it('confines Claude to file edits and passes the prompt on stdin', async () => {
    const result = await createAgent(AgentName.Claude, config, echo)('hi', { cwd: '.', readOnly: false });
    expect(result.output).toBe(
      'claude -p --restricted --permission-prompts none --output-format stream-json --verbose --permission-mode acceptEdits | hi',
    );
  });

  it('gives Claude only read tools for drift', async () => {
    const result = await createAgent(AgentName.Claude, config, echo)('hi', { cwd: '.', readOnly: true });
    expect(result.output).toContain('--tools Read,Glob,Grep');
    expect(result.output).not.toContain('acceptEdits');
  });

  it('sets the Codex sandbox', async () => {
    const result = await createAgent(AgentName.Codex, config, echo)('hi', { cwd: '.', readOnly: true });
    expect(result.output).toBe('codex exec --sandbox read-only - | hi');
  });

  it('runs a custom command', async () => {
    const result = await createAgent(AgentName.Custom, config, echo)('hi', { cwd: '.', readOnly: false });
    expect(result.output).toBe('my-agent --yes | hi');
  });

  it('reports what Claude is doing and returns its final answer', async () => {
    const lines = [
      '{"type":"assistant","message":{"content":[{"type":"thinking"}]}}',
      '{"type":"result","result":"No drift"}',
    ];
    const stream: CommandRunner = async (_command, options) => {
      lines.forEach(line => options.onLine?.(line));
      return { ok: true, output: lines.join('\n') };
    };
    const activity: Array<string> = [];
    const agent = createAgent(AgentName.Claude, config, stream);
    const result = await agent('hi', { cwd: '.', readOnly: true, onActivity: line => activity.push(line) });
    expect(activity).toEqual(['thinking...']);
    expect(result.output).toBe('No drift');
  });

  it('rejects a custom agent without a command', () => {
    expect(() => createAgent(AgentName.Custom, { ...config, customCommand: undefined }, echo)).toThrow('customCommand');
  });
});
