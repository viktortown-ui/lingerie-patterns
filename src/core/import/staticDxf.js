import { DxfParseError, parseAsciiDxf } from "../export/dxfParser.js";
import { EXPERIMENTAL_EXPORT_CODE } from "../export/exportSafety.js";
import { sha256Hex } from "./fileFingerprint.js";
import {
  MAX_STATIC_SVG_BYTES,
  MAX_STATIC_SVG_COORDINATE,
  MAX_STATIC_SVG_ENTITIES,
  MAX_STATIC_SVG_PATH_COMMANDS,
} from "./staticSvg.js";

const MM_PER_DXF_UNIT = new Map([[1, 25.4], [4, 1], [5, 10]]);
const OUTLINE_LAYERS = new Set(["CUT", "SEAM"]);
const LINE_LAYERS = new Set(["SEAM", "GRAIN"]);

export class StaticDxfImportError extends Error {
  constructor(code, message, cause) {
    super(message, { cause });
    this.name = "StaticDxfImportError";
    this.code = code;
    this.line = cause instanceof DxfParseError ? cause.line : null;
  }
}

function fail(code, message, cause) {
  throw new StaticDxfImportError(code, message, cause);
}

function checkSize(byteLength) {
  if (byteLength > MAX_STATIC_SVG_BYTES) {
    fail("file-too-large", "DXF file exceeds the 2 MB limit.");
  }
}

function roundedMm(value, conversion) {
  const mm = value * conversion;
  if (!Number.isFinite(mm) || Math.abs(mm) > MAX_STATIC_SVG_COORDINATE) {
    fail("invalid-geometry", "DXF coordinate is outside the supported millimetre range.");
  }
  return Number(mm.toFixed(6)) || 0;
}

function normalizeDxfGeometry(parsed) {
  const conversion = MM_PER_DXF_UNIT.get(parsed.insUnits);
  const entities = [];
  let commandCount = 0;
  let outlineCount = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  function pointSegment(point, type) {
    const x = roundedMm(point.x, conversion);
    // DXF is Y-up while SVG and the editor canvas are Y-down.
    const y = roundedMm(-point.y, conversion);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    return { type, values: [x, y] };
  }

  if (parsed.entities.length > MAX_STATIC_SVG_ENTITIES) {
    fail("too-complex", "DXF exceeds the supported entity count.");
  }
  for (const entity of parsed.entities) {
    if ((entity.type === "POINT" && entity.layer === "NOTCH")
      || (entity.type === "TEXT" && entity.layer === "TEXT")) continue;
    const isOutline = entity.type === "POLYLINE" && OUTLINE_LAYERS.has(entity.layer);
    const isLine = entity.type === "LINE" && LINE_LAYERS.has(entity.layer);
    if (!isOutline && !isLine) {
      fail("unsupported-dxf", "The DXF contains unsupported entity and layer combinations.");
    }

    const points = isOutline ? entity.vertices : [entity.start, entity.end];
    commandCount += points.length + (isOutline ? 1 : 0);
    if (commandCount > MAX_STATIC_SVG_PATH_COMMANDS) {
      fail("too-complex", "DXF exceeds the supported path command count.");
    }
    const segments = points.map((point, index) => pointSegment(point, index === 0 ? "M" : "L"));
    if (isOutline) {
      if (new Set(segments.map((segment) => segment.values.join(","))).size < 3) {
        fail("invalid-geometry", "DXF contains a contour with fewer than three distinct vertices.");
      }
      if (entity.layer === "CUT") outlineCount += 1;
      segments.push({ type: "Z", values: [] });
    }
    entities.push({ id: `dxf-${entity.layer.toLowerCase()}-${entities.length + 1}`, segments });
  }

  const width = Number((maxX - minX).toFixed(6));
  const height = Number((maxY - minY).toFixed(6));
  if (!outlineCount || !Number.isFinite(width) || !Number.isFinite(height)
    || width < 1e-6 || height < 1e-6 || Math.max(width, height) > MAX_STATIC_SVG_COORDINATE) {
    fail("invalid-geometry", "DXF must contain a closed cut outline with usable physical dimensions.");
  }

  return {
    kind: "lekalo-static-pattern",
    schemaVersion: 1,
    editable: false,
    geometryUnit: "svg-user-unit",
    viewport: { viewBox: { minX, minY, width, height }, preserveAspectRatio: "xMidYMid meet" },
    calibration: {
      status: "declared",
      unit: "mm-per-svg-user-unit",
      millimetersPerUnit: 1,
      millimetersPerUnitX: 1,
      millimetersPerUnitY: 1,
      requiresCalibration: false,
    },
    bounds: { minX, minY, maxX, maxY, width, height },
    statistics: { entityCount: entities.length, pathCommandCount: commandCount },
    entities,
  };
}

/** Reads the bounded, planar ASCII DXF R12 subset written by LEKALO. */
export async function readStaticDxfFile(file) {
  if (!file || typeof file.arrayBuffer !== "function" || !Number.isSafeInteger(file.size) || file.size < 0) {
    fail("read-failed", "A valid local DXF file is required.");
  }
  checkSize(file.size);
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch (cause) {
    fail("read-failed", "The selected DXF could not be read.", cause);
  }
  checkSize(bytes.byteLength);
  const source = new TextDecoder().decode(bytes);
  if (!/^[\t\r\n\x20-\x7e]*$/u.test(source) || source.length !== bytes.byteLength) {
    fail("unsupported-dxf", "Only plain ASCII DXF files are supported.");
  }
  let parsed;
  try {
    parsed = parseAsciiDxf(source, { forStaticImport: true });
  } catch (cause) {
    if (!(cause instanceof DxfParseError)) throw cause;
    fail("invalid-dxf", "DXF does not match the supported 2D LEKALO R12 geometry format.", cause);
  }
  if (parsed.version !== "AC1009") {
    fail("unsupported-dxf", "Only DXF R12 (AC1009) is supported.");
  }
  const geometry = normalizeDxfGeometry(parsed);
  const digest = await sha256Hex(bytes);
  if (digest === null) fail("hash-unavailable", "SHA-256 is not available in this runtime.");
  const experimental = parsed.comments.includes(`EXPORT_WARNING_CODE=${EXPERIMENTAL_EXPORT_CODE}`)
    || parsed.entities.some((entity) => entity.xdata.includes(`EXPORT_WARNING_CODE=${EXPERIMENTAL_EXPORT_CODE}`));
  return {
    ...geometry,
    source: {
      mediaType: "application/dxf",
      byteLength: bytes.byteLength,
      sha256: digest,
      hash: { algorithm: "SHA-256", value: digest },
      experimental,
    },
  };
}
