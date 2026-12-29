import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export type ServerPlan = 'free' | 'pro_monthly' | 'pro_lifetime';

export interface EntitlementRecord {
  clientId: string;
  plan: ServerPlan;
  status: 'active' | 'cancelled' | 'expired';
  licenseKey?: string;
  subscriptionId?: string;
  customerEmail?: string;
  updatedAt: string;
}

export interface NotionConnectionRecord {
  clientId: string;
  accessToken: string;
  workspaceId: string;
  workspaceName: string;
  workspaceIcon?: string | null;
  botId: string;
  connectedAt: string;
}

interface OAuthStateEntry {
  clientId: string;
  expiresAt: number;
}

interface PersistedSnapshot {
  usage: Record<string, number>;
  entitlements: Record<string, EntitlementRecord>;
  notionConnections: Record<string, NotionConnectionRecord>;
}

export interface TabBriefStore {
  getDailyUsage(clientId: string, dateKey: string): Promise<number>;
  incrementDailyUsage(clientId: string, dateKey: string): Promise<number>;
  getEntitlement(clientId: string): Promise<EntitlementRecord | null>;
  setEntitlement(record: EntitlementRecord): Promise<void>;
  findEntitlementBySubscriptionId(subscriptionId: string): Promise<EntitlementRecord | null>;
  getNotionConnection(clientId: string): Promise<NotionConnectionRecord | null>;
  setNotionConnection(record: NotionConnectionRecord): Promise<void>;
  deleteNotionConnection(clientId: string): Promise<void>;
  saveOAuthState(state: string, clientId: string, ttlMs?: number): Promise<void>;
  consumeOAuthState(state: string): Promise<string | null>;
}

/**
 * In-memory store with optional JSON file persistence.
 * Replace with a Firestore/Postgres/Redis implementation for multi-instance Cloud Run production.
 */
export class FileBackedMemoryStore implements TabBriefStore {
  private readonly usage = new Map<string, number>();
  private readonly entitlements = new Map<string, EntitlementRecord>();
  private readonly notionConnections = new Map<string, NotionConnectionRecord>();
  private readonly oauthStates = new Map<string, OAuthStateEntry>();
  private readonly filePath?: string;

  constructor(filePath?: string) {
    this.filePath = filePath;
    if (filePath) {
      this.hydrateFromDisk(filePath);
    }
  }

  private hydrateFromDisk(filePath: string): void {
    try {
      const raw = readFileSync(filePath, 'utf8');
      const data = JSON.parse(raw) as Partial<PersistedSnapshot>;
      if (data.usage) {
        for (const [k, v] of Object.entries(data.usage)) {
          this.usage.set(k, v);
        }
      }
      if (data.entitlements) {
        for (const [k, v] of Object.entries(data.entitlements)) {
          this.entitlements.set(k, v);
        }
      }
      if (data.notionConnections) {
        for (const [k, v] of Object.entries(data.notionConnections)) {
          this.notionConnections.set(k, v);
        }
      }
    } catch {
      // File doesn't exist yet; start clean
    }
  }

  private persist(): void {
    if (!this.filePath) return;
    try {
      mkdirSync(dirname(this.filePath), { recursive: true });
      const snapshot: PersistedSnapshot = {
        usage: Object.fromEntries(this.usage.entries()),
        entitlements: Object.fromEntries(this.entitlements.entries()),
        notionConnections: Object.fromEntries(this.notionConnections.entries()),
      };
      writeFileSync(this.filePath, JSON.stringify(snapshot, null, 2), 'utf8');
    } catch (err) {
      console.warn('[TabBriefServer] Failed to persist store:', err);
    }
  }

  async getDailyUsage(clientId: string, dateKey: string): Promise<number> {
    return this.usage.get(`${clientId}:${dateKey}`) ?? 0;
  }

  async incrementDailyUsage(clientId: string, dateKey: string): Promise<number> {
    const key = `${clientId}:${dateKey}`;
    const next = (this.usage.get(key) ?? 0) + 1;
    this.usage.set(key, next);
    this.persist();
    return next;
  }

  async getEntitlement(clientId: string): Promise<EntitlementRecord | null> {
    return this.entitlements.get(clientId) ?? null;
  }

  async setEntitlement(record: EntitlementRecord): Promise<void> {
    this.entitlements.set(record.clientId, record);
    this.persist();
  }

  async findEntitlementBySubscriptionId(
    subscriptionId: string,
  ): Promise<EntitlementRecord | null> {
    for (const entry of this.entitlements.values()) {
      if (entry.subscriptionId === subscriptionId) return entry;
    }
    return null;
  }

  async getNotionConnection(clientId: string): Promise<NotionConnectionRecord | null> {
    return this.notionConnections.get(clientId) ?? null;
  }

  async setNotionConnection(record: NotionConnectionRecord): Promise<void> {
    this.notionConnections.set(record.clientId, record);
    this.persist();
  }

  async deleteNotionConnection(clientId: string): Promise<void> {
    this.notionConnections.delete(clientId);
    this.persist();
  }

  async saveOAuthState(state: string, clientId: string, ttlMs = 10 * 60 * 1000): Promise<void> {
    this.oauthStates.set(state, { clientId, expiresAt: Date.now() + ttlMs });
  }

  async consumeOAuthState(state: string): Promise<string | null> {
    const entry = this.oauthStates.get(state);
    this.oauthStates.delete(state);
    if (!entry || entry.expiresAt < Date.now()) {
      return null;
    }
    return entry.clientId;
  }
}

export function getUtcDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}
