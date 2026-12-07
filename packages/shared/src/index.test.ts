import { describe, expect, it } from 'vitest';
import { joinPayloadSchema, LIMITS, sendPayloadSchema } from './index';

describe('joinPayloadSchema', () => {
  it('trims the name and normalises the room to lower case', () => {
    const parsed = joinPayloadSchema.parse({
      room: '  General ',
      username: '  Ada ',
    });
    expect(parsed).toEqual({ room: 'general', username: 'Ada' });
  });

  it('rejects rooms with unsupported characters', () => {
    expect(joinPayloadSchema.safeParse({ room: 'no spaces', username: 'Ada' }).success).toBe(false);
  });

  it('rejects empty usernames', () => {
    expect(joinPayloadSchema.safeParse({ room: 'general', username: '   ' }).success).toBe(false);
  });
});

describe('sendPayloadSchema', () => {
  it('rejects empty and oversized messages', () => {
    expect(sendPayloadSchema.safeParse({ body: '  ' }).success).toBe(false);
    expect(sendPayloadSchema.safeParse({ body: 'x'.repeat(LIMITS.message + 1) }).success).toBe(
      false,
    );
  });

  it('accepts a normal message', () => {
    expect(sendPayloadSchema.parse({ body: ' hi ' })).toEqual({ body: 'hi' });
  });
});
