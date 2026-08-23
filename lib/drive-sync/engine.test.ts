import { describe, expect, it } from "vitest";
import {
  applySafetyRail,
  collectPlan,
  computeFullDiffPlan,
  contentChanged,
  deriveTitleAndFileName,
  planIsEmpty,
  type DbDocMeta,
} from "./engine";
import { MockDriveClient } from "./mock";
import type { DriveFileMeta } from "./types";

/** Simulates what Convex stores after a plan item is applied. */
function docFromFile(file: DriveFileMeta, documentId: string): DbDocMeta {
  const { title, fileName } = deriveTitleAndFileName(file);
  return {
    documentId,
    driveFileId: file.id,
    title,
    fileName,
    driveModifiedTime: file.modifiedTime,
    driveChecksum: file.md5Checksum,
    driveVersion: file.version,
  };
}

/** Runs a full cycle and applies its plan to the fake DB state. */
async function runCycle(
  client: MockDriveClient,
  folderId: string,
  pageToken: string | undefined,
  dbDocs: DbDocMeta[]
) {
  const collected = await collectPlan(client, folderId, pageToken, dbDocs);
  const { plan } = collected;
  let db = [...dbDocs];
  // removals
  const removedIds = new Set(plan.removals.map((r) => r.documentId));
  db = db.filter((d) => !removedIds.has(d.documentId));
  // adds
  for (const file of plan.adds) {
    db.push(docFromFile(file, `doc-for-${file.id}`));
  }
  // updates + renames + adoptions refresh stored fingerprints
  for (const { doc, file } of [
    ...plan.updates,
    ...plan.renames,
    ...plan.adoptions,
  ]) {
    const idx = db.findIndex((d) => d.documentId === doc.documentId);
    db[idx] = docFromFile(file, doc.documentId);
  }
  return { ...collected, db };
}

describe("initial seed (no delta token)", () => {
  it("adds every supported file in the folder tree and seeds a token", async () => {
    const drive = new MockDriveClient();
    const root = drive.createFolder("EG 1004");
    const sub = drive.createFolder("Labs", root);
    drive.addFile("syllabus.pdf", root);
    drive.addFile("lab1.pdf", sub);
    drive.addFile("notes.txt", sub, { mimeType: "text/plain" });
    drive.addFile("photo.png", root, { mimeType: "image/png" }); // unsupported
    drive.addFile("outside.pdf", drive.createFolder("Other"));

    const { plan, db, newPageToken, usedFullReconcile } = await runCycle(
      drive,
      root,
      undefined,
      []
    );

    expect(usedFullReconcile).toBe(true);
    expect(plan.adds.map((f) => f.name).sort()).toEqual([
      "lab1.pdf",
      "notes.txt",
      "syllabus.pdf",
    ]);
    expect(plan.removals).toHaveLength(0);
    expect(db).toHaveLength(3);
    expect(Number(newPageToken)).toBeGreaterThan(0);
  });

  it("adopts legacy script-ingested docs without re-ingesting them", async () => {
    const drive = new MockDriveClient();
    const root = drive.createFolder("EG 1004");
    const fileId = drive.addFile("syllabus.pdf", root);
    const files = await drive.listFolderRecursive(root);
    const legacyDoc = {
      ...docFromFile(files[0], "legacy-1"),
      driveChecksum: undefined, // one-shot script never stored a checksum
      driveVersion: undefined,
    };

    const plan = computeFullDiffPlan([legacyDoc], files, {
      needsAdoption: () => true,
    });

    expect(plan.adds).toHaveLength(0);
    expect(plan.updates).toHaveLength(0);
    expect(plan.adoptions.map((a) => a.file.id)).toEqual([fileId]);
  });
});

