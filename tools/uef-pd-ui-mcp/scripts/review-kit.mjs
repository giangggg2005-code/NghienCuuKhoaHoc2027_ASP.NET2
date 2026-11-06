import { readdir, readFile } from "node:fs/promises";
import { relative, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const kitRoot = fileURLToPath(new URL("../../../frontend/", import.meta.url));
const serverPath = fileURLToPath(new URL("../dist/index.js", import.meta.url));
async function sourceFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(path));
    else if (/\.(tsx?|css)$/.test(entry.name)) files.push(path);
  }
  return files;
}
const client = new Client({ name: "uef-pd-kit-review", version: "1.0.0" });
await client.connect(new StdioClientTransport({
  command: process.execPath,
  args: [serverPath],
  env: { ...getDefaultEnvironment(), TRANSPORT: "stdio" }
}));
try {
  let errors = 0;
  let warnings = 0;
  const findings = [];
  const files = await sourceFiles(join(kitRoot, "src"));
  for (const file of files) {
    const filename = relative(kitRoot, file).replaceAll("\\", "/");
    const result = await client.callTool({
      name: "uefui_review_code",
      arguments: { code: await readFile(file, "utf8"), filename, response_format: "json" }
    });
    if (result.isError) throw new Error("MCP review failed: " + filename);
    const report = result.structuredContent;
    if (!report || !Array.isArray(report.findings)) throw new Error("Unexpected MCP review response: " + filename);
    errors += report.errors;
    warnings += report.warnings;
    findings.push(...report.findings.map((finding) => ({ filename, ...finding })));
  }
  process.stdout.write(JSON.stringify({ files: files.length, errors, warnings, findings }, null, 2) + "\n");
  if (errors > 0) process.exitCode = 1;
} finally {
  await client.close();
}
