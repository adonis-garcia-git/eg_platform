/**
 * Thin Google Drive client interface for continuous folder sync.
 *
 * Two implementations:
 * - GoogleDriveClient (google-client.ts): real Drive v3 REST API via a
 *   service-account JWT. Every network call is timeboxed (20s, one retry).
 * - MockDriveClient (mock.ts): in-memory Drive for tests.
 *
 * The sync engine (engine.ts) only talks to this interface, so the full
 * delta logic is testable without credentials.
 */

export type DriveFileMeta = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  webViewLink: string;
  /** Content hash. Absent for Google-native files (Docs/Sheets/Slides). */
  md5Checksum?: string;
  /** Monotonically increasing per-file revision counter (any change). */
  version?: string;
  size?: number;
  parents?: string[];
  trashed?: boolean;
};

export type DriveChange = {
  fileId: string;
  /** True when the file was permanently deleted or access was revoked. */
  removed: boolean;
  /** Present unless removed. Carries trashed=true for trashed files. */
  file?: DriveFileMeta;
};

export type DriveDelta = {
  changes: DriveChange[];
  newPageToken: string;
};

export type DriveDownload = {
  data: Uint8Array;
  mimeType: string;
  ext: string;
};

export interface DriveClient {
  /** Token capturing "now"; changes after this point come from listChanges. */
  getStartPageToken(): Promise<string>;
  /** All changes since pageToken (all pages), plus the next token to store. */
  listChanges(pageToken: string): Promise<DriveDelta>;
  /** Every non-folder, non-trashed file under folderId, recursively. */
  listFolderRecursive(folderId: string): Promise<DriveFileMeta[]>;
  /** Whether the file sits inside folderId's subtree (walks parent chain). */
  isDescendantOf(file: DriveFileMeta, folderId: string): Promise<boolean>;
  /** File bytes; Google Docs are exported to PDF. */
  downloadFile(file: DriveFileMeta): Promise<DriveDownload>;
}
