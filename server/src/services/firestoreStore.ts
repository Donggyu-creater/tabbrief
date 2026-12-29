import { Firestore } from '@google-cloud/firestore';
import type {
  EntitlementRecord,
  NotionConnectionRecord,
  TabBriefStore,
} from './store.js';

export interface FirestoreStoreOptions {
  databaseId: string;
  projectId?: string;
  firestore?: Firestore;
}

const COLLECTIONS = {
  dailyUsage: 'daily_usage',
  entitlements: 'entitlements',
  notionConnections: 'notion_connections',
  oauthStates: 'oauth_states',
} as const;

/**
 * Multi-instance safe Firestore implementation of TabBriefStore.
 * Uses Application Default Credentials (ADC) on Cloud Run.
 */
export class FirestoreStore implements TabBriefStore {
  private readonly db: Firestore;

  constructor(options: FirestoreStoreOptions) {
    this.db =
      options.firestore ??
      new Firestore({
        projectId: options.projectId || undefined,
        databaseId: options.databaseId,
        ignoreUndefinedProperties: true,
      });
  }

  private usageDocId(clientId: string, dateKey: string): string {
    return `${clientId}_${dateKey}`;
  }

  async getDailyUsage(clientId: string, dateKey: string): Promise<number> {
    const snap = await this.db
      .collection(COLLECTIONS.dailyUsage)
      .doc(this.usageDocId(clientId, dateKey))
      .get();
    if (!snap.exists) return 0;
    const count = snap.data()?.count;
    return typeof count === 'number' && Number.isFinite(count) ? count : 0;
  }

  async incrementDailyUsage(clientId: string, dateKey: string): Promise<number> {
    const ref = this.db
      .collection(COLLECTIONS.dailyUsage)
      .doc(this.usageDocId(clientId, dateKey));
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists && typeof snap.data()?.count === 'number'
        ? (snap.data()?.count as number)
        : 0;
      const next = current + 1;
      tx.set(
        ref,
        {
          clientId,
          dateKey,
          count: next,
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );
      return next;
    });
  }

  async getEntitlement(clientId: string): Promise<EntitlementRecord | null> {
    const snap = await this.db.collection(COLLECTIONS.entitlements).doc(clientId).get();
    if (!snap.exists) return null;
    return snap.data() as EntitlementRecord;
  }

  async setEntitlement(record: EntitlementRecord): Promise<void> {
    await this.db
      .collection(COLLECTIONS.entitlements)
      .doc(record.clientId)
      .set(record, { merge: false });
  }

  async findEntitlementBySubscriptionId(
    subscriptionId: string,
  ): Promise<EntitlementRecord | null> {
    const querySnap = await this.db
      .collection(COLLECTIONS.entitlements)
      .where('subscriptionId', '==', subscriptionId)
      .limit(1)
      .get();
    if (querySnap.empty) return null;
    return querySnap.docs[0].data() as EntitlementRecord;
  }

  async getNotionConnection(clientId: string): Promise<NotionConnectionRecord | null> {
    const snap = await this.db
      .collection(COLLECTIONS.notionConnections)
      .doc(clientId)
      .get();
    if (!snap.exists) return null;
    return snap.data() as NotionConnectionRecord;
  }

  async setNotionConnection(record: NotionConnectionRecord): Promise<void> {
    await this.db
      .collection(COLLECTIONS.notionConnections)
      .doc(record.clientId)
      .set(record, { merge: false });
  }

  async deleteNotionConnection(clientId: string): Promise<void> {
    await this.db.collection(COLLECTIONS.notionConnections).doc(clientId).delete();
  }

  async saveOAuthState(
    state: string,
    clientId: string,
    ttlMs = 10 * 60 * 1000,
  ): Promise<void> {
    await this.db.collection(COLLECTIONS.oauthStates).doc(state).set({
      clientId,
      expiresAt: Date.now() + ttlMs,
    });
  }

  async consumeOAuthState(state: string): Promise<string | null> {
    const ref = this.db.collection(COLLECTIONS.oauthStates).doc(state);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const data = snap.data() as { clientId?: string; expiresAt?: number } | undefined;
      tx.delete(ref);
      if (!data?.clientId || !data.expiresAt || data.expiresAt < Date.now()) {
        return null;
      }
      return data.clientId;
    });
  }
}
