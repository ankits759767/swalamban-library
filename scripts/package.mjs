import JSZip from "jszip";
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const zip = new JSZip();
const excluded = new Set(["node_modules", ".next", ".git", "artifacts", "downloads", ".env", ".env.local", ".env.production", "next-env.d.ts", "tsconfig.tsbuildinfo", "AUDIT.md"]);
async function walk(dir, prefix = "") {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (excluded.has(entry.name) || entry.name.endsWith(".tsbuildinfo") || entry.name.endsWith(".zip")) continue;
    const full = path.join(dir, entry.name); const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) await walk(full, relative); else if (entry.isFile()) zip.file(relative, await readFile(full));
  }
}
await walk(root);
await mkdir("public/downloads", { recursive: true });
const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
await writeFile("public/downloads/swalamban-library-fixed.zip", buffer);
console.log(`Created public/downloads/swalamban-library-fixed.zip (${(buffer.length / 1024).toFixed(1)} KB)`);
