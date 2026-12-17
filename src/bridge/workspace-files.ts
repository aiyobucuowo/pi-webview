// Workspace file browser for the right-hand file panel. All access is limited
// to the active workspace directory.

import {
  closeSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
  statSync,
} from "node:fs";
import { extname, join, resolve, sep } from "node:path";

export interface WorkspaceFileEntry {
  name: string;
  path: string;
  type: "dir" | "file";
  size?: number;
}

export interface WorkspaceDirListing {
  path: string;
  entries: WorkspaceFileEntry[];
}

export interface WorkspaceFileContent {
  path: string;
  name: string;
  kind: "text" | "image" | "binary";
  size: number;
  mime?: string;
  content?: string;
  dataUrl?: string;
  truncated?: boolean;
  markdown?: boolean;
}

const IMAGE_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
};

const TEXT_EXTENSIONS = new Set([
  ".txt", ".md", ".markdown", ".json", ".jsonc", ".jsonl", ".yaml", ".yml", ".toml",
  ".ini", ".cfg", ".conf", ".env", ".sh", ".bash", ".zsh", ".fish", ".ps1", ".bat",
  ".cmd", ".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx", ".vue",
  ".svelte", ".py", ".rb", ".go", ".rs", ".java", ".kt", ".kts", ".c", ".h", ".cc",
  ".cpp", ".hpp", ".cs", ".php", ".lua", ".pl", ".sql", ".html", ".htm", ".css",
  ".scss", ".sass", ".less", ".xml", ".svg", ".gitignore", ".dockerfile", ".log",
  ".diff", ".patch", ".csv", ".tsv",
]);

const MAX_TEXT_BYTES = 1_500_000;
const MAX_IMAGE_BYTES = 8_000_000;

function isInsideWorkspace(target: string, workspace: string): boolean {
  const root = resolve(workspace);
  const resolved = resolve(target);
  if (resolved !== root && !resolved.startsWith(root + sep)) return false;
  try {
    const realRoot = realpathSync(root);
    const realTarget = realpathSync(resolved);
    return realTarget === realRoot || realTarget.startsWith(realRoot + sep);
  } catch {
    return true; // target may not exist yet; lexical check already passed
  }
}

export function listWorkspaceDirectory(folder: string, workspace: string): WorkspaceDirListing {
  const target = resolve(workspace, folder || ".");
  if (!isInsideWorkspace(target, workspace)) throw new Error("path outside workspace");
  const entries: WorkspaceFileEntry[] = [];
  for (const dirent of readdirSync(target, { withFileTypes: true })) {
    if (dirent.name === ".git" || dirent.name === "node_modules") continue;
    const full = join(target, dirent.name);
    if (dirent.isDirectory()) {
      entries.push({ name: dirent.name, path: full, type: "dir" });
    } else if (dirent.isFile()) {
      let size: number | undefined;
      try {
        size = statSync(full).size;
      } catch {
        size = undefined;
      }
      entries.push({ name: dirent.name, path: full, type: "file", ...(size !== undefined ? { size } : {}) });
    }
  }
  entries.sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return { path: target, entries };
}

function readPrefix(path: string, maxBytes: number): Buffer {
  const fd = openSync(path, "r");
  try {
    const limit = Math.max(0, Math.floor(maxBytes));
    const buffer = Buffer.allocUnsafe(limit);
    let offset = 0;
    while (offset < limit) {
      const bytes = readSync(fd, buffer, offset, limit - offset, offset);
      if (bytes <= 0) break;
      offset += bytes;
    }
    return offset === limit ? buffer : buffer.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}

export function readWorkspaceFile(file: string, workspace: string): WorkspaceFileContent {
  const target = resolve(workspace, file || "");
  if (!isInsideWorkspace(target, workspace)) throw new Error("path outside workspace");
  const st = statSync(target);
  if (!st.isFile()) throw new Error("not a file");
  const ext = extname(target).toLowerCase();
  const name = target.split(/[\\/]/).pop() ?? target;
  const imageMime = IMAGE_MIME[ext];
  if (imageMime && st.size <= MAX_IMAGE_BYTES) {
    const data = readFileSync(target);
    return {
      path: target,
      name,
      kind: "image",
      size: st.size,
      mime: imageMime,
      dataUrl: `data:${imageMime};base64,${data.toString("base64")}`,
    };
  }
  // Sniff binary with an 8KB prefix instead of reading the whole file first.
  const binary = readPrefix(target, 8192).includes(0);
  if (binary || (!TEXT_EXTENSIONS.has(ext) && ext !== "")) {
    return { path: target, name, kind: "binary", size: st.size };
  }
  const truncated = st.size > MAX_TEXT_BYTES;
  const slice = readPrefix(target, Math.min(st.size, MAX_TEXT_BYTES));
  return {
    path: target,
    name,
    kind: "text",
    size: st.size,
    content: slice.toString("utf8"),
    ...(truncated ? { truncated: true } : {}),
    ...(ext === ".md" || ext === ".markdown" ? { markdown: true } : {}),
  };
}
