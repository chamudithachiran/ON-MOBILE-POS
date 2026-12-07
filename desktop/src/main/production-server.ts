
import { utilityProcess } from "electron";
import type { UtilityProcess } from "electron";
import { createServer } from "node:net";
import { join } from "node:path";

let nextServer: UtilityProcess | null = null;
let productionUrl: string | null = null;

function getAvailablePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();

    server.once("error", reject);

    server.listen(0, "127.0.0.1", () => {
      const address = server.address();

      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Could not find an available local port."));
        return;
      }

      const port = address.port;

      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(port);
      });
    });
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function startProductionServer(): Promise<string> {
  if (productionUrl) {
    return productionUrl;
  }

  const serverDirectory = join(
    process.resourcesPath,
    "frontend"
  );

  const serverFile = join(serverDirectory, "server.js");
  const port = await getAvailablePort();

  productionUrl = `http://127.0.0.1:${port}`;

  nextServer = utilityProcess.fork(serverFile, [], {
    cwd: serverDirectory,
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
    },
    stdio: "pipe",
    serviceName: "ON Mobile POS Frontend",
  });

  let serverExited = false;

  nextServer.once("exit", () => {
    serverExited = true;
  });

  for (let attempt = 0; attempt < 60; attempt++) {
    if (serverExited) {
      stopProductionServer();
      throw new Error("Production frontend server stopped unexpectedly.");
    }

    try {
      const response = await fetch(productionUrl);

      if (response.ok) {
        return productionUrl;
      }
    } catch {
      // Server is not ready yet.
    }

    await delay(500);
  }

  stopProductionServer();
  throw new Error("Production frontend server did not become ready.");
}

export function stopProductionServer(): void {
  if (nextServer) {
    nextServer.kill();
    nextServer = null;
  }

  productionUrl = null;
}
