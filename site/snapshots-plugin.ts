// Serves ../snapshots at /snapshots/ in dev and preview, so the site reads the pipeline output in place
// (865 MB of assets never gets copied into the build). /snapshots/index.json lists the versions.
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import type { Plugin } from "vite";

const PREFIX = "/snapshots/";
const CONTENT_TYPES: Record<string, string> = {
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".cs": "text/plain; charset=utf-8",
  ".obj": "text/plain; charset=utf-8",
  ".wav": "audio/wav",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
};

export function snapshotsPlugin(snapshotsDir: string): Plugin {
  const root = resolve(snapshotsDir);
  const handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
    if (!url.startsWith(PREFIX)) return next();
    if (url === `${PREFIX}index.json`) return sendJson(res, listVersions(root));
    const file = resolve(root, `.${url.slice(PREFIX.length - 1)}`);
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.statusCode = 404;
      return res.end("Not found");
    }
    res.setHeader("Content-Type", CONTENT_TYPES[extname(file).toLowerCase()] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    createReadStream(file).pipe(res);
  };
  return {
    name: "neverstory-snapshots",
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  };
}

/** The snapshots index: what each version folder actually contains, so the site never probes for files. */
export function listVersions(root: string): unknown[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const dir = join(root, entry.name);
      const manifestPath = join(dir, "manifest.json");
      const manifest: unknown = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf-8")) : {};
      return {
        version: entry.name,
        hasSchema: existsSync(join(dir, "schema.json")),
        hasScenes: existsSync(join(dir, "scenes", "index.json")),
        dataTypes: listFiles(join(dir, "data"), ".json").map((file) => file.slice(0, -".json".length)),
        assetFolders: listDirs(join(dir, "assets")).filter((folder) => existsSync(join(dir, "assets", folder, "_index.json"))),
        manifest,
      };
    });
}

function listFiles(dir: string, extension: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => entry.name)
    .sort();
}

function listDirs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

function sendJson(res: ServerResponse, data: unknown): void {
  res.setHeader("Content-Type", CONTENT_TYPES[".json"] ?? "application/json");
  res.end(JSON.stringify(data));
}
