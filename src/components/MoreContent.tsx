import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import type { Dispatch, SetStateAction } from "react";
import { AppData, normalizeAppData, saveAppData } from "../lib/appData";
import { getMyProfile, getSavedToken, saveMyProfile } from "../lib/auth";
import { getDailyRange, saveDailyData } from "../lib/daily";
import { getProgress, saveProgress } from "../lib/progress";
import { BUDGET_RECIPES, BudgetRecipe } from "../lib/budgetRecipes";
import { DailyData, DailyMeal } from "../lib/daily";

type Props = {
  data: AppData; onChange: Dispatch<SetStateAction<AppData>>; day: DailyData;
  onDayChange: Dispatch<SetStateAction<DailyData>>; onProfile: () => void; onLogout: () => void;
  profileName: string; visible: boolean;
};
type Page = "home" | "plan" | "coach" | "settings" | "recipes" | "recipe" | "shopping" | "reminders" | "guide" | "backup" | "week";
const green="#1B5138", dark="#0F2E22", paper="#F3EDE2", card="#FBF8F1", line="#DDD3BF", muted="#657268";
const id=()=>`${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
const fmt=(n:number)=>Math.round(n).toLocaleString("ru-RU");
const todayKey=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
const exportFromKey=()=>{const d=new Date();d.setFullYear(d.getFullYear()-10);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};

export default function MoreContent({data,onChange,day,onDayChange,onProfile,onLogout,profileName,visible}:Props) {
  const [page,setPage]=useState<Page>("home");
  const [goalTitle,setGoalTitle]=useState(""); const [goalTarget,setGoalTarget]=useState("10"); const [goalUnit,setGoalUnit]=useState("раз");
  const [taskTitle,setTaskTitle]=useState("");
  const [shopName,setShopName]=useState(""); const [shopAmount,setShopAmount]=useState("1");
  const [remLabel,setRemLabel]=useState("Проверить, хочется ли пить"); const [remTime,setRemTime]=useState("12:00");
  const [habitLabel,setHabitLabel]=useState(""); const [habitEmoji,setHabitEmoji]=useState("🌿");
  const [recipeQuery,setRecipeQuery]=useState(""); const [recipeCategory,setRecipeCategory]=useState("Все");
  const [selectedRecipe,setSelectedRecipe]=useState<BudgetRecipe|null>(null);
  const [recipePortionGrams,setRecipePortionGrams]=useState("");
  const [recipeYieldGrams,setRecipeYieldGrams]=useState("");
  const [favoritesOnly,setFavoritesOnly]=useState(false);
  const [weekMenu,setWeekMenu]=useState<BudgetRecipe[]>([]);
  const [coachText,setCoachText]=useState(""); const [coachReply,setCoachReply]=useState("Привет! 🌿 Я могу подсказать про питание, воду, привычки, сон и движение. Спроси, что тебя интересует.");
  const [backupText,setBackupText]=useState("");
  const lastReminder=useRef<Record<string,string>>({});

  useEffect(()=>{
    const timer=setInterval(()=>{
      const now=new Date(),time=`${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`,dayKey=`${now.getFullYear()}-${now.getMonth()+1}-${now.getDate()}`;
      for(const reminder of data.reminders){
        if(reminder.enabled&&reminder.time===time&&lastReminder.current[reminder.id]!==dayKey){
          lastReminder.current[reminder.id]=dayKey;
          Alert.alert("🌿 ПУТЬ · Напоминание",reminder.label);
        }
      }
    },15000);
    return ()=>clearInterval(timer);
  },[data.reminders]);

  const filteredRecipes=useMemo(()=>BUDGET_RECIPES.filter(r=>(recipeCategory==="Все"||r.category===recipeCategory)&&(!recipeQuery.trim()||r.name.toLocaleLowerCase("ru").includes(recipeQuery.toLocaleLowerCase("ru")))&&(!favoritesOnly||data.favorites.includes(r.id))),[recipeCategory,recipeQuery,data.favorites,favoritesOnly]);
  const openGoals=data.goals.filter(g=>!g.done&&g.current<g.target).length;
  const openTasks=data.tasks.filter(t=>!t.done).length;
  const unchecked=data.shoppingList.filter(x=>!x.checked).length;

  function generateWeekMenu(){
    const groups=["breakfast","lunch","dinner"];
    const next:BudgetRecipe[]=[];
    for(let d=0;d<7;d++)for(let m=0;m<groups.length;m++){
      const pool=BUDGET_RECIPES.filter(r=>r.meal===groups[m]);
      if(pool.length)next.push(pool[(d*3+m*7)%pool.length]);
    }
    setWeekMenu(next);nav("week");
  }
  function addWeekShopping(){
    const ingredientCount = weekMenu.reduce((count, recipe) => count + recipe.ingredients.length, 0);
    if (data.shoppingList.length + ingredientCount > 1000) {
      Alert.alert("Лимит покупок", "Список покупок близок к лимиту в 1000 позиций. Удали лишнее перед добавлением меню.");
      return;
    }
    onChange(p=>{
      const list=[...p.shoppingList];
      for(const recipe of weekMenu)for(const ingredient of recipe.ingredients){
        const index=list.findIndex(x=>!x.checked&&x.name===ingredient.name&&x.unit===ingredient.unit);
        if(index>=0)list[index]={...list[index],amount:list[index].amount+ingredient.amount};
        else list.push({id:id(),name:ingredient.name,amount:ingredient.amount,unit:ingredient.unit,checked:false,emoji:ingredient.emoji});
      }
      return {...p,shoppingList:list};
    });
    Alert.alert("Список обновлён","Ингредиенты меню на 7 дней добавлены в покупки.");
  }
  function addGoal(){
    const target=Number(goalTarget.replace(",","."));
    if(!goalTitle.trim() || goalTitle.trim().length > 100 || !Number.isFinite(target) || target <= 0 || target > 1_000_000 || goalUnit.trim().length > 20){
      Alert.alert("Проверь цель","Укажи название до 100 символов, единицу до 20 символов и значение от 0 до 1 000 000.");
      return;
    }
    if(data.goals.length >= 100){Alert.alert("Лимит целей","Можно сохранить до 100 целей.");return;}
    onChange(p=>({...p,goals:[...p.goals,{id:id(),title:goalTitle.trim(),category:"Личное",unit:goalUnit.trim()||"раз",current:0,target,done:false}]}));
    setGoalTitle("");setGoalTarget("10");
  }
  function addTask(){
    if(!taskTitle.trim())return;
    if(taskTitle.trim().length>120){Alert.alert("Слишком длинная задача","Название задачи должно быть не длиннее 120 символов.");return;}
    if(data.tasks.length>=500){Alert.alert("Лимит задач","Можно сохранить до 500 небольших шагов.");return;}
    onChange(p=>({...p,tasks:[...p.tasks,{id:id(),title:taskTitle.trim(),done:false}]}));setTaskTitle("");
  }
  function addShopping(name=shopName,amount=Number(shopAmount),unit="шт.",emoji="🛒"){
    if(!name.trim()||name.trim().length>120||!Number.isFinite(amount)||amount<=0||amount>100_000)return;
    if(data.shoppingList.length>=1000){Alert.alert("Лимит покупок","Можно сохранить до 1000 позиций в списке покупок.");return;}
    onChange(p=>({...p,shoppingList:[...p.shoppingList,{id:id(),name:name.trim(),amount,unit,checked:false,emoji}]}));
    setShopName("");setShopAmount("1");
  }
  function addRecipeToShopping(recipe:BudgetRecipe){
    if (data.shoppingList.length + recipe.ingredients.length > 1000) {
      Alert.alert("Лимит покупок", "Освободи место в списке: максимум 1000 позиций.");
      return;
    }
    onChange(p=>{
      const list=[...p.shoppingList];
      for(const ingredient of recipe.ingredients){
        const foundIndex=list.findIndex(x=>!x.checked&&x.name===ingredient.name&&x.unit===ingredient.unit);
        if(foundIndex>=0) list[foundIndex]={...list[foundIndex],amount:list[foundIndex].amount+ingredient.amount};
        else list.push({id:id(),name:ingredient.name,amount:ingredient.amount,unit:ingredient.unit,checked:false,emoji:ingredient.emoji});
      }
      return {...p,shoppingList:list};
    });
    Alert.alert("Список обновлён","Ингредиенты рецепта добавлены в покупки.");
  }
  function openRecipe(recipe:BudgetRecipe){
    setSelectedRecipe(recipe);
    setRecipePortionGrams("");
    const ingredientMass = recipe.ingredients.reduce((n,x)=>n+x.amount,0);
    setRecipeYieldGrams(String(Math.round(ingredientMass + recipe.addedWaterGrams)));
    nav("recipe");
  }
  function addRecipeToDiary(recipe:BudgetRecipe){
    const fullGrams=Number(recipeYieldGrams.replace(",","."));
    const eatenGrams=Number(recipePortionGrams.replace(",","."));
    if (!Number.isFinite(fullGrams) || fullGrams <= 0 || fullGrams > 10000) {
      Alert.alert("Проверь выход блюда", "Укажи массу всего приготовленного блюда от 1 до 10 000 г.");
      return;
    }
    if(!Number.isFinite(eatenGrams)||eatenGrams<=0||eatenGrams>fullGrams){
      Alert.alert("Проверь порцию","Порция должна быть больше нуля и не превышать массу всего приготовленного блюда.");
      return;
    }
    if (day.meals.length >= 100) {
      Alert.alert("Лимит записей", "В одном дне можно сохранить не более 100 записей питания.");
      return;
    }
    const ratio=eatenGrams/fullGrams;
    const meal:DailyMeal={id:id(),name:recipe.name,kcal:recipe.kcal*ratio,protein:recipe.protein*ratio,fat:recipe.fat*ratio,carbs:recipe.carbs*ratio,fiber:recipe.fiber*ratio,meal:recipe.meal==="breakfast"?"Завтрак":recipe.meal==="lunch"?"Обед":recipe.meal==="dinner"?"Ужин":"Перекус",createdAt:Date.now(),grams:eatenGrams,unit:"г",foodId:recipe.id};
    if (meal.kcal > 5000 || meal.protein > 500 || meal.fat > 500 || meal.carbs > 500 || meal.fiber > 500) {
      Alert.alert("Проверь порцию", "Пищевая ценность одной записи превышает допустимый предел.");
      return;
    }
    onDayChange(p=>({...p,meals:[...p.meals,meal]}));
    Alert.alert("Добавлено в дневник", `Записана порция ${fmt(eatenGrams)} г. Пищевая ценность рассчитана пропорционально.`);
  }
  function addReminder(){
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(remTime)||!remLabel.trim()||remLabel.trim().length>80){Alert.alert("Проверь напоминание","Укажи текст до 80 символов и время в формате ЧЧ:ММ.");return;}
    if(data.reminders.length>=50){Alert.alert("Лимит напоминаний","Можно сохранить до 50 напоминаний.");return;}
    onChange(p=>({...p,reminders:[...p.reminders,{id:id(),label:remLabel.trim(),time:remTime,enabled:true}].sort((a,b)=>a.time.localeCompare(b.time))}));
  }
  function addHabit(){
    if(!habitLabel.trim())return;
    if(habitLabel.trim().length>60 || habitEmoji.trim().length>12){Alert.alert("Проверь привычку","Название должно быть до 60 символов, а эмодзи — до 12 символов.");return;}
    if(data.customHabits.length>=30){Alert.alert("Лимит привычек","Можно добавить до 30 собственных привычек.");return;}
    onChange(p=>({...p,customHabits:[...p.customHabits,{id:id(),label:habitLabel.trim(),emoji:habitEmoji.trim()||"🌿"}]}));setHabitLabel("");
  }
  async function exportBackup(){
    try{
      const token=await getSavedToken();if(!token)throw new Error("Войди в аккаунт снова.");
      const [daily,progress]=await Promise.all([getDailyRange(token,exportFromKey(),todayKey()),getProgress(token)]);
      const payload={app:"ПУТЬ",version:2,createdAt:new Date().toISOString(),appData:data,dailyEntries:daily.entries,progressData:progress.data};
      await Share.share({title:"Резервная копия ПУТЬ",message:JSON.stringify(payload)});
    }catch(e){Alert.alert("Не удалось создать копию",e instanceof Error?e.message:"Проверь интернет и попробуй ещё раз.");}
  }
  async function exportCsv(){
    try{
      const token=await getSavedToken();if(!token)throw new Error("Войди в аккаунт снова.");
      const daily=await getDailyRange(token,exportFromKey(),todayKey());
      const rows=[["Дата","Приём","Продукт","Граммы","Ккал","Белки","Жиры","Углеводы","Клетчатка"]];
      for(const entry of daily.entries)for(const m of entry.data.meals)rows.push([entry.date,m.meal,m.name,String(m.grams||""),String(m.kcal),String(m.protein),String(m.fat),String(m.carbs),m.fiber == null ? "" : String(m.fiber)]);
      const csv=rows.map(row=>row.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(";")).join("\n");
      await Share.share({title:"Дневник питания CSV",message:csv});
    }catch(e){Alert.alert("Не удалось экспортировать",e instanceof Error?e.message:"Проверь интернет.");}
  }
  async function importBackup(){
    try{
      const parsed=JSON.parse(backupText);
      const next=parsed.appData||parsed;
      if(!next||!Array.isArray(next.goals)||!Array.isArray(next.shoppingList)||!next.settings||typeof next.settings!=="object"||Array.isArray(next.settings))throw new Error("Формат файла не распознан или файл повреждён.");
      const merged=normalizeAppData(next);
      const token=await getSavedToken();if(!token)throw new Error("Войди в аккаунт снова.");
      await saveAppData(token,merged);
      onChange(merged);
      if(Array.isArray(parsed.dailyEntries)){
        for(const entry of parsed.dailyEntries){
          if(entry?.date&&entry?.data)await saveDailyData(token,entry.date,entry.data);
        }
        const todayEntry=parsed.dailyEntries.find((x:any)=>x.date===todayKey());
        if(todayEntry?.data)onDayChange({...todayEntry.data});
      }else if(parsed.today&&Array.isArray(parsed.today.meals)){onDayChange({...parsed.today});}
      if(parsed.progressData)await saveProgress(token,parsed.progressData);
      setBackupText("");Alert.alert("Восстановлено","Настройки, дневник, прогресс и список покупок загружены.");
    }catch(e){Alert.alert("Не удалось восстановить",e instanceof Error?e.message:"Проверь JSON и подключение.");}
  }
  function askCoach(){
    const q=coachText.trim().toLocaleLowerCase("ru");if(!q)return;
    let answer="Расскажи чуть подробнее. Начни с одного небольшого шага — этого достаточно.";
    if(/вод|пить|жажд/.test(q))answer=`Сегодня отмечено ${fmt(day.waterMl)} мл воды. Можно добавить стакан, если хочется пить. Не нужно заставлять себя пить сверх потребности.`;
    else if(/белок|бжу|питани|калори/.test(q))answer=`В дневнике сегодня ${fmt(day.meals.reduce((a,m)=>a+m.kcal,0))} ккал. Белки, жиры и углеводы считаются по внесённым продуктам; личный ориентир можно настроить в профиле, если он доступен.`;
    else if(/привыч|цель|план/.test(q))answer=`Сейчас ${openGoals} активных целей и ${openTasks} незавершённых шагов. Выбери одну задачу, которую реально выполнить сегодня.`;
    else if(/сон|устал/.test(q))answer="Сон — часть восстановления. Попробуй выбрать постоянное время отхода ко сну и убрать экран немного раньше.";
    else if(/шаг|движ|спорт/.test(q))answer="Начни с комфортной прогулки. Важнее регулярность и самочувствие, а не обязательное выполнение идеальной цифры.";
    else if(/разнообраз|овощ|фрукт|бобов|цельноз|клетчат/.test(q))answer="ВОЗ выделяет четыре принципа здорового рациона: достаточность, баланс, умеренность и разнообразие. Состав питания зависит от возраста, активности, культуры, доступных продуктов и индивидуальных потребностей. Практический ориентир — разнообразные овощи и фрукты, бобовые, цельные злаки и подходящие источники белка; чрезмерное количество соли, свободных сахаров и нездоровых жиров стоит ограничивать. Это общая информация, а не персональное назначение.";
    else if(/сладк|срыв|переел|виноват/.test(q))answer="Один приём пищи не определяет весь путь. Не нужно наказывать себя ограничениями — просто вернись к обычному ритму.";
    setCoachReply(answer);setCoachText("");
  }

  const nav=(next:Page)=>setPage(next);
  const header=(title:string,subtitle?:string)=><View style={s.header}><Pressable onPress={()=>nav("home")}><Text style={s.back}>‹ Ещё</Text></Pressable><Text style={s.title}>{title}</Text>{!!subtitle&&<Text style={s.sub}>{subtitle}</Text>}</View>;
  return <View style={[s.wrap,!visible&&{display:"none"}]}>
    {page==="home"&&<>
      <View style={s.header}><Text style={s.kicker}>ТВОЁ ПРОСТРАНСТВО</Text><Text style={s.title}>Ещё</Text><Text style={s.sub}>Дополнительные разделы и инструменты.</Text></View>
      <View style={s.summary}><Text style={s.summaryText}>Привет, {profileName || "друг"} 🌿</Text><Text style={s.summarySub}>{openGoals} активных целей · {openTasks} небольших шагов · {unchecked} покупок осталось</Text></View>
      <Menu title="🎯 Мой план" subtitle="Цели, небольшие шаги и движение к результату" onPress={()=>nav("plan")}/>
      <Menu title="💬 Подсказки" subtitle="Короткие ответы по встроенным правилам, без нейросети" onPress={()=>nav("coach")}/>
      <Menu title="⚙️ Настройки и данные" subtitle="Профиль, оформление, привычки и перенос данных" onPress={()=>nav("settings")}/>
      <Menu title="🥘 Бюджетные рецепты" subtitle="200 вариантов простых блюд и меню на каждый день" onPress={()=>nav("recipes")}/>
      <Menu title={`🛒 Список покупок · ${unchecked}`} subtitle="Отмечай купленное и добавляй ингредиенты из рецептов" onPress={()=>nav("shopping")}/>
      <Menu title="🔔 Напоминания" subtitle="Напоминания внутри приложения, пока оно открыто" onPress={()=>nav("reminders")}/>
      <Menu title="🧭 Как пользоваться" subtitle="Короткое знакомство с разделами приложения" onPress={()=>nav("guide")}/>
      <Menu title="📦 Резервная копия и экспорт" subtitle="JSON-копия и CSV-дневник" onPress={()=>nav("backup")}/>
      <Pressable onPress={onProfile} style={s.profileButton}><Text style={s.profileText}>Личный профиль и цель →</Text></Pressable>
      <Pressable onPress={onLogout} style={s.logout}><Text style={s.logoutText}>Выйти из аккаунта</Text></Pressable>
    </>}
    {page==="plan"&&<>{header("Мой план","Небольшие измеримые шаги важнее длинного списка.")}<View style={s.card}><Text style={s.cardTitle}>Новая цель</Text><TextInput style={s.input} value={goalTitle} onChangeText={setGoalTitle} placeholder="Например, больше гулять"/><View style={s.row}><TextInput style={s.inputFlex} value={goalTarget} onChangeText={setGoalTarget} keyboardType="decimal-pad" placeholder="Цель"/><TextInput style={s.inputFlex} value={goalUnit} onChangeText={setGoalUnit} placeholder="Единица"/></View><Primary label="Добавить цель" onPress={addGoal}/></View>{data.goals.map(g=><View key={g.id} style={s.card}><Text style={s.cardTitle}>{g.done?"✓ ":""}{g.title}</Text><Text style={s.sub}>{fmt(g.current)} / {fmt(g.target)} {g.unit}</Text><View style={s.track}><View style={[s.fill,{width:`${Math.min(100,g.current/g.target*100)}%`}]}/></View><View style={s.row}><Small label="+1" onPress={()=>onChange(p=>({...p,goals:p.goals.map(x=>x.id===g.id?{...x,current:Math.min(x.target,x.current+1),done:x.current+1>=x.target}:x)}))}/><Small label="Завершить" onPress={()=>onChange(p=>({...p,goals:p.goals.map(x=>x.id===g.id?{...x,done:true,current:x.target}:x)}))}/><Small label="Удалить" onPress={()=>onChange(p=>({...p,goals:p.goals.filter(x=>x.id!==g.id)}))}/></View></View>)}<View style={s.card}><Text style={s.cardTitle}>Небольшие шаги</Text><View style={s.row}><TextInput style={s.inputFlex} value={taskTitle} onChangeText={setTaskTitle} placeholder="Что можно сделать?"/><Primary label="＋" onPress={addTask}/></View>{data.tasks.map(t=><Pressable key={t.id} onPress={()=>onChange(p=>({...p,tasks:p.tasks.map(x=>x.id===t.id?{...x,done:!x.done}:x)}))} style={s.listRow}><Text style={s.check}>{t.done?"☑":"□"}</Text><Text style={[s.listText,t.done&&s.strike]}>{t.title}</Text><Pressable onPress={()=>onChange(p=>({...p,tasks:p.tasks.filter(x=>x.id!==t.id)}))}><Text style={s.remove}>×</Text></Pressable></Pressable>)}</View></>}
    {page==="coach"&&<>{header("Подсказки","Локальный помощник с короткими ответами.")}<View style={s.card}><Text style={s.cardTitle}>ПУТЬ · помощник</Text><Text style={s.reply}>{coachReply}</Text><TextInput style={s.input} value={coachText} onChangeText={setCoachText} placeholder="Спроси про воду, питание, сон…"/><Primary label="Отправить" onPress={askCoach}/><View style={s.row}>{["Вода","Белок","Привычки","Сон"].map(x=><Small key={x} label={x} onPress={()=>{setCoachText(x);}}/>)}</View></View></>}
    {page==="settings"&&<>{header("Настройки и данные","Часть настроек применяется сразу, изменения синхронизируются с аккаунтом.")}<View style={s.card}><Text style={s.cardTitle}>Внешний вид</Text><Text style={s.sub}>Настройки темы и акцента временно скрыты: сейчас они не меняют все карточки и разделы согласованно. Вернём выбор оформления после полной реализации во всём приложении.</Text><Text style={s.fieldLabel}>Личный ориентир воды, мл</Text><View style={s.row}><Small label="Не задавать" active={data.settings.waterGoalMl===null} onPress={()=>onChange(p=>({...p,settings:{...p.settings,waterGoalMl:null}}))}/><Small label="1500" active={data.settings.waterGoalMl===1500} onPress={()=>onChange(p=>({...p,settings:{...p.settings,waterGoalMl:1500}}))}/><Small label="2000" active={data.settings.waterGoalMl===2000} onPress={()=>onChange(p=>({...p,settings:{...p.settings,waterGoalMl:2000}}))}/><Small label="2500" active={data.settings.waterGoalMl===2500} onPress={()=>onChange(p=>({...p,settings:{...p.settings,waterGoalMl:2500}}))}/><Small label="3000" active={data.settings.waterGoalMl===3000} onPress={()=>onChange(p=>({...p,settings:{...p.settings,waterGoalMl:3000}}))}/></View><Text style={s.sub}>{data.settings.waterGoalMl===null?"Ориентир не задан. Можно просто отмечать выпитую воду.":`Выбранный ориентир: ${fmt(data.settings.waterGoalMl)} мл.`} Это настройка для наблюдения, а не медицинское назначение; потребности различаются.</Text><Primary label="Открыть личный профиль" onPress={onProfile}/></View><View style={s.card}><Text style={s.cardTitle}>Привычки на каждый день</Text><View style={s.row}><TextInput style={s.inputFlex} value={habitEmoji} onChangeText={setHabitEmoji} placeholder="🌿"/><TextInput style={s.inputFlex} value={habitLabel} onChangeText={setHabitLabel} placeholder="Название привычки"/></View><Primary label="Добавить привычку" onPress={addHabit}/>{data.customHabits.map(h=><View key={h.id} style={s.listRow}><Text style={s.listText}>{h.emoji} {h.label}</Text><Pressable onPress={()=>onChange(p=>({...p,customHabits:p.customHabits.filter(x=>x.id!==h.id)}))}><Text style={s.remove}>×</Text></Pressable></View>)}</View></>}
    {page==="recipes"&&<>{header("Бюджетные рецепты","200 идей · пищевая ценность рассчитана приблизительно по ингредиентам.")}<View style={s.row}><Small label="📅 Меню на 7 дней" onPress={generateWeekMenu}/><Small label={favoritesOnly?"★ Все рецепты":"☆ Избранное"} active={favoritesOnly} onPress={()=>setFavoritesOnly(v=>!v)}/></View><TextInput style={s.input} value={recipeQuery} onChangeText={setRecipeQuery} placeholder="Найти рецепт…"/><View style={s.row}>{["Все","Завтраки","Супы","Горячее","Салаты","Перекусы"].map(c=><Small key={c} label={c} active={recipeCategory===c} onPress={()=>setRecipeCategory(c)}/>)}</View>{filteredRecipes.map(r=><Pressable key={r.id} style={s.card} onPress={()=>{openRecipe(r);}}><View style={s.row}><Text style={s.recipeEmoji}>{r.emoji}</Text><View style={{flex:1}}><Text style={s.cardTitle}>{r.name}</Text><Text style={s.sub}>{r.category} · {r.minutes} мин · {r.costLevel===1?"экономно":"умеренно"} · {fmt(r.kcal)} ккал</Text></View><Text style={s.star}>{data.favorites.includes(r.id)?"★":"☆"}</Text></View><Pressable onPress={()=>onChange(p=>({...p,favorites:p.favorites.includes(r.id)?p.favorites.filter(x=>x!==r.id):[...p.favorites,r.id]}))}><Text style={s.link}>{data.favorites.includes(r.id)?"Убрать из избранного":"☆ В избранное"}</Text></Pressable></Pressable>)}</>}
    {page==="week"&&<>{header("Меню на 7 дней","21 блюдо из библиотеки бюджетных рецептов.")}{Array.from({length:7},(_,d)=><View key={d} style={s.card}><Text style={s.cardTitle}>День {d+1}</Text>{weekMenu.slice(d*3,d*3+3).map((r,i)=><View key={r.id} style={s.listRow}><Text style={s.recipeEmoji}>{r.emoji}</Text><View style={{flex:1}}><Text style={s.listText}>{["Завтрак","Обед","Ужин"][i]} · {r.name}</Text><Text style={s.sub}>{fmt(r.kcal)} ккал · {r.minutes} мин</Text></View><Pressable onPress={()=>{openRecipe(r);}}><Text style={s.link}>Открыть</Text></Pressable></View>)}</View>)}<Primary label="🛒 Добавить ингредиенты на неделю в покупки" onPress={addWeekShopping}/></>}
    {page==="recipe"&&selectedRecipe&&<>{header(selectedRecipe.name,`${selectedRecipe.category} · ${selectedRecipe.minutes} минут`)}<View style={s.card}><Text style={s.cardTitle}>Пищевая ценность всего рецепта · оценка</Text><Text style={s.sub}>{fmt(selectedRecipe.kcal)} ккал · Б {fmt(selectedRecipe.protein)} г · Ж {fmt(selectedRecipe.fat)} г · У {fmt(selectedRecipe.carbs)} г</Text><Text style={s.fieldLabel}>Вес всего готового блюда, г</Text><TextInput style={s.input} value={recipeYieldGrams} onChangeText={setRecipeYieldGrams} keyboardType="decimal-pad" placeholder="Взвесь готовое блюдо целиком"/><Text style={s.sub}>Начальная оценка учитывает ингредиенты и только точно указанную в рецепте воду ({fmt(selectedRecipe.addedWaterGrams)} мл). Лучше взвесить всё готовое блюдо: испарение и неуказанная жидкость меняют итоговую массу.</Text><Text style={s.fieldLabel}>Сколько ты съел(а)? · граммы</Text><TextInput style={s.input} value={recipePortionGrams} onChangeText={setRecipePortionGrams} keyboardType="decimal-pad" placeholder="Например, 250"/><Text style={s.fieldLabel}>Ингредиенты</Text>{selectedRecipe.ingredients.map(i=><Text key={i.id} style={s.listText}>{i.emoji} {i.name} — {fmt(i.amount)} {i.unit}</Text>)}<Text style={s.fieldLabel}>Приготовление</Text>{selectedRecipe.steps.map((x,i)=><Text key={i} style={s.listText}>{i+1}. {x}</Text>)}<Primary label="＋ Добавить в покупки" onPress={()=>addRecipeToShopping(selectedRecipe)}/><Primary label="🍽 Записать в дневник сегодня" onPress={()=>addRecipeToDiary(selectedRecipe)}/></View></>}
    {page==="shopping"&&<>{header("Список покупок",`${unchecked} осталось купить · ${data.shoppingList.length-unchecked} готово`)}<View style={s.card}><View style={s.row}><TextInput style={s.inputFlex} value={shopName} onChangeText={setShopName} placeholder="Название продукта"/><TextInput style={s.amountInput} value={shopAmount} onChangeText={setShopAmount} keyboardType="decimal-pad" placeholder="Кол."/><Primary label="＋" onPress={()=>addShopping()}/></View><View style={s.track}><View style={[s.fill,{width:`${data.shoppingList.length?(data.shoppingList.length-unchecked)/data.shoppingList.length*100:0}%`}]}/></View>{data.shoppingList.map(x=><View key={x.id} style={s.listRow}><Pressable onPress={()=>onChange(p=>({...p,shoppingList:p.shoppingList.map(y=>y.id===x.id?{...y,checked:!y.checked}:y)}))}><Text style={s.check}>{x.checked?"☑":"□"}</Text></Pressable><Text style={[s.listText,x.checked&&s.strike]}>{x.emoji||"🛒"} {x.name} · {fmt(x.amount)} {x.unit}</Text><Pressable onPress={()=>onChange(p=>({...p,shoppingList:p.shoppingList.filter(y=>y.id!==x.id)}))}><Text style={s.remove}>×</Text></Pressable></View>)}{data.shoppingList.length>0&&<Primary label="Удалить купленное" onPress={()=>onChange(p=>({...p,shoppingList:p.shoppingList.filter(x=>!x.checked)}))}/>}</View></>}
    {page==="reminders"&&<>{header("Напоминания","Срабатывают внутри приложения, когда оно открыто.")}<View style={s.card}><TextInput style={s.input} value={remLabel} onChangeText={setRemLabel} placeholder="Текст напоминания"/><TextInput style={s.input} value={remTime} onChangeText={setRemTime} placeholder="ЧЧ:ММ" keyboardType="numbers-and-punctuation"/><Primary label="Добавить напоминание" onPress={addReminder}/>{data.reminders.map(r=><View key={r.id} style={s.listRow}><Pressable onPress={()=>onChange(p=>({...p,reminders:p.reminders.map(x=>x.id===r.id?{...x,enabled:!x.enabled}:x)}))}><Text style={s.check}>{r.enabled?"🔔":"🔕"}</Text></Pressable><Text style={s.listText}>{r.time} · {r.label}</Text><Pressable onPress={()=>onChange(p=>({...p,reminders:p.reminders.filter(x=>x.id!==r.id)}))}><Text style={s.remove}>×</Text></Pressable></View>)}</View></>}
    {page==="guide"&&<>{header("Как пользоваться","Короткий обзор основных разделов.")}{[["🏠 Сегодня","Отмечай самочувствие, энергию, воду и привычки. Записывай еду по мере необходимости."],["🍽 Питание","Ищи продукты в каталоге, указывай порцию и смотри дневные итоги и историю."],["📊 Прогресс","Смотри на динамику веса, шагов, фото и регулярности."],["☰ Ещё","Веди цели, планируй покупки, используй рецепты и сохраняй резервные копии."]].map(([a,b])=><View key={a} style={s.card}><Text style={s.cardTitle}>{a}</Text><Text style={s.sub}>{b}</Text></View>)}<View style={s.card}><Text style={s.cardTitle}>О принципах питания</Text><Text style={s.sub}>ВОЗ выделяет четыре основы здорового рациона: достаточность, баланс, умеренность и разнообразие. Состав питания зависит от возраста, активности, культуры и доступных продуктов. В качестве общего ориентира можно сочетать овощи и фрукты, бобовые, цельные злаки и подходящие источники белка; чрезмерное количество соли, свободных сахаров и нездоровых жиров стоит ограничивать. Это образовательная справка, а не персональное назначение.</Text><Pressable onPress={()=>Linking.openURL("https://www.who.int/news-room/fact-sheets/detail/healthy-diet").catch(()=>Alert.alert("Не удалось открыть источник","Проверь подключение к интернету."))}><Text style={s.link}>Источник: ВОЗ · Здоровое питание ↗</Text></Pressable></View></>}
    {page==="backup"&&<>{header("Резервная копия и экспорт","Сохраняй копию отдельно от телефона.")}<View style={s.card}><Text style={s.cardTitle}>Резервная копия JSON</Text><Text style={s.sub}>Копия содержит настройки, цели, список покупок, историю дневника и прогресс, включая добавленные фотографии. Перед отправкой проверь, кому передаёшь файл: в нём могут быть личные данные.</Text><Primary label="Поделиться резервной копией" onPress={exportBackup}/><Text style={s.fieldLabel}>Восстановить из JSON</Text><TextInput style={[s.input,s.multiline]} multiline value={backupText} onChangeText={setBackupText} placeholder="Вставь сюда содержимое JSON-копии"/><Primary label="Восстановить данные" onPress={importBackup}/></View><View style={s.card}><Text style={s.cardTitle}>Экспорт дневника CSV</Text><Text style={s.sub}>Экспортирует историю записей питания в CSV для таблиц.</Text><Primary label="Поделиться CSV" onPress={exportCsv}/></View></>}
  </View>;
}

function Menu({title,subtitle,onPress}:{title:string;subtitle:string;onPress:()=>void}){return <Pressable style={s.menu} onPress={onPress}><View style={{flex:1}}><Text style={s.cardTitle}>{title}</Text><Text style={s.sub}>{subtitle}</Text></View><Text style={s.arrow}>›</Text></Pressable>}
function Primary({label,onPress,color=green}:{label:string;onPress:()=>void;color?:string}){return <Pressable style={[s.primary,{backgroundColor:color}]} onPress={onPress}><Text style={s.primaryText}>{label}</Text></Pressable>}
function Small({label,onPress,active=false}:{label:string;onPress:()=>void;active?:boolean}){return <Pressable style={[s.small,active&&s.smallOn]} onPress={onPress}><Text style={[s.smallText,active&&s.smallTextOn]}>{label}</Text></Pressable>}
const s=StyleSheet.create({
 wrap:{gap:10},header:{paddingTop:8,paddingBottom:3},kicker:{fontSize:9,color:"#5E9A64",fontWeight:"900",letterSpacing:1.2},title:{fontFamily:"Georgia",fontSize:29,color:dark,fontWeight:"700",marginTop:4},sub:{fontSize:10,color:muted,lineHeight:15,marginTop:4},back:{color:green,fontWeight:"900",fontSize:11,paddingVertical:6},summary:{backgroundColor:dark,borderRadius:17,padding:15},summaryText:{color:"#F3F7EF",fontFamily:"Georgia",fontSize:19,fontWeight:"700"},summarySub:{color:"#C4D7C6",fontSize:10,marginTop:5},
 menu:{flexDirection:"row",alignItems:"center",gap:10,backgroundColor:card,borderWidth:1,borderColor:line,borderRadius:15,padding:14},card:{backgroundColor:card,borderWidth:1,borderColor:line,borderRadius:16,padding:13,gap:8},cardTitle:{fontSize:12,color:dark,fontWeight:"900"},arrow:{fontSize:23,color:green},profileButton:{alignItems:"center",padding:12},profileText:{color:green,fontSize:11,fontWeight:"900"},logout:{alignItems:"center",padding:10},logoutText:{color:"#9C5C52",fontSize:10,fontWeight:"800"},
 input:{backgroundColor:"#FFFDF8",borderWidth:1,borderColor:line,borderRadius:10,paddingHorizontal:11,paddingVertical:10,color:dark,fontSize:12},inputFlex:{flex:1,backgroundColor:"#FFFDF8",borderWidth:1,borderColor:line,borderRadius:10,paddingHorizontal:10,paddingVertical:10,color:dark,fontSize:11},amountInput:{width:58,backgroundColor:"#FFFDF8",borderWidth:1,borderColor:line,borderRadius:10,paddingHorizontal:8,paddingVertical:10,color:dark,fontSize:11},row:{flexDirection:"row",alignItems:"center",gap:6,flexWrap:"wrap"},primary:{backgroundColor:green,borderRadius:10,paddingHorizontal:12,paddingVertical:10,alignItems:"center",justifyContent:"center"},primaryText:{color:"#fff",fontSize:10,fontWeight:"900"},small:{paddingHorizontal:9,paddingVertical:8,backgroundColor:paper,borderRadius:9},smallOn:{backgroundColor:green},smallText:{color:muted,fontSize:9,fontWeight:"800"},smallTextOn:{color:"#fff"},fieldLabel:{color:muted,fontSize:9,fontWeight:"900",textTransform:"uppercase",marginTop:7},
 track:{height:7,backgroundColor:paper,borderRadius:5,overflow:"hidden"},fill:{height:7,backgroundColor:"#5FB56E",borderRadius:5},listRow:{flexDirection:"row",alignItems:"center",gap:8,paddingVertical:8,borderTopWidth:1,borderTopColor:line},check:{fontSize:16,color:green},listText:{flex:1,color:dark,fontSize:10,lineHeight:15},strike:{textDecorationLine:"line-through",color:"#9AA39B"},remove:{fontSize:19,color:"#A55B50",paddingHorizontal:5},reply:{color:dark,fontSize:12,lineHeight:19,backgroundColor:paper,padding:12,borderRadius:12},recipeEmoji:{fontSize:22},star:{fontSize:18,color:"#D18C27"},link:{color:green,fontSize:10,fontWeight:"900",paddingVertical:4},multiline:{minHeight:110,textAlignVertical:"top"},
});
