import { APP_VERSION } from "../app/version.js";
import { modules } from "../../patterns/index.js";
import { BUILT_IN_UNDERWEAR_TEMPLATES } from "./builtInUnderwearTemplates.js";
import { assertTemplate, TEMPLATE_FORMAT_VERSION, TEMPLATE_KIND } from "./templateModel.js";

const styles = [
  ["panties_basic", "low-rise", "Низкие слипы", "Low-rise briefs", "Низкая талия и закрытая линия ноги.", "A low waist and low-cut leg.", { riseLevel: "low", legRise: "low", backCoverage: "full" }],
  ["panties_basic", "high-cut", "Высокие слипы", "High-cut briefs", "Высокая посадка и высокий вырез ноги.", "High rise with a high leg opening.", { riseLevel: "high", legRise: "high", backCoverage: "classic" }],
  ["panties_basic", "low-cheeky", "Низкие cheeky", "Low-rise cheeky", "Низкая посадка и открытая спинка.", "Low rise with cheeky back coverage.", { riseLevel: "low", legRise: "classic", backCoverage: "cheeky" }],
  ["panties_thong_basic", "high-thong", "Высокие стринги", "High-rise thong", "Высокая посадка и узкая спинка 2 см.", "High rise with a narrow 2 cm back.", { riseLevel: "high", legRise: "high", thongShape: "thong", thongWidthCm: 2 }],
  ["panties_thong_basic", "low-tanga", "Низкая танга", "Low-rise tanga", "Низкая посадка и спинка 3,5 см.", "Low rise with a 3.5 cm back.", { riseLevel: "low", legRise: "classic", thongShape: "tanga", thongWidthCm: 3.5 }],
  ["bralette_soft", "light", "Бралетт с низкой чашкой", "Low-coverage bralette", "Низкая чашка, узкие бретели и пояс 4 см. Для макета.", "Low coverage, narrow straps and a 4 cm band. Toile only.", { cupCoverage: "low", strapWidthCm: 1, bandHeightCm: 4 }],
  ["bralette_soft", "full", "Закрытый бралетт", "Full-coverage bralette", "Закрытая чашка с подкладкой и широкий пояс. Для макета.", "Lined full cup and wide underband. Toile only.", { cupCoverage: "full", bandHeightCm: 8, strapWidthCm: 2, cupLining: true }],
  ["bralette_soft", "hook-back", "Бралетт на крючках", "Hook-back bralette", "Чашка среднего покрытия и застёжка на спинке. Для макета.", "Medium coverage with back hooks. Toile only.", { cupCoverage: "medium", closure: "hooks" }],
  ["crop_top_basic", "crew", "Кроп-топ под горло", "Crew-neck crop top", "Закрытая горловина и притачной пояс. Для макета.", "Crew neck and a hem band. Toile only.", { neckline: "crew", hemFinish: "band" }],
  ["crop_top_basic", "scoop", "Короткий топ с вырезом", "Short scoop-neck top", "Глубокая горловина и короткий низ. Для макета.", "A deep scoop neckline and short hem. Toile only.", { neckline: "scoop", topLength: "short", fit: "snug" }],
  ["crop_top_basic", "v-waist", "V-топ до талии", "Waist-length V-neck top", "V-горловина и более свободное прилегание. Для макета.", "V-neck, waist length and an easier fit. Toile only.", { neckline: "v", topLength: "waist", fit: "easy" }],
  ["lounge_tank", "relaxed-crew", "Майка с закрытой горловиной", "Relaxed crew-neck tank", "Умеренная прибавка и прямой низ. Для макета.", "Moderate ease and a straight hem. Toile only.", { neckline: "crew", fit: "relaxed" }],
  ["lounge_tank", "loose-scoop", "Свободная майка с вырезом", "Loose scoop-neck tank", "Глубокая горловина и свободный силуэт. Для макета.", "Scoop neckline and a loose silhouette. Toile only.", { neckline: "scoop", fit: "loose" }],
  ["lounge_tank", "oversize-v", "Свободная V-майка", "Oversized V-neck tank", "Большая прибавка и фигурный низ. Для макета.", "Extra ease and a curved hem. Toile only.", { neckline: "v", fit: "oversized", hemShape: "curved" }],
  ["lounge_tank", "round-curved", "Майка с фигурным низом", "Curved-hem tank", "Круглая горловина, умеренная прибавка и скруглённый низ. Для макета.", "Round neck, moderate ease and a curved hem. Toile only.", { neckline: "round", fit: "relaxed", hemShape: "curved" }],
  ["elastic_skirt", "light", "Юбка с лёгкой сборкой", "Lightly gathered skirt", "Небольшая сборка и узкая резинка.", "Light gathers and narrow elastic.", { fullness: "light", elasticWidth: 2, hemDepth: 2 }],
  ["elastic_skirt", "classic", "Юбка на резинке", "Classic elastic-waist skirt", "Средняя сборка и резинка шириной 2,5 см.", "Medium gathers with 2.5 cm elastic.", { fullness: "classic", elasticWidth: 2.5, hemDepth: 3 }],
  ["elastic_skirt", "full", "Пышная юбка", "Full gathered skirt", "Объёмная сборка и широкая резинка.", "Full gathers with a wide elastic waistband.", { fullness: "full", elasticWidth: 3.5, hemDepth: 4, fabricWidth: 150 }],
];

export const BUILT_IN_STYLES = Object.freeze([
  ...BUILT_IN_UNDERWEAR_TEMPLATES,
  ...styles.map(([moduleId, id, ru, en, descriptionRu, descriptionEn, options]) => {
    const module = modules.find((candidate) => candidate.id === moduleId);
    const normalized = assertTemplate({
      kind: TEMPLATE_KIND,
      formatVersion: TEMPLATE_FORMAT_VERSION,
      id: `${moduleId}.${id}`,
      version: "1.0.0",
      moduleId,
      moduleVersion: module.version,
      name: { ru, en },
      description: { ru: descriptionRu, en: descriptionEn },
      status: module.status,
      license: { spdx: "MIT", name: "MIT License" },
      provenance: {
        kind: "built-in",
        author: "LEKALO contributors",
        source: "Original LEKALO style settings",
        sourceVersion: APP_VERSION,
      },
      options,
      adjustments: {},
    }, module);
    for (const value of Object.values(normalized)) {
      if (value && typeof value === "object") Object.freeze(value);
    }
    return Object.freeze(normalized);
  }),
]);
