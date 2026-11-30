import { PatternModule } from "../../core/pattern/PatternModule.js";
import { draftElasticSkirt } from "./draft.js";
import { schema } from "./schema.js";

export default new PatternModule({
  id: schema.id,
  name: schema.name,
  category: "module.elastic_skirt.category",
  version: "0.1.0",
  description: {
    ru: "Юбка со сборкой на резинке. Три степени пышности, любая длина из диапазона и автоматическое деление на полотнища.",
    en: "A gathered pull-on skirt with three fullness levels, a continuous length range, and automatic panel splitting.",
  },
  status: "ready-for-toile",
  fitRisk: {
    level: "moderate",
    reason: {
      ru: "Свободный крой допускает разницу мерок. Длину резинки и свободу шага проверьте на пробнике.",
      en: "The loose fit tolerates measurement variation. Check elastic length and walking ease on a toile.",
    },
  },
  schema,
  draft: draftElasticSkirt,
});
