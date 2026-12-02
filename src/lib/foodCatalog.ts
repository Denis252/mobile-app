declare const require: (path: string) => unknown;

type FoodRow = [
  string, string, string | null, number, number, number, number,
  number | null, number | null, string | null, string, number, number, string, string
];

export type FoodRecord = {
  id: string; name: string; brand: string; kcal: number; protein: number;
  fat: number; carbs: number; fiber: number | null; pieceGrams: number | null;
  pieceName: string | null; unit: "г" | "шт."; category: string; source: string; searchText: string;
};

const normalize = (value: string) => value.toLocaleLowerCase("ru-RU")
  .replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/gi, " ").trim();

function categoryFor(name: string): string {
  const s = normalize(name);
  if (/вода|напит|сок|нектар|чай|кофе|кола|лимонад|газирован|энергетик|компот|морс|какао/.test(s)) return "Напитки";
  if (/яблок|банан|апельсин|груш|авокадо|виноград|клубник|земляник|малин|черник|вишн|черешн|персик|абрикос|слив|ананас|арбуз|дын|манго|киви|грейпфрут|лимон|лайм|гранат|ягод/.test(s)) return "Фрукты";
  if (/огурц|томат|помидор|морков|картоф|капуст|брокколи|лук|чеснок|перец|свекл|редис|кабач|цуккини|баклажан|тыкв|шпинат|сельдер|салат|зелень|горох|кукуруз|спарж|овощ/.test(s)) return "Овощи";
  if (/молок|кефир|йогурт|творог|сыр|сметан|сливк|ряженк|простокваш|брынз|моцарелл|пармезан|яйц/.test(s)) return "Молочное";
  if (/масло подсолнеч|масло оливков|масло раститель|масло кукуруз/.test(s)) return "Масла";
  if (/хлеб|круп|рис|греч|макарон|паста|овся|мука|булгур|киноа|пшено|перлов/.test(s)) return "Гарниры";
  if (/печень|говядин|свинин|куриц|индейк|рыб|лосос|тунец|мясо|фарш|колбас|сосиск|кревет|кальмар/.test(s)) return "Основное";
  if (/орех|семеч|шоколад|печень|батончик|десерт|морожен|конфет/.test(s)) return "Перекусы";
  return "Блюда";
}

export const FOOD_CATEGORIES = ["Все", "Блюда", "Завтрак", "Основное", "Гарниры", "Овощи", "Фрукты", "Молочное", "Перекусы", "Напитки", "Масла"];

const rows = require("../data/foodCatalog.json") as FoodRow[];

export const FOOD_CATALOG: FoodRecord[] = rows.map((r) => ({
  id: r[0], name: r[1], brand: r[2] || "", kcal: r[3], protein: r[4], fat: r[5],
  carbs: r[6], fiber: r[7], pieceGrams: r[8], pieceName: r[9],
  unit: r[8] ? "шт." : "г", category: categoryFor(r[1]),
  source: r[10] === "off" ? "Open Food Facts" : "USDA FoodData Central", searchText: r[14] || "",
}));

const SEARCH_INDEX = FOOD_CATALOG.map((food) => ({
  food,
  name: normalize(food.name),
  brand: normalize(food.brand),
  searchText: normalize(food.searchText || ""),
}));

export function searchFoods(query: string, category = "Все", limit = 60): FoodRecord[] {
  const q = normalize(query);
  const terms = q.split(/\\s+/).filter(Boolean);
  const inCategory = (food: FoodRecord) => category === "Все" || category === food.category ||
    (category === "Завтрак" && /овся|каша|яйц|творог/.test(normalize(food.name)));

  if (!terms.length) {
    const filtered = FOOD_CATALOG.filter(inCategory);
    if (category === "Все") {
      const popular = filtered.filter(food => /яблок|банан|яйц|куриц|рис|греч|овся|творог|огурц|томат/.test(normalize(food.name)));
      return popular.slice(0, limit);
    }
    return filtered.sort((a,b) => a.name.localeCompare(b.name, "ru")).slice(0, limit);
  }

  const matches: { food: FoodRecord; score: number }[] = [];
  for (const item of SEARCH_INDEX) {
    const { food, name, brand, searchText } = item;
    if (category !== "Все" && category !== food.category &&
        !(category === "Завтрак" && /овся|каша|яйц|творог/.test(name))) continue;

    let score = 0;
    for (const term of terms) {
      if (name === term) score += 7;
      else if (name.startsWith(term)) score += 5;
      else if (name.includes(term)) score += 4;
      else if (brand.includes(term)) score += 2;
      else if (searchText.includes(term)) score += 1.5;
      else { score = 0; break; }
    }
    if (score > 0) matches.push({ food, score });
  }

  matches.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name, "ru"));
  return matches.slice(0, limit).map((item) => item.food);
}
