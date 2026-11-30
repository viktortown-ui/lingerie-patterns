import { PatternModule } from "../../core/pattern/PatternModule.js";
import { draftLoungeTank } from "./draft.js";
import { schema } from "./schema.js";

export default new PatternModule({
  id: schema.id,
  name: schema.name,
  category: "module.lounge_tank.category",
  version: "0.1.0",
  description: {
    ru: "Домашняя майка из стабильного трикотажа с положительной прибавкой, четырьмя горловинами и двумя линиями низа.",
    en: "A stable-jersey lounge tank with positive ease, four necklines, and two hem shapes.",
  },
  status: "experimental",
  fitRisk: {
    level: "moderate",
    reason: {
      ru: "Прибавка даёт свободу, но глубину проймы, горловину и баланс нужно проверить на пробнике из похожего трикотажа.",
      en: "Positive ease gives room, but check the armholes, neckline, and balance on a similar jersey toile.",
    },
  },
  schema,
  draft: draftLoungeTank,
});
