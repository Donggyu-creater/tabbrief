import { describe, expect, it } from 'vitest';
import type { Firestore } from '@google-cloud/firestore';
import { FirestoreStore } from '../src/services/firestoreStore.js';

function createMockFirestore(): Firestore {
  const collections = new Map<string, Map<string, Record<string, unknown>>>();

  const getCol = (name: string) => {
    let col = collections.get(name);
    if (!col) {
      col = new Map();
      collections.set(name, col);
    }
    return col;
  };

  const makeDocRef = (colName: string, id: string) => ({
    _colName: colName,
    _id: id,
    async get() {
      const data = getCol(colName).get(id);
      return { exists: Boolean(data), data: () => data };
    },
    async set(value: Record<string, unknown>, opts?: { merge?: boolean }) {
      const prev = opts?.merge ? (getCol(colName).get(id) ?? {}) : {};
      getCol(colName).set(id, { ...prev, ...value });
    },
    async delete() {
      getCol(colName).delete(id);
    },
  });

  const mock = {
    collection(colName: string) {
      return {
        doc: (id: string) => makeDocRef(colName, id),
        where(field: string, _op: string, target: unknown) {
          return {
            limit(n: number) {
              return {
                async get() {
                  const docs = Array.from(getCol(colName).values())
                    .filter((d) => d[field] === target)
                    .slice(0, n)
                    .map((d) => ({ data: () => d }));
                  return { empty: docs.length === 0, docs };
                },
              };
            },
          };
        },
      };
    },
    async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const tx = {
        get: (ref: ReturnType<typeof makeDocRef>) => ref.get(),
        set: (
          ref: ReturnType<typeof makeDocRef>,
          value: Record<string, unknown>,
          opts?: { merge?: boolean },
        ) => {
          void ref.set(value, opts);
        },
        delete: (ref: ReturnType<typeof makeDocRef>) => {
          void ref.delete();
        },
      };
      return fn(tx);
    },
  };

  return mock as unknown as Firestore;
}

describe('FirestoreStore', () => {
  it('increments and reads daily usage atomically', async () => {
    const store = new FirestoreStore({
      databaseId: 'tabbrief-db',
      firestore: createMockFirestore(),
    });
    expect(await store.getDailyUsage('tb_1', '2026-12-29')).toBe(0);
    expect(await store.incrementDailyUsage('tb_1', '2026-12-29')).toBe(1);
    expect(await store.incrementDailyUsage('tb_1', '2026-12-29')).toBe(2);
    expect(await store.getDailyUsage('tb_1', '2026-12-29')).toBe(2);
  });

  it('stores entitlements and finds them by subscriptionId', async () => {
    const store = new FirestoreStore({
      databaseId: 'tabbrief-db',
      firestore: createMockFirestore(),
    });
    await store.setEntitlement({
      clientId: 'tb_pro',
      plan: 'pro_monthly',
      status: 'active',
      subscriptionId: 'sub_777',
      updatedAt: '2026-12-29T00:00:00.000Z',
    });
    expect(await store.getEntitlement('tb_pro')).toMatchObject({ plan: 'pro_monthly' });
    expect(await store.findEntitlementBySubscriptionId('sub_777')).toMatchObject({
      clientId: 'tb_pro',
    });
    expect(await store.findEntitlementBySubscriptionId('sub_missing')).toBeNull();
  });

  it('stores and deletes Notion connections and consumes single-use OAuth states', async () => {
    const store = new FirestoreStore({
      databaseId: 'tabbrief-db',
      firestore: createMockFirestore(),
    });
    await store.setNotionConnection({
      clientId: 'tb_notion',
      accessToken: 'tok',
      workspaceId: 'ws',
      workspaceName: 'My WS',
      botId: 'bot',
      connectedAt: '2026-12-29T00:00:00.000Z',
    });
    expect((await store.getNotionConnection('tb_notion'))?.workspaceName).toBe('My WS');
    await store.deleteNotionConnection('tb_notion');
    expect(await store.getNotionConnection('tb_notion')).toBeNull();

    await store.saveOAuthState('st_1', 'tb_notion', 60_000);
    expect(await store.consumeOAuthState('st_1')).toBe('tb_notion');
    expect(await store.consumeOAuthState('st_1')).toBeNull();

    await store.saveOAuthState('st_expired', 'tb_notion', -10);
    expect(await store.consumeOAuthState('st_expired')).toBeNull();
  });
});
