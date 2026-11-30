import { choice, optionDefaults } from "../shared/upperBodySchema.js";

const text = (ru, en) => ({ ru, en });
const field = (key, code, label, description, min, max, extra = {}) => ({
  key, code, section: "measurements", label, description, min, max, step: 0.5, ...extra,
});

const options = [
  {
    key: "neckline", section: "style", display: "cards",
    label: text("Горловина", "Neckline"),
    choices: [
      choice("Неглубокая", "Crew", "crew"),
      choice("Круглая", "Round", "round"),
      choice("Глубокая круглая", "Scoop", "scoop"),
      choice("V-образная", "V neck", "v"),
    ],
    default: "round",
  },
  {
    key: "fit", section: "style", display: "cards",
    label: text("Свобода по груди и низу", "Bust and hem ease"),
    choices: [
      choice("Умеренная (+8 см)", "Relaxed (+8 cm)", "relaxed"),
      choice("Свободная (+14 см)", "Loose (+14 cm)", "loose"),
      choice("Объёмная (+22 см)", "Oversized (+22 cm)", "oversized"),
    ],
    default: "loose",
  },
  {
    key: "hemShape", section: "style", display: "segments",
    label: text("Форма низа", "Hem shape"),
    choices: [choice("Прямой", "Straight", "straight"), choice("Скруглённый", "Curved", "curved")],
    default: "straight",
  },
  {
    key: "seamAllowance", section: "construction", display: "segments",
    label: text("Припуск по контуру, мм", "Contour allowance, mm"),
    choices: [0, 6, 10, 12, 15].map((value) => choice(String(value), String(value), value)),
    default: 10,
  },
];

export const schema = {
  id: "lounge_tank",
  name: text("Свободная майка", "Loose lounge tank"),
  bodyRegion: "lounge-tank",
  unit: "cm",
  sections: [
    {
      id: "measurements", step: 1, title: text("Мерки майки", "Tank measurements"),
      short: text("Обхваты и длина", "Girths and length"),
      description: text("Снимайте обхваты без прибавок. Приложение добавит выбранную свободу по груди и низу.", "Measure girths without ease. The selected ease is added at the bust and hem."),
    },
    {
      id: "style", step: 2, title: text("Форма и свобода", "Shape and ease"),
      short: text("Горловина и низ", "Neckline and hem"),
      description: text("Для лёгкого или среднего стабильного трикотажа. Горловину и проймы обработайте трикотажной бейкой.", "Use light-to-medium stable jersey. Bind the neckline and armholes with jersey binding."),
    },
    {
      id: "construction", step: 3, title: text("Припуски", "Allowances"),
      short: text("Линия кроя", "Cut line"),
      description: text("Единый припуск по контуру. Для широкой подгибки добавьте нужную величину по низу при раскрое.", "One common allowance around the outline. Add any extra depth for a wide hem when cutting."),
    },
  ],
  fields: [
    field("bust", "OG", text("Обхват груди", "Full bust"), text("Горизонтально через выступающие точки груди и лопаток.", "Measure level around the fullest bust and shoulder blades."), 68, 160),
    field("hemBodyGirth", "ON", text("Обхват тела на линии низа", "Body girth at hem level"), text("Отметьте проектную длину и измерьте тело по горизонтали на этой высоте. Для длинной майки используйте больший обхват из этой линии и бёдер, если майка их накрывает.", "Measure around the body at the planned hem. For a long top that covers the hips, use the larger of the hem-level and hip girths."), 58, 180),
    field("shoulderLength", "DP", text("Длина плеча", "Shoulder length"), text("От точки основания шеи до края плеча по естественному наклону.", "Measure from the side neck point to the shoulder tip along the natural slope."), 8, 18),
    field("armholeDepth", "GP", text("Вертикаль до подмышки", "Shoulder-to-underarm depth"), text("Зажмите под мышкой горизонтальную линейку. Измерьте вертикаль от точки основания шеи сбоку до верхнего края линейки.", "Hold a ruler horizontally under the arm. Measure straight down from the side neck point to the ruler's top edge."), 15, 32),
    field("headGirth", "OGOL", text("Обхват головы", "Head circumference"), text("Измерьте максимальный обхват через лоб и затылок. Эта мерка нужна для майки без застёжки.", "Measure the largest circumference over the forehead and back of the head. This is used for the pullover opening."), 48, 68),
    field("finishedLength", "DI", text("Длина готовой майки", "Finished tank length"), text("От основания шеи до проектного низа по переду.", "Measure from the side neck point to the planned front hem."), 37, 95, { requiresRepeat: false }),
  ],
  defaults: { bust: 92, hemBodyGirth: 98, shoulderLength: 12.5, armholeDepth: 20, headGirth: 56, finishedLength: 58 },
  options,
  optionDefaults: optionDefaults(options),
  validate(values) {
    if (Number(values.finishedLength) - Number(values.armholeDepth) >= 13) return {};
    return { finishedLength: text("Длина майки должна быть минимум на 13 см больше вертикали до подмышки.", "Tank length must exceed the shoulder-to-underarm depth by at least 13 cm.") };
  },
};
