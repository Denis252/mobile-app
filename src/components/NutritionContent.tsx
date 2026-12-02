import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { getSavedToken } from "../lib/auth";
import * as SecureStore from "expo-secure-store";
import type { CustomFood } from "../lib/appData";
import { getDailyData, parseDailyCache, saveDailyData, serializeDailyCache, DailyData, DailyMeal } from "../lib/daily";
import { FOOD_CATALOG, FOOD_CATEGORIES, FoodRecord, searchFoods } from "../lib/foodCatalog";
import { BUDGET_RECIPES, BudgetRecipe } from "../lib/budgetRecipes";

type Props = { day: DailyData; onDayChange: (next: DailyData | ((prev: DailyData) => DailyData)) => void; profileId: string; customFoods: CustomFood[]; onCustomFoodsChange: (foods: CustomFood[]) => void };
type MealFilter = "all" | "Завтрак" | "Обед" | "Ужин" | "Перекус" | "my";
const T = "#1B5138", dark = "#0F2E22", paper = "#F3EDE2", card = "#FBF8F1", line = "#DDD3BF", muted = "#657268";
const todayKey = () => { const d = new Date(); return dateKey(d); };
const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const shift = (key: string, n: number) => { const d = new Date(key+"T12:00:00"); d.setDate(d.getDate()+n); return dateKey(d); };
const empty = (): DailyData => ({ waterMl: 0, mood: null, energy: null, habits: [], meals: [] });
const fmt = (n: number) => Math.round(n).toLocaleString("ru-RU");
const parse = (s: string) => Number(s.replace(",", "."));
const mealTypes = ["Завтрак", "Обед", "Ужин", "Перекус"] as const;

