import assert from "node:assert/strict";
import test from "node:test";

import tank from "../src/patterns/lounge_tank/module.js";
import skirt from "../src/patterns/elastic_skirt/module.js";
import { buildDxfExport } from "../src/core/export/dxfExport.js";
import { pdfExport } from "../src/core/export/pdfExport.js";
import { svgExport } from "../src/core/export/svgExport.js";
import { validateSchema } from "../src/core/validate/validate.js";

const EPSILON = 1e-6;
const near = (a, b) => Math.abs(a - b) < EPSILON;
const samePoint = (a, b) => near(a.x, b.x) && near(a.y, b.y);
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const pathSignature = (draft) => Object.values(draft.paths).map((path) => path.toSVGPath()).join("|");

function optionCombinations(schema) {
  return schema.options.reduce((combinations, option) => (
    combinations.flatMap((combination) => option.choices.map(({ value }) => ({ ...combination, [option.key]: value })))
  ), [{}]);
}

function assertUsableContour(path, context) {
  assert.equal(path.segments.at(-1)?.type, "Z", context);
  const points = path.toPoints(24)
    .filter((point, index, list) => index === 0 || !samePoint(point, list[index - 1]));
  if (samePoint(points[0], points.at(-1))) points.pop();
  assert.ok(points.length >= 4, context);
  assert.ok(points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)), context);
  const bounds = path.bounds();
  assert.ok(bounds.maxX > bounds.minX && bounds.maxY > bounds.minY, context);

  for (let first = 0; first < points.length - 2; first += 1) {
    const a = points[first];
    const b = points[first + 1];
    for (let second = first + 2; second < points.length; second += 1) {
      if (first === 0 && second === points.length - 1) continue;
      const c = points[second];
      const d = points[(second + 1) % points.length];
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x)
        || Math.max(c.x, d.x) < Math.min(a.x, b.x)
        || Math.max(a.y, b.y) < Math.min(c.y, d.y)
        || Math.max(c.y, d.y) < Math.min(a.y, b.y)) continue;
      const intersects = cross(a, b, c) * cross(a, b, d) < -EPSILON
        && cross(c, d, a) * cross(c, d, b) < -EPSILON;
      assert.ok(!intersects, `${context}: contour crosses at ${first}/${second}`);
    }
  }
}

function assertExportable(module, draft) {
  assert.equal(draft.meta.moduleId, module.id);
  assert.equal(draft.meta.moduleVersion, module.version);
  assert.equal(draft.meta.fitStatus, module.status);
  for (const [key, path] of Object.entries(draft.paths)) {
    assertUsableContour(path, `${module.id}: ${key}`);
  }
  assert.match(svgExport(draft, [], { mode: "export" }), /data-role="cut"/);
  assert.ok(pdfExport(draft, { paperSize: "A0" }).data.size > 1000);
  assert.equal(buildDxfExport(draft, { outputUnit: "mm" }).report.internalParserRoundTrip, true);
}

function boundaryMeasurements(schema, edge) {
  return Object.fromEntries(schema.fields.map((field) => [field.key, field[edge]]));
}

for (const module of [tank, skirt]) {
  test(`${module.id} covers measurement boundaries and all three export formats`, () => {
    const { schema } = module;
    for (const measurements of [boundaryMeasurements(schema, "min"), schema.defaults, boundaryMeasurements(schema, "max")]) {
      assert.deepEqual(validateSchema(schema, { ...measurements, ...schema.optionDefaults }), {});
      assertExportable(module, module.draft(measurements, schema.optionDefaults));
    }
  });
}

test("all 120 lounge tank combinations draft usable contours and fit the measured opening", () => {
  for (const options of optionCombinations(tank.schema)) {
    const draft = tank.draft(tank.schema.defaults, options);
    for (const [key, path] of Object.entries(draft.paths)) {
      assertUsableContour(path, `tank ${key} ${JSON.stringify(options)}`);
    }
    const { sideDifferenceMm, shoulderDifferenceMm, necklineLengthCm } = draft.meta.engineering;
    assert.equal(sideDifferenceMm, 0);
    assert.equal(shoulderDifferenceMm, 0);
    assert.ok(near(necklineLengthCm, tank.schema.defaults.headGirth + 1.5));
  }
});

test("the lounge tank accepts shallow armholes with broad shoulders or a large bust", () => {
  const narrow = { bust: 68, hemBodyGirth: 58, shoulderLength: 18, armholeDepth: 15, headGirth: 68, finishedLength: 37 };
  const broad = { bust: 160, hemBodyGirth: 58, shoulderLength: 8, armholeDepth: 15, headGirth: 48, finishedLength: 95 };
  const options = { hemShape: "curved", seamAllowance: 15 };
  const narrowTank = tank.draft(narrow, { ...options, neckline: "crew", fit: "relaxed" });
  assert.ok(narrowTank.meta.warnings.some(({ en }) => en.includes("shorten the tank shoulder seam")));
  assertExportable(tank, narrowTank);
  assertExportable(tank, tank.draft(broad, { ...options, neckline: "v" }));
});

test("lounge tank measurements and neckline/style options change actual cut geometry", () => {
  const { schema } = tank;
  const signature = pathSignature(tank.draft());
  for (const field of schema.fields) {
    assert.notEqual(pathSignature(tank.draft({ ...schema.defaults, [field.key]: schema.defaults[field.key] + 1 })), signature, field.key);
  }
  for (const option of schema.options) {
    for (const { value } of option.choices) {
      if (value === option.default) continue;
      assert.notEqual(pathSignature(tank.draft(schema.defaults, { [option.key]: value })), signature, option.key);
    }
  }
  const shortLength = { ...schema.defaults, armholeDepth: 32, finishedLength: 40 };
  assert.ok(validateSchema(schema, { ...shortLength, ...schema.optionDefaults }).finishedLength?.length);
  assert.throws(() => tank.draft(shortLength), /invalid measurements/i);
  const vNeck = tank.draft(schema.defaults, { neckline: "v" }).panels[0].paths.seam;
  assert.deepEqual(vNeck.segments.slice(0, 3).map((segment) => segment.type), ["M", "L", "L"]);
});

test("gathered skirt keeps hip clearance and splits even the largest panel width", () => {
  for (const options of optionCombinations(skirt.schema)) {
    const measurements = boundaryMeasurements(skirt.schema, "max");
    const { meta, panels } = skirt.draft(measurements, options);
    const geometry = meta.engineering;
    assert.ok(geometry.fabricGirthCm > measurements.hip);
    assert.ok(geometry.cutWidthCm <= options.fabricWidth);
    assert.ok(near(geometry.seamWidthCm * geometry.panelCount, geometry.fabricGirthCm));
    assert.ok(near(geometry.cutLengthCm, measurements.finishedLength + options.hemDepth + geometry.casingDepthCm + 1));
    assert.match(panels[0].cutQty.en, new RegExp(String(geometry.panelCount)));
  }
  const wide = skirt.draft({ hip: 185 }, { fullness: "full", fabricWidth: 110 });
  assert.equal(wide.meta.engineering.panelCount, 4);
  assert.equal(skirt.draft().meta.engineering.panelCount, 2);
  assert.equal(skirt.draft({ finishedLength: 80 }).meta.engineering.finishedLengthCm, 80);
  assert.ok(skirt.draft({ waist: 84 }).meta.engineering.suggestedElasticCutCm > skirt.draft().meta.engineering.suggestedElasticCutCm);
});
