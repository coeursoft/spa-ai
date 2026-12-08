// Reads Claude Code's "--output-format stream-json" lines.
import { relative } from 'node:path';

const VERBS: Record<string, string> = {
  Read: 'reading',
  Write: 'writing',
  Edit: 'editing',
  Glob: 'looking for',
  Grep: 'searching for',
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const parseLine = (line: string): Record<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(line);
    return isRecord(value) ? value : undefined;
  } catch {
    return undefined;
  }
};

const describeBlock = (block: unknown, cwd: string): Array<string> => {
  if (!isRecord(block)) {
    return [];
  }
  if (block.type === 'thinking') {
    return ['thinking...'];
  }
  if (block.type === 'text' && typeof block.text === 'string') {
    return [block.text.trim().split('\n')[0]];
  }
  if (block.type !== 'tool_use' || typeof block.name !== 'string') {
    return [];
  }
  const input = isRecord(block.input) ? block.input : {};
  const target =
    typeof input.file_path === 'string'
      ? relative(cwd, input.file_path)
      : typeof input.pattern === 'string'
        ? input.pattern
        : '';
  return [`${VERBS[block.name] ?? block.name} ${target}`.trim()];
};

// The lines to show for one event.
export const describeEvent = (line: string, cwd: string): Array<string> => {
  const event = parseLine(line);
  if (event?.type !== 'assistant' || !isRecord(event.message) || !Array.isArray(event.message.content)) {
    return [];
  }
  return event.message.content.flatMap(block => describeBlock(block, cwd)).filter(Boolean);
};

// The agent's final answer, if the run got that far.
export const resultText = (output: string): string | undefined => {
  const result = output
    .split('\n')
    .map(parseLine)
    .find(event => event?.type === 'result');
  return typeof result?.result === 'string' ? result.result : undefined;
};
