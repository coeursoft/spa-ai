import { describe, expect, it } from 'vitest';
import { describeEvent, resultText } from './claude-stream.js';

const assistant = (block: object): string => {
  return JSON.stringify({ type: 'assistant', message: { content: [block] } });
};

describe('describeEvent', () => {
  it('names the file a tool works on, relative to the app', () => {
    const line = assistant({ type: 'tool_use', name: 'Write', input: { file_path: '/app/src/main.tsx' } });
    expect(describeEvent(line, '/app')).toEqual(['writing src/main.tsx']);
  });

  it('shows thinking and the first line of a message', () => {
    expect(describeEvent(assistant({ type: 'thinking' }), '/app')).toEqual(['thinking...']);
    expect(describeEvent(assistant({ type: 'text', text: 'Adding routes.\nMore' }), '/app')).toEqual([
      'Adding routes.',
    ]);
  });

  it('ignores other events and text that is not JSON', () => {
    expect(describeEvent('{"type":"system"}', '/app')).toEqual([]);
    expect(describeEvent('warning: x', '/app')).toEqual([]);
  });
});

describe('resultText', () => {
  it('returns the final answer', () => {
    expect(resultText('{"type":"system"}\n{"type":"result","result":"No drift"}\n')).toBe('No drift');
    expect(resultText('plain failure')).toBeUndefined();
  });
});
