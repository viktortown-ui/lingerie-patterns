import { choice, optionDefaults } from "../shared/upperBodySchema.js";

const text = (ru, en) => ({ ru, en });
const field = (key, code, label, description, min, max, extra = {}) => ({
  key, code, section: "measurements", label, description, min, max, step: 0.5, ...extra,
});
const numbers = (values) => values.map((value) => choice(String(value), String(value), value));
const options = [
  {
    key: "fullness", section: "style", display: "cards",
    label: text("Пышность сборки", "Gather fullness"),
    choices: [
      choice("Лёгкая (×1,25)", "Light (×1.25)", "light"),
      choice("Средняя (×1,55)", "Classic (×1.55)", "classic"),
      choice("Пышная (×1,9)", "Full (×1.9)", "full"),
    ],
    default: "classic",
  },
  {
    key: "fabricWidth", section: "style", display: "segments",
    label: text("Рабочая ширина ткани без кромок, см", "Usable fabric width excluding selvedges, cm"),
    choices: numbers([110, 140, 150]),
    default: 140,
  },
  {
    key: "elasticWidth", section: "construction", display: "segments",
    label: text("Ширина резинки, см", "Elastic width, cm"),
    choices: numbers([2, 2.5, 3.5]),
    default: 2.5,
  },
  {
    key: "hemDepth", section: "construction", display: "segments",
    label: text("Глубина подгибки низа, см", "Hem turn-up depth, cm"),
    choices: numbers([2, 3, 4]),
    default: 3,
  },
  {
    key: "seamAllowance", section: "construction", display: "segments",
    label: text("Боковой припуск, мм", "Side seam allowance, mm"),
    choices: numbers([6, 10, 12, 15]),
    default: 10,
  },
];

export const schema = {
  id: "elastic_skirt",
  name: text("Юбка на резинке", "Elastic-waist gathered skirt"),
  bodyRegion: "elastic-skirt",
  unit: "cm",
  sections: [
    {
      id: "measurements", step: 1, title: text("Мерки юбки", "Skirt measurements"),
      short: text("Талия, бёдра и длина", "Waist, hips and length"),
      description: text("Измерьте обхват на линии резинки и максимальный обхват бёдер. Длину измеряйте от верхнего края юбки.", "Measure around the elastic position and take your largest hip girth. Measure the length from the finished top edge."),
    },
    {
      id: "style", step: 2, title: text("Объём и ткань", "Fullness and fabric"),
      short: text("Сборка и раскладка", "Gathering and layout"),
      description: text("Подойдёт лёгкая или средняя ткань, которая хорошо собирается. Укажите рабочую ширину, чтобы получить нужное число одинаковых полотнищ.", "Choose light-to-medium fabric that gathers well. Set the usable width to get the required number of identical panels."),
    },
    {
      id: "construction", step: 3, title: text("Резинка и припуски", "Elastic and allowances"),
      short: text("Кулиска и подгибка", "Casing and hem"),
      description: text("Размер кулиски меняется с шириной резинки, а линия кроя уже включает подгибку и боковые припуски.", "The casing follows the elastic width, and the cut line includes the hem and side allowances."),
    },
  ],
  fields: [
    field("waist", "OT", text("Обхват на линии резинки", "Girth at elastic position"), text("По выбранной линии посадки юбки. Не затягивайте ленту.", "Measure at the chosen waist position without tightening the tape."), 50, 165),
    field("hip", "OB", text("Максимальный обхват бёдер", "Maximum hip circumference"), text("По наиболее выступающим точкам бёдер и ягодиц. Через эту линию должна пройти юбка.", "Measure around the fullest hips and seat where the skirt must pass over the body."), 65, 185),
    field("finishedLength", "DI", text("Длина готовой юбки", "Finished skirt length"), text("От верхнего края кулиски до низа: мини, миди и макси задаются этой меркой.", "Measure from the top of the casing to the hem to set mini, midi, or maxi length."), 32, 110, { requiresRepeat: false }),
  ],
  defaults: { waist: 72, hip: 98, finishedLength: 62 },
  options,
  optionDefaults: optionDefaults(options),
};
