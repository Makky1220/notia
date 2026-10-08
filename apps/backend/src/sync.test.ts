import { describe, expect, it } from 'vitest';

import { lwwOursWins } from './sync';

describe('lwwOursWins (LWW / updated_at 勝ち)', () => {
  const base = (updated_at: number) => ({ id: 'n1', updated_at });

  it('既存行が無ければ incoming が勝つ', () => {
    expect(lwwOursWins(base(100), null)).toBe(true);
  });

  it('incoming.updated_at が新しい場合は incoming が勝つ', () => {
    expect(lwwOursWins(base(200), base(100))).toBe(true);
  });

  it('incoming.updated_at が古い場合は既存行が勝つ', () => {
    expect(lwwOursWins(base(100), base(200))).toBe(false);
  });

  it('同一 updated_at では incoming が勝つ（安定した LWW）', () => {
    expect(lwwOursWins(base(150), base(150))).toBe(true);
  });

  it('サーバー側が勝った場合に reject され、クライアントが引き戻す', () => {
    const clientPushesOlder = { entity: 'note' as const, row: base(90) };
    const serverHas = base(500);
    const accepted = lwwOursWins(clientPushesOlder.row, serverHas);
    expect(accepted).toBe(false);
  });

  it('既存が purged のとき、incoming も purged で新しい purged_at なら受領する', () => {
    const incoming = { id: 'n1', updated_at: 1500, purged_at: 2000 };
    const existing = { id: 'n1', updated_at: 1000, purged_at: 1500 };
    expect(lwwOursWins(incoming, existing)).toBe(true);
  });

  it('既存が purged のとき、incoming の purged_at が古ければ受領しない（単調性）', () => {
    const incoming = { id: 'n1', updated_at: 1500, purged_at: 1000 };
    const existing = { id: 'n1', updated_at: 1000, purged_at: 2000 };
    expect(lwwOursWins(incoming, existing)).toBe(false);
  });

  it('既存が purged のとき、incoming が purged でなければ最新 updated_at でも負ける（復活防止）', () => {
    const incoming = { id: 'n1', updated_at: 9999 };
    const existing = { id: 'n1', updated_at: 1000, purged_at: 1500 };
    expect(lwwOursWins(incoming, existing)).toBe(false);
  });
});
