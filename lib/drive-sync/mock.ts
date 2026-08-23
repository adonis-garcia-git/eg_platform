/**
 * In-memory Drive for testing the sync engine without credentials. Mimics
 * the observable semantics of the real Changes API:
 * - every mutation appends one change entry for the touched file only
 *   (trashing a folder does NOT emit changes for descendants — the exact
 *   gotcha that forces the full-reconcile fallback),
 * - page tokens are indices into the change log,
 * - removals arrive as {removed: true} with no file payload,
 * - trashed files arrive as a normal change with file.trashed = true.
 */

import type {
  DriveChange,
  DriveClient,
  DriveDelta,
  DriveDownload,
  DriveFileMeta,
} from "./types";
import { FOLDER_MIME, GDOC_MIME } from "./engine";

type MockNode = DriveFileMeta & {
  parents: string[];
  data?: Uint8Array;
  gone?: boolean; // permanently deleted
};

let counter = 0;

export class MockDriveClient implements DriveClient {
  private nodes = new Map<string, MockNode>();
  private changeLog: DriveChange[] = [];

  // ── DriveClient implementation ──────────────────────────────

  async getStartPageToken(): Promise<string> {
    return String(this.changeLog.length + 1);
  }

  async listChanges(pageToken: string): Promise<DriveDelta> {
    const from = Number(pageToken) - 1;
    if (!Number.isInteger(from) || from < 0) {
      throw new Error(`Invalid page token: ${pageToken}`);
    }
    return {
      changes: this.changeLog.slice(from).map((c) => ({ ...c })),
      newPageToken: String(this.changeLog.length + 1),
    };
  }

  async listFolderRecursive(folderId: string): Promise<DriveFileMeta[]> {
    const out: DriveFileMeta[] = [];
    const queue = [folderId];
    while (queue.length) {
      const current = queue.shift()!;
      for (const node of this.nodes.values()) {
        if (node.gone || node.trashed) continue;
        if (!node.parents.includes(current)) continue;
        if (node.mimeType === FOLDER_MIME) {
          queue.push(node.id);
        } else {
          out.push(this.toMeta(node));
        }
      }
    }
    return out;
  }

  async isDescendantOf(
    file: DriveFileMeta,
    folderId: string
  ): Promise<boolean> {
    const queue = [...(file.parents ?? [])];
    const seen = new Set<string>();
    while (queue.length) {
      const parentId = queue.shift()!;
      if (parentId === folderId) return true;
      if (seen.has(parentId)) continue;
      seen.add(parentId);
      const parent = this.nodes.get(parentId);
      if (parent && !parent.gone) queue.push(...parent.parents);
    }
    return false;
  }

  async downloadFile(file: DriveFileMeta): Promise<DriveDownload> {
    const node = this.nodes.get(file.id);
    if (!node || node.gone) throw new Error(`Mock file not found: ${file.id}`);
    if (node.mimeType === GDOC_MIME) {
      return {
        data: node.data ?? new Uint8Array(),
        mimeType: "application/pdf",
        ext: "pdf",
      };
    }
    const dot = node.name.lastIndexOf(".");
    return {
      data: node.data ?? new Uint8Array(),
      mimeType: node.mimeType,
      ext: dot >= 0 ? node.name.slice(dot + 1) : "bin",
    };
  }

  // ── Test harness helpers ────────────────────────────────────

  createFolder(name: string, parentId?: string): string {
    const id = `folder-${++counter}`;
    this.nodes.set(id, {
      id,
      name,
      mimeType: FOLDER_MIME,
      modifiedTime: this.now(),
      webViewLink: `https://drive.example/folder/${id}`,
      parents: parentId ? [parentId] : [],
    });
    this.logChange(id);
    return id;
  }

  addFile(
    name: string,
    parentId: string,
    opts: {
      mimeType?: string;
      content?: string;
      checksum?: string;
    } = {}
  ): string {
    const id = `file-${++counter}`;
    const content = opts.content ?? `content of ${name}`;
    this.nodes.set(id, {
      id,
      name,
      mimeType: opts.mimeType ?? "application/pdf",
      modifiedTime: this.now(),
      webViewLink: `https://drive.example/file/${id}`,
      md5Checksum:
        opts.mimeType === GDOC_MIME
          ? undefined
          : (opts.checksum ?? `md5-${id}-v1`),
      version: "1",
      parents: [parentId],
      data: new TextEncoder().encode(content),
    });
    this.logChange(id);
    return id;
  }

  updateContent(id: string, content: string): void {
    const node = this.mustGet(id);
    node.data = new TextEncoder().encode(content);
    if (node.md5Checksum) node.md5Checksum = `md5-${id}-${content.length}-${++counter}`;
    this.touch(node);
  }

  rename(id: string, newName: string): void {
    const node = this.mustGet(id);
    node.name = newName;
    this.touch(node);
  }

  move(id: string, newParentId: string): void {
    const node = this.mustGet(id);
    node.parents = [newParentId];
    this.touch(node);
  }

  trash(id: string): void {
    const node = this.mustGet(id);
    node.trashed = true;
    this.touch(node);
  }

  /** Permanent deletion — the change carries removed=true and no file. */
  remove(id: string): void {
    const node = this.mustGet(id);
    node.gone = true;
    this.changeLog.push({ fileId: id, removed: true });
  }

  // ── Internals ───────────────────────────────────────────────

  private mustGet(id: string): MockNode {
    const node = this.nodes.get(id);
    if (!node || node.gone) throw new Error(`Mock file not found: ${id}`);
    return node;
  }

  private touch(node: MockNode) {
    node.modifiedTime = this.now();
    node.version = String(Number(node.version ?? "0") + 1);
    this.logChange(node.id);
  }

  private logChange(id: string) {
    const node = this.nodes.get(id)!;
    this.changeLog.push({
      fileId: id,
      removed: false,
      file: this.toMeta(node),
    });
  }

  private toMeta(node: MockNode): DriveFileMeta {
    return {
      id: node.id,
      name: node.name,
      mimeType: node.mimeType,
      modifiedTime: node.modifiedTime,
      webViewLink: node.webViewLink,
      md5Checksum: node.md5Checksum,
      version: node.version,
      parents: [...node.parents],
      trashed: node.trashed,
    };
  }

  private now(): string {
    return new Date(1_700_000_000_000 + ++counter * 1000).toISOString();
  }
}
