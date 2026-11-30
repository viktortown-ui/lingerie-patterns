import { Path } from "../../core/geometry/Path.js";
import { Point } from "../../core/geometry/Point.js";
import { edgeLabel, foldline, grainline, label } from "../../core/pattern/annotations.js";
import { validateSchema } from "../../core/validate/validate.js";
import { schema } from "./schema.js";

const text = (ru, en) => ({ ru, en });
const fullnessFactors = { light: 1.25, classic: 1.55, full: 1.90 };

function rectangle(left, top, right, bottom) {
  return new Path().moveTo(left, top).lineTo(right, top)
    .lineTo(right, bottom).lineTo(left, bottom).close();
}

export function draftElasticSkirt(rawMeasurements = {}, rawOptions = {}) {
  const measurements = { ...schema.defaults, ...rawMeasurements };
  const options = { ...schema.optionDefaults, ...rawOptions };
  if (Object.keys(validateSchema(schema, { ...measurements, ...options })).length) {
    throw new Error("Invalid measurements or options for the elastic-waist skirt.");
  }
  const waist = Number(measurements.waist);
  const hip = Number(measurements.hip);
  const length = Number(measurements.finishedLength);
  const fabricWidth = Number(options.fabricWidth);
  const allowance = Number(options.seamAllowance) / 10;
  const elasticWidth = Number(options.elasticWidth);
  const hemDepth = Number(options.hemDepth);
  const casingDepth = elasticWidth + 0.4;
  const casingTurnIn = 1;
  const fabricGirth = Math.max(waist, hip) * fullnessFactors[options.fullness];
  const panelCount = fabricGirth / 2 + allowance * 2 <= fabricWidth ? 2 : 4;
  const seamWidth = fabricGirth / panelCount;
  const cutWidth = seamWidth + allowance * 2;
  const topFoldY = casingDepth + casingTurnIn;
  const hemFoldY = topFoldY + length;
  const cutLength = hemFoldY + hemDepth;
  const panel = {
    id: "skirt_panel",
    name: text("Полотнище юбки", "Skirt panel"),
    cutQty: text(`${panelCount} одинаковых`, `Cut ${panelCount} identical`),
    material: text("Лёгкая или средняя ткань", "Light- or medium-weight fabric"),
    paths: {
      cut: rectangle(0, 0, cutWidth, cutLength),
      seam: rectangle(allowance, topFoldY, cutWidth - allowance, hemFoldY),
    },
  };
  const panelsPerRow = Math.max(1, Math.floor(fabricWidth / cutWidth));
  const fabricLength = Math.ceil((Math.ceil(panelCount / panelsPerRow) * cutLength + 10) / 5) * 5;
  const passageEase = fabricGirth - Math.max(hip, waist);
  const suggestedElasticCut = Math.round((waist * 0.94 + 2) * 10) / 10;
  return {
    panels: [panel],
    paths: { skirt_panel_cut: panel.paths.cut, skirt_panel_seam: panel.paths.seam },
    annotations: [
      foldline(new Point(allowance, casingTurnIn), new Point(cutWidth - allowance, casingTurnIn), text("Подворот края кулиски", "Casing edge turn-in")),
      foldline(new Point(allowance, topFoldY), new Point(cutWidth - allowance, topFoldY), text("Сгиб кулиски", "Casing fold")),
      foldline(new Point(allowance, hemFoldY), new Point(cutWidth - allowance, hemFoldY), text("Сгиб подгибки", "Hem fold")),
      grainline(new Point(cutWidth * 0.52, topFoldY + 9), new Point(cutWidth * 0.52, hemFoldY - 5)),
      label(new Point(cutWidth * 0.22, topFoldY + length * 0.45), text(`КРОИТЬ ${panelCount}`, `CUT ${panelCount}`)),
      edgeLabel(new Point(cutWidth * 0.24, topFoldY + 1.5), text("Кулиска резинки", "Elastic casing")),
    ],
    meta: {
      unit: schema.unit,
      title: schema.name,
      moduleId: schema.id,
      moduleVersion: "0.1.0",
      fitStatus: "ready-for-toile",
      seamAllowanceApplied: true,
      seamAllowanceMm: allowance * 10,
      edgeAllowancesMm: { side: allowance * 10, hem: hemDepth * 10, casing: topFoldY * 10 },
      warnings: [
        text("Лекало учитывает проход ткани через бёдра. Отдельно убедитесь, что выбранная резинка комфортно растягивается до мерки бёдер.", "The fabric clears the hips. Check separately that your elastic stretches comfortably to the measured hip girth."),
        ...(length >= 80 && fabricGirth < 120 ? [text("Для длинной узкой юбки проверьте шаг. Если тесно, выберите более пышную сборку.", "Check stride for a long narrow skirt. If movement is restricted, choose greater fullness.")] : []),
      ],
      checks: [
        { id: "hip-ease", label: text("Запас для надевания", "Pull-on ease"), value: text(`+${passageEase.toFixed(1)} см`, `+${passageEase.toFixed(1)} cm`), status: "pass" },
        { id: "fabric-width", label: text("Полотнище входит в ширину ткани", "Panel fits usable fabric width"), value: text(`${cutWidth.toFixed(1)} из ${fabricWidth} см`, `${cutWidth.toFixed(1)} of ${fabricWidth} cm`), status: cutWidth <= fabricWidth ? "pass" : "warn" },
        { id: "elastic-fit", label: text("Натяжение резинки", "Elastic tension"), value: text("проверить на примерке", "check at fitting"), status: "warn" },
      ],
      materials: [
        { label: text(`Ткань шириной ${fabricWidth} см`, `${fabricWidth} cm wide fabric`), value: text(`около ${fabricLength} см с запасом; ${panelCount} полотнища`, `about ${fabricLength} cm including spare; ${panelCount} panels`) },
        { label: text(`Резинка ${elasticWidth} см`, `${elasticWidth} cm elastic`), value: text(`начните с ${suggestedElasticCut} см с нахлёстом 2 см; уточните на примерке`, `start with ${suggestedElasticCut} cm including 2 cm overlap; confirm at fitting`) },
      ],
      instructions: [
        text(`Проверьте масштаб печати. Выкроите ${panelCount} одинаковых полотнища по долевой.`, `Check print scale. Cut ${panelCount} identical panels on grain.`),
        text("Соедините полотнища по боковым срезам в кольцо и обработайте припуски.", "Join the panel sides into a loop and finish the seam allowances."),
        text("Подверните верхний срез на 1 см, затем согните по линии кулиски. Проложите строчку и оставьте отверстие для резинки.", "Turn under the top edge by 1 cm, then fold on the casing line. Stitch and leave an opening for inserting elastic."),
        text("Вставьте резинку. Проверьте натяжение на талии, проход через бёдра и свободу шага. Соедините концы внахлёст и закройте отверстие.", "Insert elastic and check waist tension, hip clearance, and stride. Overlap the ends and close the opening."),
        text("Обработайте срез низа и подогните юбку по отмеченной линии.", "Finish the raw lower edge and fold the hem along the marked line."),
      ],
      engineering: { panelCount, cutWidthCm: cutWidth, cutLengthCm: cutLength, seamWidthCm: seamWidth, fabricGirthCm: fabricGirth, casingDepthCm: casingDepth, finishedLengthCm: length, suggestedElasticCutCm: suggestedElasticCut },
    },
  };
}
