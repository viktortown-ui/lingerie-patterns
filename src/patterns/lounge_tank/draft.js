import { Path } from "../../core/geometry/Path.js";
import { Point } from "../../core/geometry/Point.js";
import { offsetPath } from "../../core/geometry/Offset.js";
import { edgeLabel, grainline, label, notch } from "../../core/pattern/annotations.js";
import { validateSchema } from "../../core/validate/validate.js";
import { schema } from "./schema.js";

const text = (ru, en) => ({ ru, en });
const easeByFit = { relaxed: 8, loose: 14, oversized: 22 };
const necklines = {
  crew: { width: 7.5, front: 7, back: 3 },
  round: { width: 8.5, front: 10, back: 3.5 },
  scoop: { width: 9.5, front: 15, back: 5 },
  v: { width: 8.5, front: 16, back: 3.5 },
};

function neckOpening(neckWidth, neckDepth, vNeck) {
  const opening = new Path().moveTo(-neckWidth, 0);
  if (vNeck) {
    opening.lineTo(0, neckDepth).lineTo(neckWidth, 0);
  } else {
    opening
      .curveTo(-neckWidth * 0.88, neckDepth * 0.65, -neckWidth * 0.45, neckDepth, 0, neckDepth)
      .curveTo(neckWidth * 0.45, neckDepth, neckWidth * 0.88, neckDepth * 0.65, neckWidth, 0);
  }
  return opening;
}

function openPathLength(path) {
  const points = path.toPoints(60);
  return points.slice(1).reduce((sum, point, index) => (
    sum + Math.hypot(point.x - points[index].x, point.y - points[index].y)
  ), 0);
}

function makePanel({ chest, hem, length, armhole, neckWidth, neckDepth, shoulderRun, shoulderDrop, curvedHem, vNeck, back, allowance, center }) {
  const opening = neckOpening(neckWidth, neckDepth, vNeck);
  const necklineLength = openPathLength(opening);
  const shoulderX = neckWidth + shoulderRun;
  const hemSideY = length - (curvedHem ? 2 : 0);
  const armholeInset = back ? 0.6 : 1.8;
  const bustSpread = Math.max(0, chest - shoulderX - 10);
  const armholeX = shoulderX - armholeInset + bustSpread * 0.22;
  const armholeHeight = armhole - shoulderDrop;
  const underarmTangent = Math.max(5, armholeHeight * 0.48);
  const shoulderTangentY = shoulderDrop + armholeHeight * 0.45;
  const seam = new Path().moveTo(center - neckWidth, 0);
  for (const segment of opening.segments.slice(1)) {
    const points = segment.points.slice(1).flatMap(({ x, y }) => [center + x, y]);
    if (segment.type === "L") seam.lineTo(...points);
    if (segment.type === "C") seam.curveTo(...points);
  }
  seam
    .lineTo(center + shoulderX, shoulderDrop)
    .curveTo(center + armholeX, shoulderTangentY,
      center + chest - underarmTangent, armhole, center + chest, armhole)
    .lineTo(center + hem, hemSideY);
  if (curvedHem) {
    seam
      .curveTo(center + hem * 0.75, length - 0.5, center + hem * 0.36, length, center, length)
      .curveTo(center - hem * 0.36, length, center - hem * 0.75, length - 0.5, center - hem, hemSideY);
  } else {
    seam.lineTo(center - hem, length);
  }
  seam
    .lineTo(center - chest, armhole)
    .curveTo(center - chest + underarmTangent, armhole,
      center - armholeX, shoulderTangentY, center - shoulderX, shoulderDrop)
    .lineTo(center - neckWidth, 0)
    .close();
  const cut = allowance ? offsetPath(seam, allowance / 10) : seam;
  const name = back ? text("Спинка майки", "Tank back") : text("Перед майки", "Tank front");
  const sideMarkRatio = 0.5;
  return {
    panel: {
      id: back ? "back" : "front",
      name,
      cutQty: text("1 целая деталь", "Cut 1 as a full piece"),
      material: text("Стабильный трикотаж", "Stable jersey"),
      paths: allowance ? { cut, seam } : { cut },
    },
    annotations: [
      grainline(new Point(center, armhole + 2), new Point(center, length - 3)),
      notch(new Point(center + chest + (hem - chest) * sideMarkRatio, armhole + (hemSideY - armhole) * sideMarkRatio), text("Боковой шов", "Side seam")),
      notch(new Point(center - chest - (hem - chest) * sideMarkRatio, armhole + (hemSideY - armhole) * sideMarkRatio), text("Боковой шов", "Side seam")),
      label(new Point(center - chest * 0.48, (length + armhole) / 2), name),
      edgeLabel(new Point(center, neckDepth + 1.1), text("Горловина", "Neckline")),
    ],
    necklineLength,
    sideLength: Math.hypot(hem - chest, hemSideY - armhole),
    shoulderLength: Math.hypot(shoulderRun, shoulderDrop),
  };
}

