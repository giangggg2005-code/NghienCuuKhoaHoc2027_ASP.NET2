import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, extname, join, normalize, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
// Backend là ASP.NET Core (backend-dotnet/, C#); kiểm tra vòng import JS chỉ áp dụng cho frontend.
const sourceRoots = [resolve(root, "frontend/src")];
const sourceExtensions = new Set([".js", ".mjs", ".ts", ".tsx"]);

async function filesUnder(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...(await filesUnder(path)));
    else if (sourceExtensions.has(extname(entry.name))) result.push(path);
  }
  return result;
}

async function resolveImport(from, specifier) {
  if (!specifier.startsWith(".")) return null;
  const candidate = resolve(dirname(from), specifier);
  const options = extname(candidate)
    ? [candidate]
    : [
        ...[...sourceExtensions].map((extension) => candidate + extension),
        ...[...sourceExtensions].map((extension) =>
          join(candidate, "index" + extension),
        ),
      ];
  for (const option of options) {
    try {
      if ((await stat(option)).isFile()) return normalize(option);
    } catch {
      // Try the next supported source extension.
    }
  }
  return null;
}

function relativeImports(source) {
  const result = [];
  const pattern =
    /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["'](\.[^"']+)["']/g;
  for (const match of source.matchAll(pattern)) result.push(match[1]);
  return result;
}

const files = (await Promise.all(sourceRoots.map(filesUnder))).flat();
const graph = new Map(files.map((file) => [normalize(file), []]));
const violations = [];

for (const file of files) {
  const source = await readFile(file, "utf8");
  for (const specifier of relativeImports(source)) {
    const target = await resolveImport(file, specifier);
    if (target && graph.has(target)) graph.get(normalize(file)).push(target);
  }
  const normalized = file.replaceAll("\\", "/");
  if (
    normalized.includes("/frontend/src/workspace/") &&
    source.includes("adapters/mock")
  ) {
    violations.push(
      relative(root, file) + " may not import the gallery mock adapter.",
    );
  }
}

const state = new Map();
const stack = [];
const cycles = [];

function visit(file) {
  const current = state.get(file) ?? 0;
  if (current === 2) return;
  if (current === 1) {
    const index = stack.indexOf(file);
    cycles.push([...stack.slice(index), file]);
    return;
  }
  state.set(file, 1);
  stack.push(file);
  for (const dependency of graph.get(file) ?? []) visit(dependency);
  stack.pop();
  state.set(file, 2);
}

for (const file of graph.keys()) visit(file);

const uniqueCycles = new Map();
for (const cycle of cycles) {
  const names = cycle.slice(0, -1).map((file) => relative(root, file));
  const rotations = names.map((_, index) => [
    ...names.slice(index),
    ...names.slice(0, index),
  ]);
  const key = rotations.map((item) => item.join(" -> ")).sort()[0];
  uniqueCycles.set(key, names);
}

for (const cycle of uniqueCycles.values())
  violations.push("Import cycle: " + cycle.join(" -> ") + " -> " + cycle[0]);

if (violations.length) {
  console.error("Architecture check failed:");
  for (const violation of violations) console.error("- " + violation);
  process.exit(1);
}

console.log(
  `Architecture check passed: ${files.length} source files, no import cycles.`,
);
