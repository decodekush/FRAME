import { db } from "@repo/db";
import { createApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { movieSearchIndex } from "./services/movieSearchIndex.js";

const config = loadConfig();
const app = createApp({ config });

async function start(): Promise<void> {
  try {
    await movieSearchIndex.ensureLoaded();
    console.log(
      `[Frames API] Search index warmed with ${movieSearchIndex.catalogCount} movies`,
    );
  } catch (err) {
    console.warn(
      "[Frames API] Could not pre-warm search index at startup; will load lazily:",
      err,
    );
  }

  const server = app.listen(config.port, () => {
    console.log(
      `[Frames API] Listening on http://localhost:${config.port} (${config.nodeEnv})`,
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`[Frames API] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await db.$disconnect();
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

void start();
