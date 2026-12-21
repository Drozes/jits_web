/**
 * A tiny in-memory stand-in for the `expo-file-system` (SDK 54 object API)
 * surface the background upload lab uses: `Paths.document`, `Directory`,
 * `File` (exists, size, create, delete, move, copy, write, textSync, open)
 * and `FileHandle` (offset, size, writeBytes, close).
 *
 * The store lives on `globalThis`, so it survives `jest.isolateModules`:
 * a test can load a module twice (two "processes") over the same disk.
 *
 * Use: `jest.mock("expo-file-system", () => require("../../support/memory-file-system").memoryFileSystem());`
 */

interface MemoryDisk {
  files: Map<string, Uint8Array>;
  dirs: Set<string>;
}

const KEY = "__eloMemoryDisk";

export function memoryDisk(): MemoryDisk {
  const g = globalThis as unknown as Record<string, MemoryDisk | undefined>;
  g[KEY] ??= { files: new Map(), dirs: new Set(["file:///docs"]) };
  return g[KEY]!;
}

export function resetMemoryDisk(): void {
  const disk = memoryDisk();
  disk.files.clear();
  disk.dirs.clear();
  disk.dirs.add("file:///docs");
}

function joinUri(parts: unknown[]): string {
  return parts
    .map((part) => (typeof part === "string" ? part : String((part as { uri: string }).uri)))
    .join("/")
    .replace(/^([a-z]+:\/\/\/?)|\/{2,}/g, (match, scheme: string | undefined) => scheme ?? "/");
}

function concat(a: Uint8Array, b: Uint8Array, at: number): Uint8Array {
  const out = new Uint8Array(Math.max(a.length, at + b.length));
  out.set(a);
  out.set(b, at);
  return out;
}

export function memoryFileSystem() {
  const disk = memoryDisk();

  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = joinUri(parts);
    }
    get exists(): boolean {
      return disk.dirs.has(this.uri);
    }
    create(): void {
      disk.dirs.add(this.uri);
    }
    list(): unknown[] {
      const prefix = `${this.uri}/`;
      return [...disk.files.keys()]
        .filter((uri) => uri.startsWith(prefix) && !uri.slice(prefix.length).includes("/"))
        .map((uri) => new File(uri));
    }
  }

  class FileHandle {
    offset = 0;
    constructor(private readonly uri: string) {}
    get size(): number {
      return disk.files.get(this.uri)?.length ?? 0;
    }
    writeBytes(bytes: Uint8Array): void {
      const current = disk.files.get(this.uri) ?? new Uint8Array(0);
      disk.files.set(this.uri, concat(current, bytes, this.offset));
      this.offset += bytes.length;
    }
    close(): void {}
  }

  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = joinUri(parts);
    }
    get name(): string {
      return this.uri.split("/").pop() ?? "";
    }
    get exists(): boolean {
      return disk.files.has(this.uri);
    }
    get size(): number | null {
      return disk.files.get(this.uri)?.length ?? null;
    }
    create(): void {
      if (disk.files.has(this.uri)) throw new Error("exists");
      disk.files.set(this.uri, new Uint8Array(0));
    }
    delete(): void {
      disk.files.delete(this.uri);
    }
    write(content: string): void {
      disk.files.set(this.uri, new TextEncoder().encode(content));
    }
    textSync(): string {
      return new TextDecoder().decode(disk.files.get(this.uri) ?? new Uint8Array(0));
    }
    open(): FileHandle {
      if (!disk.files.has(this.uri)) throw new Error("missing");
      return new FileHandle(this.uri);
    }
    move(dest: File): void {
      disk.files.set(dest.uri, disk.files.get(this.uri)!);
      disk.files.delete(this.uri);
      this.uri = dest.uri;
    }
    copy(dest: File): void {
      disk.files.set(dest.uri, new Uint8Array(disk.files.get(this.uri)!));
    }
  }

  return {
    Directory,
    File,
    Paths: {
      get document() {
        return new Directory("file:///docs");
      },
    },
  };
}