describe("incremental delta", () => {
  async function seeded() {
    const drive = new MockDriveClient();
    const root = drive.createFolder("EG 1004");
    const sub = drive.createFolder("Labs", root);
    const syllabus = drive.addFile("syllabus.pdf", root);
    const lab1 = drive.addFile("lab1.pdf", sub);
    const seed = await runCycle(drive, root, undefined, []);
    return { drive, root, sub, syllabus, lab1, db: seed.db, token: seed.newPageToken };
  }

  it("quiet cycle produces an empty plan", async () => {
    const { drive, root, db, token } = await seeded();
    const cycle = await runCycle(drive, root, token, db);
    expect(planIsEmpty(cycle.plan)).toBe(true);
    expect(cycle.usedFullReconcile).toBe(false);
  });

  it("detects an added file", async () => {
    const { drive, root, db, token } = await seeded();
    drive.addFile("lab2.pdf", root);
    const cycle = await runCycle(drive, root, token, db);
    expect(cycle.plan.adds.map((f) => f.name)).toEqual(["lab2.pdf"]);
    expect(cycle.db).toHaveLength(3);
  });

  it("detects a content edit as an update (checksum change)", async () => {
    const { drive, root, syllabus, db, token } = await seeded();
    drive.updateContent(syllabus, "brand new syllabus text");
    const cycle = await runCycle(drive, root, token, db);
    expect(cycle.plan.updates).toHaveLength(1);
    expect(cycle.plan.updates[0].file.id).toBe(syllabus);
    expect(cycle.plan.renames).toHaveLength(0);
    expect(cycle.plan.adds).toHaveLength(0);
  });

  it("detects a rename as title-only (checksum unchanged)", async () => {
    const { drive, root, syllabus, db, token } = await seeded();
    drive.rename(syllabus, "syllabus-v2.pdf");
    const cycle = await runCycle(drive, root, token, db);
    expect(cycle.plan.renames).toHaveLength(1);
    expect(cycle.plan.renames[0].doc.driveFileId).toBe(syllabus);
    expect(cycle.plan.updates).toHaveLength(0);
  });

  it("detects trashing and permanent deletion as removals", async () => {
    const { drive, root, syllabus, lab1, db, token } = await seeded();
    drive.trash(syllabus);
    drive.remove(lab1);
    const cycle = await runCycle(drive, root, token, db);
    expect(cycle.plan.removals.map((r) => r.driveFileId).sort()).toEqual(
      [syllabus, lab1].sort()
    );
    expect(cycle.db).toHaveLength(0);
  });

  it("treats a move out of the synced folder as a removal (incremental)", async () => {
    const { drive, root, syllabus, db, token } = await seeded();
    const elsewhere = drive.createFolder("Archive"); // outside the tree
    // Absorb the folder-creation change so the move itself is incremental.
    const mid = await runCycle(drive, root, token, db);
    expect(planIsEmpty(mid.plan)).toBe(true);
    drive.move(syllabus, elsewhere);
    const cycle = await runCycle(drive, root, mid.newPageToken, mid.db);
    expect(cycle.usedFullReconcile).toBe(false);
    expect(cycle.plan.removals.map((r) => r.driveFileId)).toEqual([syllabus]);
  });

  it("treats a move into the synced folder as an add", async () => {
    const { drive, root, db, token } = await seeded();
    const outside = drive.createFolder("Inbox");
    const incoming = drive.addFile("handout.pdf", outside);
    const mid = await runCycle(drive, root, token, db);
    expect(planIsEmpty(mid.plan)).toBe(true); // not in scope yet
    drive.move(incoming, root);
    const cycle = await runCycle(drive, root, mid.newPageToken, mid.db);
    expect(cycle.plan.adds.map((f) => f.id)).toEqual([incoming]);
  });

  it("collapses multiple changes to one file into the final state", async () => {
    const { drive, root, syllabus, db, token } = await seeded();
    drive.updateContent(syllabus, "v2");
    drive.updateContent(syllabus, "v3");
    drive.rename(syllabus, "final.pdf");
    const cycle = await runCycle(drive, root, token, db);
    // Content AND name changed → single update carrying the final file.
    expect(cycle.plan.updates).toHaveLength(1);
    expect(cycle.plan.updates[0].file.name).toBe("final.pdf");
    expect(cycle.plan.renames).toHaveLength(0);
  });

  it("ignores changes to unsupported file types", async () => {
    const { drive, root, db, token } = await seeded();
    drive.addFile("diagram.png", root, { mimeType: "image/png" });
    const cycle = await runCycle(drive, root, token, db);
    expect(planIsEmpty(cycle.plan)).toBe(true);
  });

  it("falls back to full reconcile when a folder is trashed, removing its files", async () => {
    const { drive, root, sub, lab1, db, token } = await seeded();
    // Trashing the folder emits NO change entries for its children — the
    // exact case incremental deltas cannot handle.
    drive.trash(sub);
    const cycle = await runCycle(drive, root, token, db);
    expect(cycle.usedFullReconcile).toBe(true);
    expect(cycle.plan.removals.map((r) => r.driveFileId)).toEqual([lab1]);
  });

  it("advances the token so applied changes never replay", async () => {
    const { drive, root, syllabus, db, token } = await seeded();
    drive.updateContent(syllabus, "v2");
    const first = await runCycle(drive, root, token, db);
    expect(first.plan.updates).toHaveLength(1);
    const second = await runCycle(drive, root, first.newPageToken, first.db);
    expect(planIsEmpty(second.plan)).toBe(true);
  });
});

