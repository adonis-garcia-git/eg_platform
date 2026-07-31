/**
 * Real Drive v3 client for continuous sync, used from the Convex "use node"
 * sync action. Authenticates as a GCP service account by signing an RS256
 * JWT with node:crypto (no googleapis dependency on the Convex side — the
 * bundle stays small and every call goes through timeboxedFetch).
 *
 * Credential: the raw service-account JSON, provided via the
 * GOOGLE_SERVICE_ACCOUNT_JSON env var on the Convex deployment
 * (`npx convex env set GOOGLE_SERVICE_ACCOUNT_JSON "$(cat drive-sa.json)"`).
 */

import { createSign } from "node:crypto";
import type {
  DriveChange,
  DriveClient,
  DriveDelta,
  DriveDownload,
  DriveFileMeta,
} from "./types";
import { GDOC_MIME } from "./engine";
import { timeboxedArrayBuffer, timeboxedFetch } from "./timebox";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/drive.readonly";

const FILE_FIELDS =
  "id, name, mimeType, modifiedTime, webViewLink, md5Checksum, version, size, parents, trashed";

export type ServiceAccountCredentials = {
  client_email: string;
  private_key: string;
};

export function parseServiceAccountJson(raw: string): ServiceAccountCredentials {
  const parsed = JSON.parse(raw) as Partial<ServiceAccountCredentials>;
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error(
      "GOOGLE_SERVICE_ACCOUNT_JSON is missing client_email or private_key"
    );
  }
  return { client_email: parsed.client_email, private_key: parsed.private_key };
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

type RawFile = {
  id?: string;
  name?: string;
  mimeType?: string;
  modifiedTime?: string;
  webViewLink?: string;
  md5Checksum?: string;
  version?: string;
  size?: string;
  parents?: string[];
  trashed?: boolean;
};

function toMeta(f: RawFile): DriveFileMeta | null {
  if (!f.id || !f.name || !f.mimeType) return null;
  return {
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    modifiedTime: f.modifiedTime ?? "",
    webViewLink: f.webViewLink ?? "",
    md5Checksum: f.md5Checksum,
    version: f.version,
    size: f.size ? Number(f.size) : undefined,
    parents: f.parents,
    trashed: f.trashed,
  };
}

export class GoogleDriveClient implements DriveClient {
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;
  /** fileId → parents, cached per client instance (one sync cycle). */
  private parentCache = new Map<string, string[]>();

  constructor(private credentials: ServiceAccountCredentials) {}

