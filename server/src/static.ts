// Serves the built client (client/dist). Vite's output is small, so files are
// read once, compressed once, and kept in memory until they change on disk.

import type { IncomingMessage, ServerResponse } from "node:http";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

const br = promisify(brotliCompress);
const gz = promisify(gzip);

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".wasm": "application/wasm",
};
const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".json", ".webmanifest", ".svg", ".map", ".txt", ".ttf", ".wasm"]);

interface Asset {
  body: Buffer;
  mtime: number;
  type: string;
  etag: string;
  /** Compressed variants, computed on first request. */
  variants: Partial<Record<"br" | "gzip", Promise<Buffer>>>;
  compressible: boolean;
}

export function createStaticHandler(publicDir: string) {
  const root = resolve(publicDir);
  const cache = new Map<string, Asset>();

  /** The file at a URL path, or null if there isn't one (or it's outside root). */
  async function load(path: string): Promise<Asset | null> {
    const file = join(root, path);
    if (!file.startsWith(root + sep) || file.includes("\0")) return null;
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return null;
    const hit = cache.get(file);
    if (hit?.mtime === info.mtimeMs) return hit;
    const body = await readFile(file);
    const ext = extname(file).toLowerCase();
    const asset: Asset = {
      body,
      mtime: info.mtimeMs,
      type: MIME[ext] ?? "application/octet-stream",
      etag: `W/"${createHash("sha1").update(body).digest("base64url").slice(0, 20)}"`,
      variants: {},
      compressible: COMPRESSIBLE.has(ext) && body.length > 1024,
    };
    cache.set(file, asset);
    return asset;
  }

  return async (req: IncomingMessage, res: ServerResponse, url: string) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { allow: "GET, HEAD" });
      return void res.end();
    }
    let path: string;
    try {
      path = decodeURIComponent(url);
    } catch {
      res.writeHead(400, { "content-type": "text/plain" });
      return void res.end("Bad request");
    }

    let asset = await load(path);
    // Vite fingerprints everything under /assets/: safe to cache forever.
    const immutable = !!asset && path.startsWith("/assets/");
    let isPage = path === "/index.html";
    if (!asset) {
      // A missing *file* is a 404 - notably an old chunk after a redeploy, which
      // must not come back as HTML. Any other path is a client-side route.
      if (extname(path)) {
        res.writeHead(404, { "content-type": "text/plain", "cache-control": "no-store" });
        return void res.end("Not found");
      }
      asset = await load("/index.html");
      isPage = true;
      if (!asset) {
        res.writeHead(503, { "content-type": "text/plain" });
        return void res.end("Client not built");
      }
    }

    const headers: Record<string, string | number> = {
      "content-type": asset.type,
      "cache-control": immutable
        ? "public, max-age=31536000, immutable"
        : isPage
          ? "no-cache"
          : "public, max-age=3600",
      etag: asset.etag,
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
    };
    if (req.headers["if-none-match"]?.includes(asset.etag)) {
      res.writeHead(304, headers);
      return void res.end();
    }

    let body = asset.body;
    if (asset.compressible) {
      headers.vary = "accept-encoding";
      const accepts = String(req.headers["accept-encoding"] ?? "");
      const encoding = /\bbr\b/.test(accepts) ? "br" : /\bgzip\b/.test(accepts) ? "gzip" : null;
      if (encoding) {
        asset.variants[encoding] ??=
          encoding === "br"
            ? br(asset.body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } })
            : gz(asset.body);
        body = await asset.variants[encoding]!;
        headers["content-encoding"] = encoding;
      }
    }
    headers["content-length"] = body.length;
    res.writeHead(200, headers);
    res.end(req.method === "HEAD" ? undefined : body);
  };
}