describe("google-docs handling (no checksum)", () => {
  it("uses modifiedTime for change detection and pdf naming", async () => {
    const drive = new MockDriveClient();
    const root = drive.createFolder("EG 1004");
    const gdoc = drive.addFile("Course Overview", root, {
      mimeType: "application/vnd.google-apps.document",
    });
    const seed = await runCycle(drive, root, undefined, []);
    expect(seed.db[0].fileName).toBe("Course Overview.pdf");
    expect(seed.db[0].title).toBe("Course Overview");

    drive.updateContent(gdoc, "new body");
    const cycle = await runCycle(drive, root, seed.newPageToken, seed.db);
    expect(cycle.plan.updates).toHaveLength(1);
  });
});

describe("contentChanged", () => {
  const base: DbDocMeta = {
    documentId: "d1",
    driveFileId: "f1",
    title: "t",
    fileName: "t.pdf",
    driveModifiedTime: "2026-01-01T00:00:00Z",
    driveChecksum: "abc",
    driveVersion: "3",
  };
  const file = (over: Partial<DriveFileMeta>): DriveFileMeta => ({
    id: "f1",
    name: "t.pdf",
    mimeType: "application/pdf",
    modifiedTime: "2026-01-01T00:00:00Z",
    webViewLink: "",
    md5Checksum: "abc",
    version: "3",
    ...over,
  });

  it("prefers checksum over modifiedTime", () => {
    // rename bumps modifiedTime but not the checksum → not a content change
    expect(
      contentChanged(base, file({ modifiedTime: "2026-02-01T00:00:00Z" }))
    ).toBe(false);
    expect(contentChanged(base, file({ md5Checksum: "def" }))).toBe(true);
  });

  it("falls back to modifiedTime when either side lacks a checksum", () => {
    const legacy = { ...base, driveChecksum: undefined };
    expect(
      contentChanged(legacy, file({ modifiedTime: "2026-02-01T00:00:00Z" }))
    ).toBe(true);
    expect(contentChanged(legacy, file({}))).toBe(false);
  });
});

describe("mass-deletion safety rail", () => {
  const docs = (n: number): DbDocMeta[] =>
    Array.from({ length: n }, (_, i) => ({
      documentId: `d${i}`,
      driveFileId: `f${i}`,
      title: `Doc ${i}`,
      fileName: `doc${i}.pdf`,
    }));

  it("holds removals above 40% of the course corpus", () => {
    const plan = { ...computeFullDiffPlan(docs(10), []), adds: [] };
    expect(plan.removals).toHaveLength(10);
    const result = applySafetyRail(plan, 10);
    expect(result.paused).toBe(true);
    expect(result.heldRemovals).toHaveLength(10);
    expect(result.plan.removals).toHaveLength(0);
  });

  it("lets small removal batches through", () => {
    const db = docs(10);
    const stillThere = db.slice(0, 8).map((d) => ({
      id: d.driveFileId,
      name: d.fileName,
      mimeType: "application/pdf",
      modifiedTime: "",
      webViewLink: "",
    }));
    const plan = computeFullDiffPlan(db, stillThere);
    expect(plan.removals).toHaveLength(2); // 20% < 40%
    const result = applySafetyRail(plan, 10);
    expect(result.paused).toBe(false);
    expect(result.plan.removals).toHaveLength(2);
  });

  it("counts manual docs in the denominator", () => {
    // 4 drive docs all removed, but the course also has 8 manual docs:
    // 4/12 = 33% → allowed.
    const plan = { ...computeFullDiffPlan(docs(4), []) };
    const result = applySafetyRail(plan, 12);
    expect(result.paused).toBe(false);
  });

  it("keeps adds and updates when paused", () => {
    const db = docs(10);
    const plan = computeFullDiffPlan(db, [
      {
        id: "brand-new",
        name: "new.pdf",
        mimeType: "application/pdf",
        modifiedTime: "",
        webViewLink: "",
      },
    ]);
    expect(plan.removals).toHaveLength(10);
    expect(plan.adds).toHaveLength(1);
    const result = applySafetyRail(plan, 10);
    expect(result.paused).toBe(true);
    expect(result.plan.adds).toHaveLength(1);
  });
});