export function draftLoungeTank(rawMeasurements = {}, rawOptions = {}) {
  const measurements = { ...schema.defaults, ...rawMeasurements };
  const options = { ...schema.optionDefaults, ...rawOptions };
  if (Object.keys(validateSchema(schema, { ...measurements, ...options })).length) {
    throw new Error("Invalid measurements or options for the lounge tank.");
  }
  const girthEase = easeByFit[options.fit];
  const bustCircumference = Number(measurements.bust) + girthEase;
  const hemCircumference = Number(measurements.hemBodyGirth) + girthEase;
  const shoulderLength = Number(measurements.shoulderLength);
  const shoulderSlope = 0.24;
  const shoulderRunRatio = Math.sqrt(1 - shoulderSlope ** 2);
  const neckline = necklines[options.neckline];
  const vNeck = options.neckline === "v";
  const length = Number(measurements.finishedLength);
  const armhole = Number(measurements.armholeDepth) + 2;
  const initialLength = openPathLength(neckOpening(neckline.width, neckline.front, vNeck))
    + openPathLength(neckOpening(neckline.width, neckline.back, false));
  const headGirth = Number(measurements.headGirth);
  // Keep the relative neckline shape while allowing for head passage without
  // relying on the stretch of a particular fabric or the binding.
  const openingScale = (headGirth + 1.5) / initialLength;
  const frontDepth = neckline.front * openingScale;
  const chest = bustCircumference / 4;
  const neckWidth = neckline.width * openingScale;
  // The sleeve-free shoulder tip stays inside the underarm side. Wide necks
  // can shorten the sewn shoulder edge relative to the body measurement.
  const shoulderRun = Math.min(shoulderLength * shoulderRunRatio, chest - neckWidth - 1.2);
  const sewnShoulderLength = shoulderRun / shoulderRunRatio;
  const shoulderDrop = sewnShoulderLength * shoulderSlope;
  const shape = {
    chest,
    hem: hemCircumference / 4,
    length,
    armhole,
    neckWidth,
    shoulderRun,
    shoulderDrop,
    curvedHem: options.hemShape === "curved",
    allowance: Number(options.seamAllowance),
  };
  const halfPanelWidth = Math.max(shape.chest, shape.hem, shape.neckWidth + shoulderRun);
  const front = makePanel({ ...shape, neckDepth: frontDepth, vNeck, back: false, center: halfPanelWidth });
  const back = makePanel({ ...shape, neckDepth: neckline.back * openingScale, vNeck: false, back: true, center: 3 * halfPanelWidth + 7 });
  const panels = [front.panel, back.panel];
  const necklineLengthCm = front.necklineLength + back.necklineLength;
  const sideDifferenceMm = Math.abs(front.sideLength - back.sideLength) * 10;
  const shoulderDifferenceMm = Math.abs(front.shoulderLength - back.shoulderLength) * 10;
  const fabricRows = halfPanelWidth * 4 + shape.allowance / 10 * 4 + 2 <= 140 ? 1 : 2;
  const fabricLength = Math.ceil((length * fabricRows + 8) / 5) * 5;
  return {
    panels,
    paths: Object.fromEntries(panels.flatMap((panel) => Object.entries(panel.paths).map(([role, path]) => [`${panel.id}_${role}`, path]))),
    annotations: [...front.annotations, ...back.annotations],
    meta: {
      unit: schema.unit,
      title: schema.name,
      moduleId: schema.id,
      moduleVersion: "0.1.0",
      fitStatus: "experimental",
      seamAllowanceApplied: shape.allowance > 0,
      seamAllowanceMm: shape.allowance,
      warnings: [
        text("Сначала сметайте пробник. Проверьте, проходит ли голова через обработанную горловину и не зияют ли проймы.", "Baste a toile first. Check head passage through the finished neckline and look for armhole gaping."),
        ...(shoulderLength - sewnShoulderLength > 2.5
          ? [text("Горловина и ширина груди заметно укорачивают плечевой шов майки. Проверьте покрытие плеча на пробнике.", "The neckline and bust width noticeably shorten the tank shoulder seam. Check shoulder coverage on a toile.")]
          : []),
      ],
      checks: [
        { id: "positive-ease", label: text("Прибавка по груди и низу", "Ease at bust and hem"), value: text(`+${girthEase} см`, `+${girthEase} cm`), status: "pass" },
        { id: "matched-sides", label: text("Боковые швы", "Side seams"), value: text(`${sideDifferenceMm.toFixed(1)} мм разницы`, `${sideDifferenceMm.toFixed(1)} mm difference`), status: sideDifferenceMm <= 1 ? "pass" : "warn" },
        { id: "matched-shoulders", label: text("Плечевые швы", "Shoulder seams"), value: text(`${shoulderDifferenceMm.toFixed(1)} мм разницы`, `${shoulderDifferenceMm.toFixed(1)} mm difference`), status: shoulderDifferenceMm <= 1 ? "pass" : "warn" },
        { id: "neckline-length", label: text("Горловина по линии шва", "Neckline seam"), value: text(`${necklineLengthCm.toFixed(1)} см при обхвате головы ${headGirth} см`, `${necklineLengthCm.toFixed(1)} cm for a ${headGirth} cm head`), status: "pass" },
      ],
      materials: [
        { label: text("Трикотаж шириной 140 см", "140 cm wide jersey"), value: text(`около ${fabricLength} см; проверьте раскладку`, `about ${fabricLength} cm; check the cutting layout`) },
        { label: text("Бейка для горловины и пройм", "Neckline and armhole binding"), value: text("Длину горловины и пройм снимите с лекал, коэффициент обтачки подберите на образце ткани.", "Measure the seam lengths on the pattern and test binding tension on a swatch.") },
      ],
      instructions: [
        text("Проверьте масштаб печати. Выкроите по одной полной детали переда и спинки по долевой.", "Check print scale. Cut one full front and one full back with the grain."),
        text("Сметайте плечи и бока, примерьте длину и ширину пройм. Проверьте свободу движения и проход головы.", "Baste shoulders and sides. Check length, armhole width, freedom of movement, and head passage."),
        text("Сшейте плечи, обработайте горловину бейкой, соедините бока, обработайте проймы и низ.", "Sew the shoulders, bind the neckline, close the sides, finish the armholes, and hem."),
      ],
      engineering: { bustCircumferenceCm: bustCircumference, hemCircumferenceCm: hemCircumference, necklineLengthCm, sideDifferenceMm, shoulderDifferenceMm },
    },
  };
}
