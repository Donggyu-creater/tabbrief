import { serve } from '@hono/node-server';
import { loadConfig } from './config.js';
import { FileBackedMemoryStore } from './services/store.js';
import { createApp } from './app.js';

const config = loadConfig();
const store = new FileBackedMemoryStore(config.dataFilePath);
const app = createApp({ config, store });

serve(
  {
    fetch: app.fetch,
    port: config.port,
  },
  (info) => {
    console.log(
      `[TabBrief Server] Listening on http://localhost:${info.port} (provider=${config.managedLlmProvider}, model=${config.managedLlmModel})`,
    );
  },
);
