import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { buildDxfExport } from "../src/core/export/dxfExport.js";
import { Path } from "../src/core/geometry/Path.js";
import { importStaticSvg, readStaticDxfFile, StaticDxfImportError } from "../src/core/import/index.js";
import { normalizeStaticPatternRecord } from "../src/core/import/staticPatternStore.js";
import { serializeStaticPatternSvg } from "../src/core/import/staticPatternSvg.js";
import { MAX_STATIC_SVG_BYTES } from "../src/core/import/staticSvg.js";
import bralette from "../src/patterns/bralette_soft/module.js";

const triangle = new Path().moveTo(2, 1).lineTo(17, 1).lineTo(8, 24).close();
const draft = {
  paths: { cut: triangle },
  meta: { unit: "cm" },
  annotations: [
    { type: "grainline", start: { x: 7, y: 3 }, end: { x: 7, y: 10 } },
    { type: "notch", point: { x: 12, y: 1 } },
    { type: "label", point: { x: 8, y: 7 }, text: "KEPT IN ORIGINAL ONLY" },
  ],
};

function fixture(outputUnit = "mm", normalizeOrigin = true) {
  return buildDxfExport(draft, { outputUnit, normalizeOrigin }).data;
}

function importText(source) {
  return readStaticDxfFile(new Blob([source]));
}

test("native DXF imports at its declared scale and keeps screen orientation", async () => {
  for (const [unit, tolerance] of [["mm", 1e-6], ["cm", 1e-6], ["in", 3e-5]]) {
    const source = fixture(unit, false);
    const geometry = await importText(source);
    assert.ok(Math.abs(geometry.bounds.width - 150) <= tolerance);
    assert.ok(Math.abs(geometry.bounds.height - 230) <= tolerance);
    assert.equal(geometry.calibration.millimetersPerUnit, 1);
    assert.equal(geometry.source.sha256, createHash("sha256").update(source).digest("hex"));
    assert.equal(geometry.entities.length, 2);
    const [cut, grain] = geometry.entities;
    assert.equal(cut.id, "dxf-cut-1");
    assert.equal(grain.id, "dxf-grain-2");
    assert.equal(cut.segments.at(-1).type, "Z");
    assert.ok(cut.segments[0].values[1] < cut.segments[2].values[1]);
    assert.doesNotMatch(JSON.stringify(geometry), /KEPT IN ORIGINAL ONLY/);
  }
});

test("DXF from a real module persists as fixed, personal geometry and exports scaled SVG", async () => {
  const source = buildDxfExport(
    bralette.draft(bralette.schema.defaults, bralette.schema.optionDefaults),
    { module: bralette },
  ).data;
  const geometry = await importText(source);
  assert.equal(geometry.source.experimental, true);
  const stored = normalizeStaticPatternRecord({
    id: "static-dxf-test",
    name: "My DXF",
    source: { fileName: "pattern.dxf" },
    geometry,
  });
  assert.equal(stored.status, "personal-unverified");
  assert.equal(stored.geometry.editable, false);
  assert.equal(stored.source.fileName, "pattern.dxf");
  assert.match(serializeStaticPatternSvg(stored.geometry), /width="[0-9.]+mm" height="[0-9.]+mm" data-mm-per-unit="1"/u);
  const toileCopy = serializeStaticPatternSvg(stored.geometry, { experimental: true });
  assert.match(toileCopy, /TOILE ONLY - FIT NOT VERIFIED - NOT FOR PRODUCTION/u);
  assert.equal((await importStaticSvg(toileCopy)).source.experimental, true);
});

test("DXF import rejects incompatible geometry rather than silently dropping it", async () => {
  const source = fixture();
  for (const invalid of [
    source.replace("AC1009", "AC1015"),
    source.replace("70\r\n4\r\n", "70\r\n0\r\n"),
    source.replace("0\r\nVERTEX\r\n", "0\r\nVERTEX\r\n42\r\n0.5\r\n"),
    source.replace(/0\r\nVERTEX\r\n8\r\nCUT\r\n10\r\n[^\r]+\r\n20\r\n[^\r]+\r\n30\r\n0/u, (record) => `${record.slice(0, -1)}1`),
    source.replace("0\r\nLINE\r\n", "0\r\nARC\r\n"),
    source.replace("0\r\nLINE\r\n", "0\r\nLINE\r\n210\r\n1\r\n"),
    source.replace("0\r\nPOLYLINE\r\n8\r\nCUT\r\n", "0\r\nPOLYLINE\r\n8\r\nSEAM\r\n"),
    source.replace("2\r\nBLOCKS\r\n", "2\r\nBLOCKS\r\n0\r\nBLOCK\r\n"),
    source.replace("70\r\n1\r\n10\r\n0", "70\r\n9\r\n10\r\n0"),
    source.replace("0\r\nEOF\r\n", ""),
    source.replace("0\r\nEOF\r\n", "0\r\nENDSEC\r\n0\r\nEOF\r\n"),
    `\uFEFF${source}`,
    "AutoCAD Binary DXF\0",
  ]) {
    assert.notEqual(invalid, source);
    await assert.rejects(importText(invalid), StaticDxfImportError);
  }
});

test("DXF import applies the byte limit before reading and rechecks the actual buffer", async () => {
  let reads = 0;
  await assert.rejects(
    readStaticDxfFile({
      size: MAX_STATIC_SVG_BYTES + 1,
      async arrayBuffer() { reads++; return new ArrayBuffer(0); },
    }),
    { code: "file-too-large" },
  );
  assert.equal(reads, 0);
  await assert.rejects(
    readStaticDxfFile({
      size: 1,
      async arrayBuffer() { return new ArrayBuffer(MAX_STATIC_SVG_BYTES + 1); },
    }),
    { code: "file-too-large" },
  );
});
