import { serve } from '@hono/node-server';
import { loadConfig } from './config.js';
import { FileBackedMemoryStore, type TabBriefStore } from './services/store.js';
import { FirestoreStore } from './services/firestoreStore.js';
import { createApp } from './app.js';

const config = loadConfig();
const store: TabBriefStore = config.firestoreDatabaseId
  ? new FirestoreStore({
      databaseId: config.firestoreDatabaseId,
      projectId: config.gcpProjectId,
    })
  : new FileBackedMemoryStore(config.dataFilePath);

const app = createApp({ config, store });

serve(
  {
    fetch: app.fetch,
    port: config.port,
  },
  (info) => {
    const storeLabel = config.firestoreDatabaseId
      ? `firestore(${config.firestoreDatabaseId})`
      : 'memory';
    console.log(
      `[TabBrief Server] Listening on http://0.0.0.0:${info.port} (store=${storeLabel}, provider=${config.managedLlmProvider}, model=${config.managedLlmModel})`,
    );
  },
);
