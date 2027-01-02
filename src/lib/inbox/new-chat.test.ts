import { describe, expect, it } from 'vitest';

import { joinPhone, typedNumber } from './new-chat';

describe('joinPhone', () => {
  it('joins the code and the number as people type them', () => {
    for (const n of ['98765 43210', '098765-43210', '+91 98765 43210']) expect(joinPhone('91', n)).toBe('919876543210');
    expect(joinPhone('1', '(415) 555-1212')).toBe('14155551212');
    expect(joinPhone('91', '+1 415 555 1212')).toBe('14155551212');
  });
  it('refuses numbers that would reach somebody else or nobody', () => {
    for (const n of ['', '98765', '9876543210123', '919876543210', '2212345678']) expect(joinPhone('91', n)).toBeNull();
    expect(joinPhone('', '9876543210')).toBeNull();
  });
});

describe('typedNumber', () => {
  it('knows a number from a name', () => {
    expect(typedNumber('98765 43210')).toBe('9876543210');
    expect(typedNumber('919876543210')).toBe('9876543210');
    expect(typedNumber('+1 (415) 555-1212')).toBe('+14155551212');
    for (const s of ['', 'Asha', 'Asha 9876543210', '98765']) expect(typedNumber(s)).toBeNull();
  });
});