export default function NutritionContent({ day, onDayChange, profileId, customFoods, onCustomFoodsChange }: Props) {
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [historical, setHistorical] = useState<DailyData>(empty());
  const [historicalReady, setHistoricalReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<MealFilter>("all");
  const [modal, setModal] = useState(false);
  const [mode, setMode] = useState<"search"|"custom"|"quick"|"my">("search");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const historicalSyncVersion = useRef(0);
  const [diaryQuery, setDiaryQuery] = useState("");
  const [editingMeal, setEditingMeal] = useState<DailyMeal | null>(null);
  const [category, setCategory] = useState("Все");
  const [selected, setSelected] = useState<FoodRecord | CustomFood | null>(null);
  const [amount, setAmount] = useState("100");
  const [mealType, setMealType] = useState<(typeof mealTypes)[number]>("Обед");
  const [customName, setCustomName] = useState("");
  const [customKcal, setCustomKcal] = useState("");
  const [customProtein, setCustomProtein] = useState("");
  const [customFat, setCustomFat] = useState("");
  const [customCarbs, setCustomCarbs] = useState("");
  const [customFiber, setCustomFiber] = useState("");
  const [saving, setSaving] = useState(false);
  const [planOpen,setPlanOpen]=useState(false);
  const [dayPlan,setDayPlan]=useState<BudgetRecipe[]>([]);
  const [selectMode,setSelectMode]=useState(false);
  const [selectedIds,setSelectedIds]=useState<string[]>([]);

  const isToday = date === today;
  const current = isToday ? day : historical;
  const updateCurrent = (next: DailyData | ((prev: DailyData) => DailyData)) => {
    if (isToday) onDayChange(next);
    else setHistorical(prev => typeof next === "function" ? next(prev) : next);
  };

  useEffect(() => {
    if (isToday) { setHistoricalReady(false); return; }
    let active = true;
    setBusy(true); setHistoricalReady(false);
    let loadedOk = false;
    (async () => {
      const key=`putpath_day_${profileId}_${date}`;
      const localRaw = await SecureStore.getItemAsync(key);
      const localCache = parseDailyCache(localRaw);
      let initial = localCache?.data ? { ...empty(), ...localCache.data } : empty();
      const token = await getSavedToken();
      if (!token) throw new Error("Сессия завершена. Войди в аккаунт снова.");
      try {
        const result = await getDailyData(token, date);
        if (localCache?.pendingSync && localCache.data) {
          await saveDailyData(token, date, initial);
          await SecureStore.setItemAsync(key, serializeDailyCache(initial, false));
        } else if (result.data) {
          initial = { ...empty(), ...result.data };
          await SecureStore.setItemAsync(key, serializeDailyCache(initial, false));
        } else if (localCache?.data) {
          await saveDailyData(token, date, initial);
          await SecureStore.setItemAsync(key, serializeDailyCache(initial, false));
        }
      } catch (error) {
        if (!localCache?.data) throw error;
      }
      if (active) { setHistorical(initial); loadedOk=true; }
    })().catch(error => {
      if (active) Alert.alert("Не удалось загрузить день", error instanceof Error ? error.message : "Проверь интернет.");
    }).finally(() => {
      if (active) { setHistoricalReady(loadedOk); setBusy(false); }
    });
    return () => { active = false; };
  }, [date, isToday, profileId]);

  useEffect(() => {
    if (isToday || !historicalReady) return;
    const version = ++historicalSyncVersion.current;
    let cancelled = false;
    const storageKey = `putpath_day_${profileId}_${date}`;
    const serialized = JSON.stringify(historical);
    SecureStore.setItemAsync(storageKey, serializeDailyCache(historical, true)).catch(() => {});
    const timer = setTimeout(async () => {
      setSaving(true);
      try {
        const token = await getSavedToken();
        if (token && !cancelled && version === historicalSyncVersion.current) {
          await saveDailyData(token, date, historical);
          if (!cancelled && version === historicalSyncVersion.current) {
            const cached = parseDailyCache(await SecureStore.getItemAsync(storageKey));
            if (cached && JSON.stringify(cached.data) === serialized) {
              await SecureStore.setItemAsync(storageKey, serializeDailyCache(historical, false));
            }
          }
        }
      } catch {
        // The pending cache is kept for the next retry.
      } finally { if (!cancelled) setSaving(false); }
    }, 650);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [historical, historicalReady, date, isToday, profileId]);

  const totals = useMemo(() => current.meals.reduce((a,m) => {
    const catalogFood=m.foodId&&!m.foodId.startsWith("my:")?FOOD_CATALOG.find(food=>food.id===m.foodId):undefined;
    const customFood=m.foodId?.startsWith("my:")?customFoods.find(food=>food.id===m.foodId?.slice(3)):undefined;
    const fibreKnown=catalogFood?catalogFood.fiber!==null:customFood?customFood.fiber!==null:m.fiber!==undefined&&m.fiber!==null;
    return {
      kcal:a.kcal+m.kcal, protein:a.protein+m.protein, fat:a.fat+m.fat, carbs:a.carbs+m.carbs,
      fiber:a.fiber+(m.fiber ?? 0), fiberKnown:a.fiberKnown+(fibreKnown?1:0),
    };
  }, {kcal:0,protein:0,fat:0,carbs:0,fiber:0,fiberKnown:0}), [current.meals,customFoods]);
  const visibleMeals = useMemo(() => {
    const q = diaryQuery.trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
    return current.meals.filter(m => {
      const byFilter = filter === "all" || (filter === "my" ? !!m.foodId?.startsWith("my:") : m.meal === filter);
      const haystack = `${m.name} ${m.meal} ${m.brand || ""}`.toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
      return byFilter && (!q || haystack.includes(q));
    }).sort((a,b) => a.createdAt-b.createdAt);
  }, [current.meals,filter,diaryQuery]);
  const searchResults = useMemo(() => searchFoods(deferredQuery, category, 45), [deferredQuery, category]);
  const myResults = useMemo(() => {
    const q=query.trim().toLocaleLowerCase("ru-RU");
    return customFoods.filter(f => !q || f.name.toLocaleLowerCase("ru-RU").includes(q)).slice(0,60);
  },[customFoods,query]);

  function generateDayPlan(){
    const groups=["breakfast","lunch","dinner","snack"];
    const seed=Number(date.replace(/-/g,""))%97;
    const next=groups.map((group,index)=>{
      const pool=BUDGET_RECIPES.filter(recipe=>recipe.meal===group);
      return pool.length?pool[(seed+index*7)%pool.length]:null;
    }).filter((recipe):recipe is BudgetRecipe=>!!recipe);
    setDayPlan(next);setPlanOpen(true);
  }
  function addDayPlan(){
    if (current.meals.length + dayPlan.length > 100) {
      Alert.alert("Лимит записей", "Нельзя добавить всё меню: в одном дне допускается не более 100 записей.");
      return;
    }
    const entries:DailyMeal[]=dayPlan.map(recipe=>({
      id:`${Date.now()}-${Math.random().toString(36).slice(2,7)}`,name:recipe.name,
      kcal:recipe.kcal,protein:recipe.protein,fat:recipe.fat,carbs:recipe.carbs,fiber:recipe.fiber,
      meal:recipe.meal==="breakfast"?"Завтрак":recipe.meal==="lunch"?"Обед":recipe.meal==="dinner"?"Ужин":"Перекус",
      createdAt:Date.now(),grams:recipe.ingredients.reduce((sum,item)=>sum+item.amount,0),unit:"г",foodId:recipe.id,
    }));
    updateCurrent(p=>({...p,meals:[...p.meals,...entries]}));setPlanOpen(false);
  }
  function openAdd(type: (typeof mealTypes)[number] = "Обед") {
    setEditingMeal(null); setMealType(type); setMode("search"); setQuery(""); setCategory("Все"); setSelected(null); setAmount("100"); setModal(true);
  }
  function closeFoodModal() {
    Keyboard.dismiss();
    setModal(false);
    setEditingMeal(null);
    setSelected(null);
  }
  function selectFood(food: FoodRecord | CustomFood) {
    Keyboard.dismiss();
    setSelected(food);
    setAmount("pieceGrams" in food && food.pieceGrams ? "1" : "100");
  }
  function editMeal(meal: DailyMeal) {
    let food: FoodRecord | CustomFood | undefined;
    if (meal.foodId?.startsWith("my:")) food = customFoods.find(item => item.id === meal.foodId?.slice(3));
    else if (meal.foodId) food = FOOD_CATALOG.find(item => item.id === meal.foodId);
    if (!food) {
      const grams = meal.grams && meal.grams > 0 ? meal.grams : 100;
      food = { id: meal.id, name: meal.name, kcal: meal.kcal * 100 / grams,
        protein: meal.protein * 100 / grams, fat: meal.fat * 100 / grams,
        carbs: meal.carbs * 100 / grams, fiber: meal.fiber == null ? null : meal.fiber * 100 / grams };
    }
    setEditingMeal(meal);
    setSelected(food);
    setMealType((mealTypes as readonly string[]).includes(meal.meal) ? meal.meal as (typeof mealTypes)[number] : "Обед");
    setAmount(String(meal.grams && meal.grams > 0 ? ("pieceGrams" in food && food.pieceGrams ? meal.grams / food.pieceGrams : meal.grams) : 100));
    setMode("search");
    setModal(true);
  }

  function addSelected() {
    if (!selected) return;
    if (!editingMeal && current.meals.length >= 100) {
      Alert.alert("Лимит записей", "В одном дне можно сохранить не более 100 записей питания.");
      return;
    }
    const quantity = parse(amount);
    const pieceGrams = "pieceGrams" in selected ? selected.pieceGrams : null;
    const grams = pieceGrams ? quantity * pieceGrams : quantity;
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > (pieceGrams ? 500 : 10000)) { Alert.alert("Проверь порцию","Укажи корректное количество продукта."); return; }
    const meal: DailyMeal = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2,7)}`,
      name: selected.name, foodId: "brand" in selected ? selected.id : `my:${selected.id}`,
      brand: "brand" in selected ? selected.brand : "",
      grams, unit: "г", kcal: selected.kcal*grams/100,
      protein: selected.protein*grams/100, fat: selected.fat*grams/100,
      carbs: selected.carbs*grams/100, fiber: selected.fiber===null ? undefined : selected.fiber*grams/100,
      meal: mealType, createdAt: Date.now(),
    };
    if (meal.kcal > 5000 || meal.protein > 500 || meal.fat > 500 || meal.carbs > 500 || (meal.fiber ?? 0) > 500) {
      Alert.alert("Слишком большая порция", "Пищевая ценность одной записи превышает допустимый предел. Уменьши массу порции.");
      return;
    }
    updateCurrent(p => ({...p, meals: editingMeal
      ? p.meals.map(item => item.id === editingMeal.id ? { ...meal, id: editingMeal.id, createdAt: editingMeal.createdAt } : item)
      : [...p.meals,meal]}));
    setSelected(null); setEditingMeal(null); setModal(false);
  }
  function addCustomFood() {
    const vals=[customKcal,customProtein||"0",customFat||"0",customCarbs||"0"].map(parse);
    const fiber = customFiber.trim() ? parse(customFiber) : null;
    if (!customName.trim() || customName.trim().length > 120 || vals.some(v=>!Number.isFinite(v)||v<0||v>1000) || (fiber!==null&&(!Number.isFinite(fiber)||fiber<0||fiber>500))) {
      Alert.alert("Проверь продукт","Укажи название и корректные значения на 100 г. Клетчатку можно оставить пустой, если данных нет."); return;
    }
    if (vals[0] > 1000 || vals.slice(1).some(value => value > 500)) {
      Alert.alert("Проверь продукт", "Калорийность не должна превышать 1000 ккал, а белки, жиры и углеводы — 500 г на 100 г продукта.");
      return;
    }
    if (customFoods.length >= 300) {
      Alert.alert("Лимит продуктов", "Можно сохранить до 300 собственных продуктов. Удали ненужный продукт, чтобы добавить новый.");
      return;
    }
    const item: CustomFood = {id:`${Date.now()}-${Math.random().toString(36).slice(2,7)}`,name:customName.trim(),kcal:vals[0],protein:vals[1],fat:vals[2],carbs:vals[3],fiber};
    const next=[item,...customFoods];
    onCustomFoodsChange(next);
    setSelected(item); setMode("quick"); setAmount("100");
    setCustomName("");setCustomKcal("");setCustomProtein("");setCustomFat("");setCustomCarbs("");setCustomFiber("");
  }
  async function copyYesterday() {
    const previous=shift(date,-1);
    setBusy(true);
    try {
      const token=await getSavedToken(); if(!token) throw new Error("Нет активной сессии.");
      const localRaw = await SecureStore.getItemAsync(`putpath_day_${profileId}_${previous}`);
      const localCache = parseDailyCache(localRaw);
      let previousData: DailyData | null = localCache?.pendingSync ? localCache.data : null;
      if (!previousData) {
        try {
          const result = await getDailyData(token, previous);
          previousData = result.data;
        } catch { /* Use a local snapshot below if the API is offline. */ }
      }
      if (!previousData) previousData = localCache?.data ?? null;
      if(!previousData){Alert.alert("Нет записей","За предыдущий день записей не найдено.");return;}
      if (current.meals.length + previousData.meals.length > 100) {
        Alert.alert("Слишком много записей", "После копирования дневник превысит лимит в 100 записей. Удали часть записей и попробуй снова.");
        return;
      }
      updateCurrent(currentDay => ({
        ...currentDay,
        meals: [...currentDay.meals, ...previousData!.meals.map(m => ({ ...m, id: `${Date.now()}-${m.id}`, createdAt: Date.now() }))],
      }));
      Alert.alert("Скопировано","Записи питания предыдущего дня добавлены в выбранный день.");
    } catch(e) { Alert.alert("Не удалось скопировать",e instanceof Error?e.message:"Проверь интернет."); }
    finally { setBusy(false); }
  }
  function clearDay() {
    Alert.alert("Очистить день?","Все записи питания за выбранную дату будут удалены.",[
      {text:"Отмена",style:"cancel"},
      {text:"Удалить",style:"destructive",onPress:()=>updateCurrent(p=>({...p,meals:[]}))},
    ]);
  }
  function removeMeal(id:string) {
    updateCurrent(p=>({...p,meals:p.meals.filter(m=>m.id!==id)}));
    setSelectedIds(ids=>ids.filter(x=>x!==id));
    if (editingMeal?.id === id) { setEditingMeal(null); setSelected(null); setModal(false); }
  }
  function toggleMealSelection(id:string) {
    setSelectedIds(ids=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]);
  }
  function deleteSelected() {
    updateCurrent(p=>({...p,meals:p.meals.filter(m=>!selectedIds.includes(m.id))}));
    setSelectedIds([]);setSelectMode(false);
  }

  return <View style={s.wrap}>
    <View style={s.header}><Text style={s.kicker}>ДНЕВНИК · ПИТАНИЕ</Text><Text style={s.title}>Питание</Text><Text style={s.sub}>Продукты, порции и состав рациона — без спешки и оценок.</Text></View>
    <View style={s.card}>
      <View style={s.dateRow}>
        <Pressable style={s.dateArrow} disabled={date<=shift(today,-90)} onPress={()=>setDate(d=>shift(d,-1))}><Text style={s.arrow}>‹</Text></Pressable>
        <View style={{flex:1,alignItems:"center"}}><Text style={s.dateLabel}>{isToday?"Сегодня":date===shift(today,-1)?"Вчера":new Date(date+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"long",year:"numeric"})}</Text><Text style={s.dateSub}>{new Date(date+"T12:00:00").toLocaleDateString("ru-RU",{weekday:"long"})}</Text></View>
        <Pressable style={s.dateArrow} disabled={isToday} onPress={()=>setDate(d=>shift(d,1))}><Text style={s.arrow}>›</Text></Pressable>
      </View>
      {!isToday&&<Pressable onPress={()=>setDate(today)}><Text style={s.link}>Вернуться к сегодня</Text></Pressable>}
      <View style={s.totalsHero}><Text style={s.totalKcal}>{fmt(totals.kcal)} <Text style={s.totalUnit}>ккал</Text></Text><Text style={s.totalHint}>записано за день · {current.meals.length} записей</Text></View>
      <Macro label="Белки" value={totals.protein} color="#4C8DF5"/><Macro label="Жиры" value={totals.fat} color="#D9569C"/><Macro label="Углеводы" value={totals.carbs} color="#F2A93B"/><Macro label="Клетчатка" value={current.meals.length===0||totals.fiberKnown===0?null:totals.fiber} color="#6BBF59"/>
      {current.meals.length>0&&totals.fiberKnown<current.meals.length&&<Text style={s.hint}>Клетчатка указана для {totals.fiberKnown} из {current.meals.length} записей. Итог частичный; отсутствие данных не означает 0 г.</Text>}
      <View style={s.actions}><Action label="⧉ Копировать вчера" onPress={copyYesterday}/><Action label="🗑 Очистить день" onPress={clearDay}/></View>
      {busy&&<View style={s.busy}><ActivityIndicator color={T}/><Text style={s.hint}>Загружаем записи…</Text></View>}
      {saving&&<Text style={s.save}>Сохраняем изменения…</Text>}
    </View>
    <View style={s.card}>
      <View style={s.sectionHead}><Text style={s.cardTitle}>Дневник еды</Text><View style={{flexDirection:"row",gap:10}}><Pressable onPress={()=>{setSelectMode(v=>!v);setSelectedIds([]);}}><Text style={s.link}>{selectMode?"Отмена":"☑ Выбрать"}</Text></Pressable><Pressable onPress={generateDayPlan}><Text style={s.link}>✨ Меню</Text></Pressable></View></View>
      <TextInput value={diaryQuery} onChangeText={setDiaryQuery} placeholder="🔎 Поиск по дневнику…" placeholderTextColor={muted} style={s.input}/>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
        {([{v:"all",l:"Все"},{v:"Завтрак",l:"🌅 Завтрак"},{v:"Обед",l:"☀️ Обед"},{v:"Ужин",l:"🌙 Ужин"},{v:"Перекус",l:"🍏 Перекус"},{v:"my",l:"💙 Мои"}] as const).map(f=><Pressable key={f.v} onPress={()=>setFilter(f.v)} style={[s.filter,filter===f.v&&s.filterOn]}><Text style={[s.filterText,filter===f.v&&s.filterTextOn]}>{f.l}</Text></Pressable>)}
      </ScrollView>
      {visibleMeals.length===0?<Text style={s.empty}>{diaryQuery.trim()?"По этому запросу ничего не найдено.":"Пока нет записей. Добавь продукт в нужный приём пищи."}</Text>:null}
      {mealTypes.map((type,index)=>{
        const icons=["🌅","☀️","🌙","🍏"];
        const meals=visibleMeals.filter(item=>item.meal===type);
        if(filter!=="all"&&filter!=="my"&&filter!==type)return null;
        return <View key={type} style={s.mealSection}>
          <View style={s.mealSectionHead}>
            <Text style={s.mealSectionTitle}>{icons[index]}  {type}</Text>
            <Pressable style={s.addMealButton} onPress={()=>openAdd(type)}><Text style={s.addMealButtonText}>＋</Text></Pressable>
          </View>
          {meals.length===0?<View style={s.emptyMeal}><Text style={s.emptyMealText}>Пока пусто</Text><View style={{flexDirection:"row",gap:7}}><Pressable style={s.smallAdd} onPress={()=>openAdd(type)}><Text style={s.smallAddText}>＋ еда</Text></Pressable><Pressable style={s.smallPlan} onPress={generateDayPlan}><Text style={s.smallPlanText}>✨ План</Text></Pressable></View></View>
          :meals.map(m=><Pressable key={m.id} onPress={()=>selectMode?toggleMealSelection(m.id):editMeal(m)} style={[s.mealRow,selectMode&&selectedIds.includes(m.id)&&{backgroundColor:"#E7F0E2"}]}>
            <View style={{flex:1}}><Text style={s.mealName}>{m.name}</Text><Text style={s.mealMeta}>{m.grams?fmt(m.grams)+" г · ":""}Б {fmt(m.protein)} · Ж {fmt(m.fat)} · У {fmt(m.carbs)}</Text></View>
            <View style={{alignItems:"flex-end"}}><Text style={s.mealKcal}>{fmt(m.kcal)} ккал</Text>{selectMode?<Text style={s.link}>{selectedIds.includes(m.id)?"☑":"□"}</Text>:<Text style={s.remove}>Изменить</Text>}</View>
          </Pressable>)}
        </View>;
      })}
      {filter==="my"&&visibleMeals.length===0&&<Text style={s.empty}>В дневнике пока нет записей с моими продуктами.</Text>}
      {selectMode&&<View style={s.actions}><Action label={selectedIds.length===visibleMeals.length?"Снять выбор":"Выбрать всё"} onPress={()=>setSelectedIds(selectedIds.length===visibleMeals.length?[]:visibleMeals.map(m=>m.id))}/><Action label={`Удалить выбранное · ${selectedIds.length}`} onPress={deleteSelected}/></View>}
    </View>

    <Modal visible={planOpen} transparent animationType="slide" onRequestClose={()=>setPlanOpen(false)}>
      <View style={s.modalRoot}><Pressable style={s.scrim} onPress={()=>setPlanOpen(false)}/><View style={s.sheet}>
        <View style={s.handle}/><View style={s.modalHeader}><Text style={s.modalTitle}>Идеи меню на день</Text><Pressable onPress={()=>setPlanOpen(false)}><Text style={s.close}>✕</Text></Pressable></View>
        <Text style={s.hint}>Подборка из бюджетной библиотеки. Это идеи блюд, а не персональная норма калорий.</Text>
        <ScrollView>{dayPlan.map(recipe=><View key={recipe.id} style={s.foodRow}><View style={{flex:1}}><Text style={s.foodName}>{recipe.emoji} {recipe.name}</Text><Text style={s.foodMeta}>{recipe.category} · {recipe.minutes} мин · Б {fmt(recipe.protein)} · Ж {fmt(recipe.fat)} · У {fmt(recipe.carbs)}</Text></View><Text style={s.foodKcal}>{fmt(recipe.kcal)} ккал</Text></View>)}</ScrollView>
        <Text style={s.preview}>Всего: {fmt(dayPlan.reduce((sum,r)=>sum+r.kcal,0))} ккал</Text>
        <Pressable style={s.primary} onPress={addDayPlan}><Text style={s.primaryText}>Добавить все блюда в дневник</Text></Pressable>
      </View></View>
    </Modal>
    <Modal visible={modal} transparent animationType="slide" onRequestClose={closeFoodModal}>
      <View style={s.modalRoot}><Pressable style={s.scrim} onPress={closeFoodModal}/><View style={s.sheet}>
        <View style={s.handle}/><View style={s.modalHeader}><Text style={s.modalTitle}>{editingMeal?"Запись дневника":"Добавить еду"}</Text><Pressable accessibilityRole="button" accessibilityLabel="Закрыть окно добавления еды" hitSlop={18} onPress={closeFoodModal} style={s.closeButton}><Text style={s.close}>✕</Text></Pressable></View>
        <ScrollView keyboardShouldPersistTaps="always" keyboardDismissMode="on-drag" removeClippedSubviews={false}>
          <View style={s.modeRow}>{([{v:"search",l:"🔎 Каталог"},{v:"custom",l:"✍️ Свой продукт"},{v:"my",l:"💙 Мои"}] as const).map(m=><Pressable key={m.v} onPress={()=>{setMode(m.v);setSelected(null)}} style={[s.mode,m.v===mode&&s.modeOn]}><Text style={[s.modeText,m.v===mode&&s.modeTextOn]}>{m.l}</Text></Pressable>)}</View>
          {!selected&&mode==="search"&&<>
            <TextInput key="catalog-search" value={query} onChangeText={(value)=>setQuery(value)} placeholder="Поиск: яблоко, рис, борщ…" autoCorrect={false} autoCapitalize="none" returnKeyType="search" onSubmitEditing={()=>Keyboard.dismiss()} style={s.input}/>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.catRow}>{FOOD_CATEGORIES.map(c=><Pressable key={c} onPress={()=>setCategory(c)} style={[s.cat,category===c&&s.catOn]}><Text style={[s.catText,category===c&&s.catTextOn]}>{c}</Text></Pressable>)}</ScrollView>
            <Text style={s.hint}>Встроенный каталог: {FOOD_CATALOG.length.toLocaleString("ru-RU")} продуктов. Значения справочные — приоритет у этикетки.</Text>
            {query.trim().length>0&&<Text style={s.hint}>Найдено: {searchResults.length}</Text>}
            {searchResults.map(f=><Pressable key={f.id} accessibilityRole="button" onPress={()=>selectFood(f)} style={s.foodRow}><View style={{flex:1}}><Text style={s.foodName}>{f.name}</Text><Text style={s.foodMeta}>{f.brand||f.category} · Б {fmt(f.protein)} · Ж {fmt(f.fat)} · У {fmt(f.carbs)} на 100 г · {f.source}</Text></View><Text style={s.foodKcal}>{fmt(f.kcal)}</Text></Pressable>)}
            {query.trim()&&!searchResults.length&&<Text style={s.empty}>Ничего не найдено. Попробуй другое написание или создай свой продукт.</Text>}
          </>}
          {!selected&&mode==="my"&&<>
            <TextInput key="my-food-search" value={query} onChangeText={(value)=>setQuery(value)} placeholder="Найти мой продукт…" autoCorrect={false} returnKeyType="search" onSubmitEditing={()=>Keyboard.dismiss()} style={s.input}/>
            {myResults.map(f=><Pressable key={f.id} onPress={()=>selectFood(f)} style={s.foodRow}><View style={{flex:1}}><Text style={s.foodName}>{f.name}</Text><Text style={s.foodMeta}>Мой продукт · Б {fmt(f.protein)} · Ж {fmt(f.fat)} · У {fmt(f.carbs)}</Text></View><Text style={s.foodKcal}>{fmt(f.kcal)}</Text></Pressable>)}
            {!myResults.length&&<Text style={s.empty}>Список пуст. Добавь свой продукт.</Text>}
          </>}
          {!selected&&mode==="custom"&&<View>
            <Text style={s.fieldLabel}>Название продукта</Text><TextInput value={customName} onChangeText={setCustomName} style={s.input} placeholder="Например, йогурт с упаковки"/>
            <Text style={s.fieldLabel}>На 100 г · калории</Text><TextInput value={customKcal} onChangeText={setCustomKcal} keyboardType="decimal-pad" style={s.input} placeholder="Ккал"/>
            <View style={s.two}><Field label="Белки, г" value={customProtein} onChangeText={setCustomProtein}/><Field label="Жиры, г" value={customFat} onChangeText={setCustomFat}/></View>
            <View style={s.two}><Field label="Углеводы, г" value={customCarbs} onChangeText={setCustomCarbs}/><Field label="Клетчатка, г · необязательно" value={customFiber} onChangeText={setCustomFiber}/></View>
            <Pressable style={s.primary} onPress={addCustomFood}><Text style={s.primaryText}>Сохранить продукт и продолжить</Text></Pressable>
          </View>}
          {selected&&<View>
            <Text style={s.selectedName}>{selected.name}</Text>
            <Text style={s.hint}>Пищевая ценность на 100 г: {fmt(selected.kcal)} ккал · Б {fmt(selected.protein)} · Ж {fmt(selected.fat)} · У {fmt(selected.carbs)} · клетчатка {selected.fiber===null?"нет данных":`${fmt(selected.fiber)} г`}</Text>
            <Text style={s.fieldLabel}>Количество, {"pieceGrams" in selected && selected.pieceGrams ? (selected.pieceName || "шт.") : "г"}</Text><TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" style={s.input}/>
            <Text style={s.fieldLabel}>Приём пищи</Text><View style={s.modeRow}>{mealTypes.map(t=><Pressable key={t} onPress={()=>setMealType(t)} style={[s.mode,mealType===t&&s.modeOn]}><Text style={[s.modeText,mealType===t&&s.modeTextOn]}>{t}</Text></Pressable>)}</View>
            <Text style={s.fieldLabel}>Дата</Text><View style={s.dateEditRow}><Text style={s.dateEditText}>{new Date(date+"T12:00:00").toLocaleDateString("ru-RU",{day:"2-digit",month:"2-digit",year:"numeric"})}</Text></View>
            <Text style={s.preview}>{Number.isFinite(parse(amount))&&parse(amount)>0?fmt(selected.kcal*(("pieceGrams" in selected&&selected.pieceGrams?parse(amount)*selected.pieceGrams:parse(amount))/100)):"—"} ккал · порция {amount||"0"} {"pieceGrams" in selected && selected.pieceGrams ? (selected.pieceName || "шт.") : "г"}</Text>
            <Pressable style={s.primary} onPress={addSelected}><Text style={s.primaryText}>{editingMeal?"💾 Сохранить изменения":"Добавить в дневник"}</Text></Pressable>
            {editingMeal&&<Pressable style={s.deleteEdit} onPress={()=>removeMeal(editingMeal.id)}><Text style={s.deleteEditText}>🗑 Удалить запись</Text></Pressable>}
            <Pressable style={s.back} onPress={()=>setSelected(null)}><Text style={s.link}>← Вернуться к каталогу</Text></Pressable>
          </View>}
        </ScrollView>
      </View></View>
    </Modal>
  </View>;
}

function Macro({label,value,color}:{label:string;value:number|null;color:string}) {
  return <View style={s.macro}><View style={s.macroHead}><Text style={s.macroLabel}>{label}</Text><Text style={s.macroValue}>{value===null?"—":`${fmt(value)} г`}</Text></View><View style={s.track}><View style={[s.fill,{width:`${Math.min(100,(value??0)/120*100)}%`,backgroundColor:color}]}/></View></View>;
}
function Action({label,onPress}:{label:string;onPress:()=>void}) { return <Pressable onPress={onPress} style={s.action}><Text style={s.actionText}>{label}</Text></Pressable>; }
function Field({label,value,onChangeText}:{label:string;value:string;onChangeText:(v:string)=>void}) { return <View style={{flex:1}}><Text style={s.fieldLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} keyboardType="decimal-pad" style={s.input}/></View>; }

const s=StyleSheet.create({
  wrap:{gap:12},header:{paddingTop:8,paddingBottom:2},kicker:{color:"#5E9A64",fontSize:9,fontWeight:"900",letterSpacing:1.2},title:{color:dark,fontFamily:"Georgia",fontSize:30,fontWeight:"700",marginTop:4},sub:{color:muted,fontSize:12,lineHeight:18,marginTop:4},
  card:{backgroundColor:card,borderWidth:1,borderColor:line,borderRadius:20,padding:14},dateRow:{flexDirection:"row",alignItems:"center"},dateArrow:{width:38,height:38,borderRadius:12,backgroundColor:paper,alignItems:"center",justifyContent:"center"},arrow:{fontSize:25,color:T},dateLabel:{fontSize:14,color:dark,fontWeight:"900",textTransform:"capitalize"},dateSub:{fontSize:10,color:muted,textTransform:"capitalize",marginTop:3},link:{color:T,fontSize:11,fontWeight:"900",paddingVertical:6},totalsHero:{alignItems:"center",paddingVertical:13,marginTop:5,backgroundColor:"#EEF3E9",borderRadius:15},totalKcal:{color:dark,fontSize:31,fontWeight:"900"},totalUnit:{fontSize:13},totalHint:{color:muted,fontSize:10,marginTop:2},
  macro:{marginTop:10},macroHead:{flexDirection:"row",justifyContent:"space-between"},macroLabel:{color:dark,fontSize:11,fontWeight:"800"},macroValue:{color:muted,fontSize:10,fontWeight:"800"},track:{height:7,backgroundColor:paper,borderRadius:6,overflow:"hidden",marginTop:5},fill:{height:7,borderRadius:6},actions:{flexDirection:"row",gap:8,marginTop:12},action:{flex:1,backgroundColor:paper,borderRadius:10,padding:9,alignItems:"center"},actionText:{color:T,fontSize:9,fontWeight:"800"},busy:{flexDirection:"row",gap:8,alignItems:"center",marginTop:10},hint:{color:muted,fontSize:10,lineHeight:15,marginTop:7},save:{color:T,fontSize:9,marginTop:8},
  mealSection:{borderTopWidth:1,borderTopColor:line,marginTop:8,paddingTop:9},mealSectionHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginBottom:8},mealSectionTitle:{color:dark,fontSize:15,fontWeight:"900"},addMealButton:{width:34,height:34,borderRadius:10,backgroundColor:paper,borderWidth:1,borderColor:line,alignItems:"center",justifyContent:"center"},addMealButtonText:{color:T,fontSize:22},emptyMeal:{borderWidth:1,borderStyle:"dashed",borderColor:line,borderRadius:13,padding:12,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},emptyMealText:{color:muted,fontSize:12,fontWeight:"700"},smallAdd:{backgroundColor:card,borderWidth:1,borderColor:line,borderRadius:9,paddingHorizontal:10,paddingVertical:8},smallAddText:{color:T,fontSize:10,fontWeight:"900"},smallPlan:{backgroundColor:"#E5B04E",borderRadius:9,paddingHorizontal:10,paddingVertical:8},smallPlanText:{color:"#513A13",fontSize:10,fontWeight:"900"},dateEditRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",backgroundColor:card,borderRadius:11,borderWidth:1,borderColor:line,paddingHorizontal:10,marginTop:5},dateEditButton:{paddingHorizontal:10},dateEditText:{color:dark,fontSize:13,fontWeight:"800",paddingVertical:11},deleteEdit:{alignItems:"center",padding:12,marginTop:8,backgroundColor:"#F8E3E2",borderRadius:12},deleteEditText:{color:"#A34848",fontSize:11,fontWeight:"900"},sectionHead:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},cardTitle:{color:dark,fontSize:15,fontWeight:"900"},filters:{gap:6,paddingVertical:10},filter:{paddingHorizontal:10,paddingVertical:8,borderRadius:10,backgroundColor:paper},filterOn:{backgroundColor:T},filterText:{fontSize:9,color:muted,fontWeight:"800"},filterTextOn:{color:"#fff"},empty:{color:muted,fontSize:11,lineHeight:17,paddingVertical:14},mealRow:{flexDirection:"row",alignItems:"center",gap:8,borderTopWidth:1,borderTopColor:line,paddingVertical:11},mealName:{color:dark,fontSize:12,fontWeight:"900"},mealMeta:{color:muted,fontSize:9,marginTop:4},mealKcal:{color:T,fontSize:11,fontWeight:"900"},remove:{color:"#A55B50",fontSize:9,fontWeight:"800",marginTop:5},
  modalRoot:{flex:1,justifyContent:"flex-end"},scrim:{...StyleSheet.absoluteFill,backgroundColor:"rgba(11,30,22,.55)"},sheet:{maxHeight:"92%",backgroundColor:paper,borderTopLeftRadius:24,borderTopRightRadius:24,padding:16,paddingBottom:28},handle:{width:42,height:5,borderRadius:4,backgroundColor:line,alignSelf:"center",marginBottom:12},modalHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},modalTitle:{fontFamily:"Georgia",fontSize:23,color:dark,fontWeight:"700"},close:{fontSize:22,color:muted,padding:8},closeButton:{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center",zIndex:20,elevation:8},modeRow:{flexDirection:"row",gap:5,flexWrap:"wrap",marginVertical:12},mode:{paddingHorizontal:10,paddingVertical:9,borderRadius:10,backgroundColor:card,borderWidth:1,borderColor:line},modeOn:{backgroundColor:T,borderColor:T},modeText:{fontSize:9,color:muted,fontWeight:"900"},modeTextOn:{color:"#fff"},input:{backgroundColor:card,borderWidth:1,borderColor:line,borderRadius:11,paddingHorizontal:12,paddingVertical:11,color:dark,fontSize:13,marginTop:6},catRow:{gap:5,paddingVertical:9},cat:{paddingHorizontal:9,paddingVertical:7,borderRadius:9,backgroundColor:card},catOn:{backgroundColor:"#DCE8D8"},catText:{color:muted,fontSize:9,fontWeight:"800"},catTextOn:{color:T},foodRow:{flexDirection:"row",alignItems:"center",paddingVertical:10,borderBottomWidth:1,borderBottomColor:line,gap:8},foodName:{color:dark,fontSize:11,fontWeight:"800"},foodMeta:{color:muted,fontSize:9,marginTop:3},foodKcal:{color:T,fontSize:12,fontWeight:"900"},fieldLabel:{color:muted,fontSize:9,fontWeight:"900",letterSpacing:.5,marginTop:11,textTransform:"uppercase"},two:{flexDirection:"row",gap:8},primary:{backgroundColor:T,borderRadius:12,padding:13,alignItems:"center",marginTop:16},primaryText:{color:"#fff",fontSize:11,fontWeight:"900"},selectedName:{color:dark,fontSize:17,fontWeight:"900",marginTop:10},preview:{color:T,fontSize:14,fontWeight:"900",textAlign:"center",marginTop:14},back:{alignItems:"center",marginTop:7},
});