  // ── Auth ────────────────────────────────────────────────────

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && Date.now() < this.tokenExpiresAt - 60_000) {
      return this.accessToken;
    }
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = base64url(
      JSON.stringify({
        iss: this.credentials.client_email,
        scope: SCOPE,
        aud: TOKEN_URL,
        iat: now,
        exp: now + 3600,
      })
    );
    const signer = createSign("RSA-SHA256");
    signer.update(`${header}.${claims}`);
    const signature = base64url(signer.sign(this.credentials.private_key));
    const assertion = `${header}.${claims}.${signature}`;

    const res = await timeboxedFetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }).toString(),
    });
    if (!res.ok) {
      throw new Error(
        `Drive auth failed (${res.status}): ${(await res.text()).slice(0, 300)}`
      );
    }
    const json = (await res.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.accessToken = json.access_token;
    this.tokenExpiresAt = Date.now() + json.expires_in * 1000;
    return this.accessToken;
  }

  private async driveGet(
    path: string,
    params: Record<string, string>
  ): Promise<Response> {
    const token = await this.getAccessToken();
    const url = new URL(`${DRIVE_API}${path}`);
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
    const res = await timeboxedFetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error(
        `Drive API ${path} failed (${res.status}): ${(await res.text()).slice(0, 300)}`
      );
    }
    return res;
  }

  // ── DriveClient implementation ──────────────────────────────

  async getStartPageToken(): Promise<string> {
    const res = await this.driveGet("/changes/startPageToken", {
      supportsAllDrives: "true",
    });
    const json = (await res.json()) as { startPageToken: string };
    return json.startPageToken;
  }

  async listChanges(pageToken: string): Promise<DriveDelta> {
    const changes: DriveChange[] = [];
    let token = pageToken;
    for (;;) {
      const res = await this.driveGet("/changes", {
        pageToken: token,
        pageSize: "1000",
        includeItemsFromAllDrives: "true",
        supportsAllDrives: "true",
        includeRemoved: "true",
        fields: `nextPageToken, newStartPageToken, changes(fileId, removed, file(${FILE_FIELDS}))`,
      });
      const json = (await res.json()) as {
        nextPageToken?: string;
        newStartPageToken?: string;
        changes?: Array<{ fileId?: string; removed?: boolean; file?: RawFile }>;
      };
      for (const c of json.changes ?? []) {
        if (!c.fileId) continue;
        changes.push({
          fileId: c.fileId,
          removed: c.removed ?? false,
          file: c.file ? (toMeta(c.file) ?? undefined) : undefined,
        });
      }
      if (json.nextPageToken) {
        token = json.nextPageToken;
      } else {
        return { changes, newPageToken: json.newStartPageToken ?? token };
      }
    }
  }

  async listFolderRecursive(folderId: string): Promise<DriveFileMeta[]> {
    const out: DriveFileMeta[] = [];
    const queue = [folderId];
    while (queue.length) {
      const current = queue.shift()!;
      let pageToken: string | undefined;
      do {
        const res = await this.driveGet("/files", {
          q: `'${current}' in parents and trashed = false`,
          pageSize: "1000",
          supportsAllDrives: "true",
          includeItemsFromAllDrives: "true",
          fields: `nextPageToken, files(${FILE_FIELDS})`,
          ...(pageToken ? { pageToken } : {}),
        });
        const json = (await res.json()) as {
          nextPageToken?: string;
          files?: RawFile[];
        };
        for (const raw of json.files ?? []) {
          const meta = toMeta(raw);
          if (!meta) continue;
          if (meta.mimeType === "application/vnd.google-apps.folder") {
            queue.push(meta.id);
          } else {
            out.push(meta);
          }
        }
        pageToken = json.nextPageToken;
      } while (pageToken);
    }
    return out;
  }

  async isDescendantOf(
    file: DriveFileMeta,
    folderId: string
  ): Promise<boolean> {
    const queue = [...(file.parents ?? [])];
    const seen = new Set<string>();
    let hops = 0;
    while (queue.length && hops < 64) {
      const parentId = queue.shift()!;
      if (parentId === folderId) return true;
      if (seen.has(parentId)) continue;
      seen.add(parentId);
      hops++;
      queue.push(...(await this.getParents(parentId)));
    }
    return false;
  }

  private async getParents(fileId: string): Promise<string[]> {
    const cached = this.parentCache.get(fileId);
    if (cached) return cached;
    try {
      const res = await this.driveGet(`/files/${fileId}`, {
        supportsAllDrives: "true",
        fields: "id, parents",
      });
      const json = (await res.json()) as { parents?: string[] };
      const parents = json.parents ?? [];
      this.parentCache.set(fileId, parents);
      return parents;
    } catch {
      // Ancestor not accessible (shared-drive root, revoked) → chain ends.
      this.parentCache.set(fileId, []);
      return [];
    }
  }

  async downloadFile(file: DriveFileMeta): Promise<DriveDownload> {
    if (file.mimeType === GDOC_MIME) {
      const res = await this.driveGet(`/files/${file.id}/export`, {
        mimeType: "application/pdf",
      });
      return {
        data: new Uint8Array(await timeboxedArrayBuffer(res)),
        mimeType: "application/pdf",
        ext: "pdf",
      };
    }
    const res = await this.driveGet(`/files/${file.id}`, {
      alt: "media",
      supportsAllDrives: "true",
    });
    const dot = file.name.lastIndexOf(".");
    return {
      data: new Uint8Array(await timeboxedArrayBuffer(res)),
      mimeType: file.mimeType,
      ext: dot >= 0 ? file.name.slice(dot + 1) : "bin",
    };
  }
}
