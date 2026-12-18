import {
  verifyUpdateManifest,
  type SignedUpdateManifest,
} from "./update-verification";

const RELEASE_BASE =
  "https://github.com/chamudithachiran/ON-MOBILE-POS/releases/download";

const ALLOWED_HOSTS = new Set([
  "github.com",
  "release-assets.githubusercontent.com",
  "objects.githubusercontent.com",
]);

const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT = 30000;

async function fetchReleaseAsset(
  url: string,
  maxBytes: number
): Promise<Buffer> {
  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT
  );

  try {
    let currentUrl = new URL(url);

    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      if (
        currentUrl.protocol !== "https:" ||
        !ALLOWED_HOSTS.has(currentUrl.hostname) ||
        currentUrl.username ||
        currentUrl.password ||
        currentUrl.port
      ) {
        throw new Error("Untrusted update asset URL.");
      }

      const response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "application/octet-stream",
          "User-Agent": "ON-Mobile-POS-Updater",
        },
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");

        await response.body?.cancel();

        if (!location || redirects === MAX_REDIRECTS) {
          throw new Error("Invalid update asset redirect.");
        }

        currentUrl = new URL(location, currentUrl);
        continue;
      }

      if (response.status !== 200 || !response.body) {
        await response.body?.cancel();

        throw new Error(
          `Update asset request failed: ${response.status}`
        );
      }

      const contentLength = response.headers.get("content-length");

      if (
        contentLength !== null &&
        (
          !/^\d+$/.test(contentLength) ||
          Number(contentLength) > maxBytes
        )
      ) {
        await response.body.cancel();
        throw new Error("Update asset exceeds allowed size.");
      }

      const reader = response.body.getReader();

      const chunks: Buffer[] = [];
      let total = 0;

      try {
        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          total += value.byteLength;

          if (total > maxBytes) {
            throw new Error("Update asset exceeds allowed size.");
          }

          chunks.push(Buffer.from(value));
        }
      } finally {
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
      }

      return Buffer.concat(chunks, total);
    }

    throw new Error("Too many update asset redirects.");
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchVerifiedUpdateManifest(
  version: string
): Promise<SignedUpdateManifest> {
  if (
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)
  ) {
    throw new Error("Invalid stable update version.");
  }

  const releaseUrl = `${RELEASE_BASE}/v${version}`;

  const [manifestBytes, signature] = await Promise.all([
    fetchReleaseAsset(
      `${releaseUrl}/update-manifest.json`,
      16384
    ),
    fetchReleaseAsset(
      `${releaseUrl}/update-manifest.sig`,
      64
    ),
  ]);

  return verifyUpdateManifest(
    manifestBytes,
    signature,
    version
  );
}