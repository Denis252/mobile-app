import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import * as ImagePicker from "expo-image-picker";
import { Pedometer } from "expo-sensors";
import { getSavedToken } from "../lib/auth";
import { getProgress, saveProgress, emptyProgress, ProgressData } from "../lib/progress";
import { DailyData } from "../lib/daily";

type Props = { history: Record<string, DailyData>; profileWeight: number | null; profileId: string };
const green = "#1B5138", dark = "#0F2E22", paper = "#F3EDE2", card = "#FBF8F1", muted = "#5C6B60", line = "#DDD3BF";
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const shiftDate = (date: string, n: number) => { const d = new Date(date+"T12:00:00"); d.setDate(d.getDate()+n); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const fmt = (n: number, digits=0) => n.toLocaleString("ru-RU", { maximumFractionDigits: digits });
const niceDate = (d: string) => new Date(d+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"short"});
const sortWeights = (a: ProgressData["weights"]) => [...a].sort((x,y)=>x.date.localeCompare(y.date));

export default function ProgressContent({ history, profileWeight, profileId }: Props) {
  const [data,setData] = useState<ProgressData>(emptyProgress());
  const [loaded,setLoaded] = useState(false);
  const [cloudReady,setCloudReady] = useState(false);
  const [weightInput,setWeightInput] = useState("");
  const [goalInput,setGoalInput] = useState("");
  const [stepInput,setStepInput] = useState("");
  const [stepGoalInput,setStepGoalInput] = useState("");
  const [noteInput,setNoteInput] = useState("");
  const [range,setRange] = useState<"7"|"30"|"90"|"all">("30");
  const [summaryRange,setSummaryRange] = useState<"7"|"30">("7");
  const [compareSlot,setCompareSlot] = useState<"a"|"b">("a");
  const pedometerSub = useRef<ReturnType<typeof Pedometer.watchStepCount> | null>(null);
  const pedometerBase = useRef(0);
  const pedometerDate = useRef(today());
  const pedometerLastCount = useRef(0);
  const [saving,setSaving] = useState(false);
  const [sensor,setSensor] = useState(false);
  const [compare,setCompare] = useState(false);
  const [photoA,setPhotoA] = useState<string|null>(null);
  const [photoB,setPhotoB] = useState<string|null>(null);
  const T = today();

  useEffect(() => {
    let active=true;
    (async()=>{
      const localKey=`putpath_progress_${profileId}`;
      let localData:ProgressData|null=null;
      let pendingSync=false;
      try{
        const raw=await SecureStore.getItemAsync(localKey);
        if(raw){
          const cached=JSON.parse(raw) as {data?:ProgressData;pendingSync?:boolean};
          if(cached.data){
            localData={...emptyProgress(),...cached.data,photos:[]};
            pendingSync=cached.pendingSync===true;
          }
        }
      }catch{ localData=null; }

      const token=await getSavedToken();
      if(!token) throw new Error("Сессия завершена. Войди снова.");
      try{
        const result=await getProgress(token);
        const remoteData=result.data?{...emptyProgress(),...result.data}:null;
        let initial=remoteData??localData??emptyProgress();
        if(localData&&pendingSync){
          initial={...localData,photos:remoteData?.photos??[]};
        }
        if(!initial.startWeightKg&&profileWeight)initial.startWeightKg=profileWeight;
        if(!initial.weights.length&&profileWeight)initial.weights=[{date:T,kg:profileWeight,note:"Начальный вес из профиля"}];
        if(active){setData(initial);setCloudReady(true);}
      }catch(error){
        const initial=localData??emptyProgress();
        if(!initial.startWeightKg&&profileWeight)initial.startWeightKg=profileWeight;
        if(!initial.weights.length&&profileWeight)initial.weights=[{date:T,kg:profileWeight,note:"Начальный вес из профиля"}];
        if(active){
          setData(initial);
          setCloudReady(false);
          Alert.alert("Офлайн-режим прогресса","Вес, шаги и заметки сохраняются на устройстве и синхронизируются при подключении. Фото доступны только при подключении к интернету.");
        }
      }
    })().catch(error=>{
      if(active){
        setCloudReady(false);
        Alert.alert("Не удалось загрузить прогресс",error instanceof Error?error.message:"Проверь подключение.");
      }
    }).finally(()=>{if(active)setLoaded(true);});
    return ()=>{active=false;};
  },[profileWeight,profileId]);

  useEffect(()=>{
    if(!loaded)return;
    let cancelled=false;
    const localKey=`putpath_progress_${profileId}`;
    const localData={...data,photos:[]};
    SecureStore.setItemAsync(localKey,JSON.stringify({data:localData,pendingSync:true,updatedAt:Date.now()})).catch(()=>{
      if(!cancelled)Alert.alert("Не удалось сохранить локальный прогресс","Проверь хранилище устройства.");
    });
    if(!cloudReady)return;
    const timer=setTimeout(async()=>{
      if(cancelled)return;
      setSaving(true);
      try{
        const token=await getSavedToken();
        if(token&&!cancelled){
          await saveProgress(token,data);
          await SecureStore.setItemAsync(localKey,JSON.stringify({data:localData,pendingSync:false,updatedAt:Date.now()}));
        }
      }catch{
        // The local snapshot remains marked as pending and will be synced after the next successful connection.
      }finally{if(!cancelled)setSaving(false);}
    },700);
    return ()=>{cancelled=true;clearTimeout(timer);};
  },[data,loaded,cloudReady,profileId]);

  const weights=useMemo(()=>sortWeights(data.weights),[data.weights]);
  const currentWeight=weights.length?weights[weights.length-1].kg:null;
  const weekStart=shiftDate(T,-7);
  const weekWeights=weights.filter(w=>w.date>=weekStart&&w.date<=T);
  const weekAverage=weekWeights.length?weekWeights.reduce((a,w)=>a+w.kg,0)/weekWeights.length:null;
  const previousWeight=[...weights].reverse().find(w=>w.date<=weekStart);
  const weekChange=currentWeight!==null&&previousWeight?currentWeight-previousWeight.kg:null;
  const weightLost=data.startWeightKg!==null&&currentWeight!==null?data.startWeightKg-currentWeight:null;
  const remaining=data.goalWeightKg!==null&&currentWeight!==null?currentWeight-data.goalWeightKg:null;
  const shownWeights=useMemo(()=>{
    if(range==="all") return weights;
    const from=shiftDate(T,-Number(range)+1);
    return weights.filter(w=>w.date>=from&&w.date<=T);
  },[weights,range,T]);
  const minW=shownWeights.length?Math.min(...shownWeights.map(w=>w.kg)):0;
  const maxW=shownWeights.length?Math.max(...shownWeights.map(w=>w.kg)):1;
  const avg=shownWeights.length?shownWeights.reduce((a,w)=>a+w.kg,0)/shownWeights.length:0;
  const weekDays=Array.from({length:7},(_,i)=>shiftDate(T,i-6));
  const periodDays=Array.from({length:Number(summaryRange)},(_,i)=>shiftDate(T,i-Number(summaryRange)+1));
  const periodStats={diary:periodDays.filter(d=>(history[d]?.meals.length||0)>0).length,water:periodDays.filter(d=>(history[d]?.waterMl||0)>0).length,steps:periodDays.reduce((a,d)=>a+(data.stepsByDate[d]||0),0),habits:periodDays.reduce((a,d)=>a+(history[d]?.habits.length||0),0),kcal:periodDays.reduce((a,d)=>a+(history[d]?.meals||[]).reduce((sum,m)=>sum+m.kcal,0),0),weight:weights.filter(w=>w.date>=periodDays[0]&&w.date<=T)};
  const loggedDays=weekDays.filter(d=>(history[d]?.meals.length||0)>0).length;
  const waterDays=weekDays.filter(d=>(history[d]?.waterMl||0)>0).length;
  const movementDays=weekDays.filter(d=>(data.stepsByDate[d]||0)>=Math.min(5000,data.stepGoal*.65)).length;
  const habitDays=weekDays.filter(d=>(history[d]?.habits.length||0)>=2).length;
  const checkins=weekDays.filter(d=>!!history[d]?.mood).length;
  const best=[{name:"Дневник",v:loggedDays},{name:"Вода",v:waterDays},{name:"Движение",v:movementDays},{name:"Привычки",v:habitDays}].sort((a,b)=>b.v-a.v)[0];
  const notes=[...data.notes].sort((a,b)=>b.date.localeCompare(a.date));
  const photos=[...data.photos].sort((a,b)=>b.date.localeCompare(a.date));
  const stepsToday=data.stepsByDate[T]||0;
  const totalHabitChecks=Object.values(history).reduce((a,d)=>a+d.habits.length,0);
  const achievementItems=[
    {emoji:"🌱",title:"Первый шаг",detail:"Первый день с записью питания",value:Object.values(history).filter(d=>d.meals.length>0).length,goal:1},
    {emoji:"🗓️",title:"Ритм появляется",detail:"Три дня с записями питания",value:Object.values(history).filter(d=>d.meals.length>0).length,goal:3},
    {emoji:"💧",title:"Водный ритм",detail:"Три дня с отметками воды",value:Object.values(history).filter(d=>d.waterMl>0).length,goal:3},
    {emoji:"💚",title:"Контакт с собой",detail:"Три отметки самочувствия",value:Object.values(history).filter(d=>!!d.mood).length,goal:3},
    {emoji:"✅",title:"Привычка крепнет",detail:"Десять выполненных привычек",value:totalHabitChecks,goal:10},
    {emoji:"👟",title:"В движении",detail:"В сумме пройдено 50 000 шагов",value:Object.values(data.stepsByDate).reduce((a,b)=>a+b,0),goal:50000},
    {emoji:"🌟",title:"Замечаю хорошее",detail:"Три личные победы",value:data.notes.length,goal:3},
  ];
  const unlocked=achievementItems.filter(a=>a.value>=a.goal).length;
  const streak=useMemo(()=>{
    let d=T, n=0;
    if(!(history[d]?.meals.length)) d=shiftDate(d,-1);
    while(history[d]?.meals.length){n++;d=shiftDate(d,-1);if(n>730)break;}
    return n;
  },[history,T]);

  async function shareProgress(){
    const message = [
      "Прогресс в ПУТЬ",
      "Вес: " + (currentWeight === null ? "не указан" : fmt(currentWeight, 1) + " кг"),
      "Изменение от старта: " + (weightLost === null ? "—" : fmt(weightLost, 1) + " кг"),
      "Шаги сегодня: " + fmt(stepsToday),
      "Серия записей питания: " + streak + " дн."
    ].join("\n");
    try { await Share.share({ message }); } catch {}
  }
  function addWeight(){
    const kg=Number(weightInput.replace(",","."));
    if(!Number.isFinite(kg)||kg<20||kg>500){Alert.alert("Проверь вес","Укажи значение от 20 до 500 кг.");return;}
    setData(p=>{
      const next=[...p.weights.filter(w=>w.date!==T),{date:T,kg}];
      return {...p,startWeightKg:p.startWeightKg??kg,weights:next};
    });
    setWeightInput("");
  }
  function saveTargets(){
    const goal=goalInput.trim()?Number(goalInput.replace(",",".")):data.goalWeightKg;
    const steps=stepGoalInput.trim()?Number(stepGoalInput):data.stepGoal;
    if(goal!==null&&(!Number.isFinite(goal)||goal<20||goal>500)){Alert.alert("Проверь цель","Вес цели должен быть от 20 до 500 кг.");return;}
    if(!Number.isInteger(steps)||steps<500||steps>100000){Alert.alert("Проверь шаги","Цель шагов должна быть от 500 до 100 000.");return;}
    setData(p=>({...p,goalWeightKg:goal,stepGoal:steps}));setGoalInput("");setStepGoalInput("");
  }
  function addSteps(){
    const n=Number(stepInput);
    const currentSteps = data.stepsByDate[T] || 0;
    if(!Number.isInteger(n)||n<1||n>100000||currentSteps+n>100000){Alert.alert("Проверь шаги","Общее число шагов за день не должно превышать 100 000.");return;}
    if(sensor) pedometerBase.current += n;
    setData(p=>({...p,stepsByDate:{...p.stepsByDate,[T]:Math.min(100000,(p.stepsByDate[T]||0)+n)}}));setStepInput("");
  }
  function addNote(){
    const text=noteInput.trim();if(!text)return;
    if (text.length > 160) { Alert.alert("Слишком длинная заметка", "Заметка должна быть не длиннее 160 символов."); return; }
    if (data.notes.length >= 500) { Alert.alert("Лимит заметок", "Можно сохранить до 500 личных побед."); return; }
    setData(p=>({...p,notes:[...p.notes,{id:`${Date.now()}-${Math.random().toString(36).slice(2,7)}`,date:T,text}]}));setNoteInput("");
  }
  async function addPhoto(){
    if(!cloudReady){Alert.alert("Фото требуют подключения","Подключись к интернету, чтобы загрузить снимок в облако. Вес, шаги и заметки можно записывать офлайн.");return;}
    const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();
    if(!permission.granted){Alert.alert("Нужен доступ к фото","Разреши доступ к медиатеке, чтобы добавить снимок.");return;}
    const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsEditing:true,preferredAssetRepresentationMode:ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,quality:0.35,base64:true});
    if(result.canceled||!result.assets[0]?.base64)return;
    const asset=result.assets[0], dataUrl=`data:${asset.mimeType||"image/jpeg"};base64,${asset.base64}`;
    if(dataUrl.length>1_200_000){Alert.alert("Фото слишком большое","Выбери другое фото или уменьши его размер.");return;}
    setData(p=>({...p,photos:[...p.photos,{id:`${Date.now()}`,date:T,dataUrl,weightKg:currentWeight}].slice(-12)}));
  }
  async function togglePedometer(){
    if(pedometerSub.current){pedometerSub.current.remove();pedometerSub.current=null;setSensor(false);return;}
    try{
      const available=await Pedometer.isAvailableAsync();
      if(!available){Alert.alert("Шагомер недоступен","На этом устройстве датчик шагов не поддерживается. Можно добавлять шаги вручную.");return;}
      const permission=await Pedometer.requestPermissionsAsync();
      if(!permission.granted){Alert.alert("Нет разрешения","Разреши доступ к данным движения в настройках устройства.");return;}
      pedometerBase.current=stepsToday;
      pedometerDate.current=T;
      pedometerLastCount.current=0;
      pedometerSub.current=Pedometer.watchStepCount(result=>{
        const currentDate=today();
        if(currentDate!==pedometerDate.current){
          pedometerDate.current=currentDate;
          pedometerBase.current=0;
          pedometerLastCount.current=result.steps;
          setData(p=>({...p,stepsByDate:{...p.stepsByDate,[currentDate]:0}}));
          return;
        }
        setData(p=>({...p,stepsByDate:{...p.stepsByDate,[currentDate]:Math.min(100000,pedometerBase.current+Math.max(0,result.steps-pedometerLastCount.current))}}));
      });
      setSensor(true);
      Alert.alert("Шагомер включён","Подсчёт работает, пока приложение активно. Для фонового подсчёта нужна отдельная настройка.");
    }catch{Alert.alert("Не удалось включить шагомер","Добавь шаги вручную — они тоже сохраняются в облаке.");}
  }

  useEffect(()=>()=>{pedometerSub.current?.remove();},[]);

  return <View style={s.wrap}>
    <View style={s.head}><Text style={s.kicker}>ТВОЙ ПУТЬ</Text><View style={s.cardHead}><Text style={s.title}>Прогресс</Text><Pressable onPress={shareProgress}><Text style={s.outlineText}>📤 Поделиться</Text></Pressable></View><Text style={s.sub}>Тропа важнее одной цифры.</Text></View>
    <View style={s.card}>
      <Text style={s.cardTitle}>⚖️ Динамика веса</Text>
      <View style={s.stats}>
        <Stat label="Сейчас" value={currentWeight===null?"—":`${fmt(currentWeight,1)} кг`}/>
        <Stat label="Изменение от старта" value={weightLost===null?"—":`${weightLost>0?"−":"+"}${fmt(Math.abs(weightLost),1)} кг`}/>
        <Stat label="Среднее за неделю" value={weekAverage===null?"—":`${fmt(weekAverage,1)} кг`}/>
        <Stat label="Изменение за неделю" value={weekChange===null?"—":`${weekChange>0?"+":""}${fmt(weekChange,1)} кг`}/>
        <Stat label="До цели" value={remaining===null?"Цель не задана":remaining===0?"Цель достигнута":remaining>0?`Снизить на ${fmt(remaining,1)} кг`:`Набрать ${fmt(Math.abs(remaining),1)} кг`}/>
        <Stat label="Среднее за период" value={avg? `${fmt(avg,1)} кг`:"—"}/>
      </View>
      <View style={s.row}>{(["7","30","90","all"] as const).map(v=><Pressable key={v} onPress={()=>setRange(v)} style={[s.pill,range===v&&s.pillOn]}><Text style={[s.pillText,range===v&&s.pillTextOn]}>{v==="all"?"Всё":v+" д"}</Text></Pressable>)}</View>
      {shownWeights.length<2?<Text style={s.hint}>Добавь ещё одно измерение веса, чтобы увидеть динамику на графике.</Text>:<View style={s.chart}>
        {shownWeights.slice(-14).map((w,i)=><View key={w.date} style={s.barCol}><Text style={s.barVal}>{fmt(w.kg,1)}</Text><View style={s.barTrack}><View style={[s.bar,{height:`${Math.max(8,((w.kg-(minW-1))/Math.max(1,maxW-minW+2))*100)}%`}]}/></View><Text style={s.barDate}>{niceDate(w.date)}</Text></View>)}
      </View>}
      <View style={s.rowInput}><TextInput style={s.input} value={weightInput} onChangeText={setWeightInput} placeholder="Вес, кг" keyboardType="decimal-pad"/><Pressable style={s.button} onPress={addWeight}><Text style={s.buttonText}>＋ Записать вес</Text></Pressable></View>
      <View style={s.rowInput}><TextInput style={s.input} value={goalInput} onChangeText={setGoalInput} placeholder={data.goalWeightKg? `Цель: ${fmt(data.goalWeightKg,1)} кг`:"Целевой вес, кг"} keyboardType="decimal-pad"/><TextInput style={s.input} value={stepGoalInput} onChangeText={setStepGoalInput} placeholder={`Новая цель шагов (${fmt(data.stepGoal)})`} keyboardType="number-pad"/></View>
      <Pressable style={s.outline} onPress={saveTargets}><Text style={s.outlineText}>Сохранить цели</Text></Pressable>
      {saving&&<Text style={s.saveText}>Сохраняем в облако…</Text>}
    </View>
    <View style={s.card}>
      <View style={s.cardHead}><Text style={s.cardTitle}>🧭 Недельный компас</Text><Text style={s.muted}>7 дней</Text></View>
      <Text style={s.hint}>Регулярность, а не идеальные цифры.</Text>
      <WeekMetric label="Дневник питания" value={loggedDays}/><WeekMetric label="Отметки воды" value={waterDays}/><WeekMetric label="Движение" value={movementDays}/><WeekMetric label="Привычки" value={habitDays}/>
      <Text style={s.insight}>{loggedDays+waterDays+movementDays+habitDays===0?"Начни с одной отметки сегодня. Через неделю появится первая картина ритма.":`Самая заметная опора недели — «${best.name.toLowerCase()}»: ${best.v} из 7 дней.`}</Text>
      <Text style={s.hint}>Отметки самочувствия: {checkins} из 7 дней · Серия записей питания: {streak} дн.</Text>
    </View>
    <View style={s.card}>
      <View style={s.cardHead}><Text style={s.cardTitle}>📊 Сводка и регулярность</Text><View style={s.row}>{(["7","30"] as const).map(v=><Pressable key={v} onPress={()=>setSummaryRange(v)} style={[s.pill,summaryRange===v&&s.pillOn]}><Text style={[s.pillText,summaryRange===v&&s.pillTextOn]}>{v==="7"?"Неделя":"Месяц"}</Text></Pressable>)}</View></View>
      <View style={s.stats}>
        <Stat label="Дни с дневником" value={`${periodStats.diary}/${summaryRange}`}/>
        <Stat label="Дни с водой" value={`${periodStats.water}/${summaryRange}`}/>
        <Stat label="Всего шагов" value={fmt(periodStats.steps)}/>
        <Stat label="Отмечено привычек" value={fmt(periodStats.habits)}/>
        <Stat label="Калории записано" value={fmt(periodStats.kcal)}/>
        <Stat label="Измерений веса" value={fmt(periodStats.weight.length)}/>
      </View>
      <Text style={s.hint}>30-дневная регулярность: каждый столбик показывает дни с отметками привычек, воды и движения.</Text>
      <View style={s.activityChart}>{Array.from({length:30},(_,i)=>{const d=shiftDate(T,i-29),entry=history[d],habits=!!entry?.habits.length,water=!!entry?.waterMl,steps=(data.stepsByDate[d]||0)>0;return <View key={d} style={s.activityCol}><View style={[s.activityBar,{height:habits?42:5,backgroundColor:habits?"#5FB56E":line}]}/><View style={[s.activityBar,{height:water?42:5,backgroundColor:water?"#2E9BD6":line}]}/><View style={[s.activityBar,{height:steps?42:5,backgroundColor:steps?"#F2A93B":line}]}/></View>})}</View><View style={s.row}><Text style={s.legendText}>● Привычки</Text><Text style={s.legendWater}>● Вода</Text><Text style={s.legendSteps}>● Шаги</Text></View>
      <Text style={s.hint}>Активные дни: {periodDays.filter(d=>history[d]?.habits.length||history[d]?.waterMl||(data.stepsByDate[d]||0)).length} из {summaryRange} в выбранном периоде.</Text>
    </View>
    <View style={s.card}>
      <View style={s.cardHead}><Text style={s.cardTitle}>👟 Шагомер</Text><Text style={s.muted}>{sensor?"считает":"сегодня"}</Text></View>
      <Text style={s.big}>{fmt(stepsToday)} шагов</Text><View style={s.track}><View style={[s.fill,{width:`${Math.min(100,stepsToday/data.stepGoal*100)}%`}]}/></View>
      <Text style={s.hint}>Цель {fmt(data.stepGoal)} · выполнено {Math.round(stepsToday/data.stepGoal*100)}% от ориентира. Расход энергии не оцениваем: он зависит от индивидуальных факторов.</Text>
      <View style={s.rowInput}><TextInput style={s.input} value={stepInput} onChangeText={setStepInput} placeholder="Добавить шаги вручную" keyboardType="number-pad"/><Pressable style={s.button} onPress={addSteps}><Text style={s.buttonText}>＋ Добавить</Text></Pressable></View>
      <Pressable style={s.outline} onPress={togglePedometer}><Text style={s.outlineText}>{sensor?"⏸ Остановить шагомер":"▶ Включить шагомер"}</Text></Pressable>
    </View>
    <View style={s.card}>
      <View style={s.cardHead}><Text style={s.cardTitle}>🏆 Маленькие победы</Text><Text style={s.muted}>{unlocked}/{achievementItems.length}</Text></View>
      {achievementItems.map(a=><View key={a.title} style={s.achievement}><View style={s.achievementTop}><Text style={s.achievementName}>{a.emoji} {a.title}</Text><Text style={s.muted}>{a.value>=a.goal?"ОТКРЫТО":"В ПУТИ"}</Text></View><Text style={s.hint}>{a.detail}</Text><View style={s.track}><View style={[s.fill,{width:`${Math.min(100,a.value/a.goal*100)}%`}]}/></View><Text style={s.hint}>{fmt(Math.min(a.value,a.goal))} / {fmt(a.goal)}</Text></View>)}
    </View>
    <View style={s.card}>
      <View style={s.cardHead}><Text style={s.cardTitle}>🌟 Личные победы</Text><Text style={s.muted}>{notes.length}</Text></View>
      <View style={s.rowInput}><TextInput style={s.input} value={noteInput} onChangeText={setNoteInput} placeholder="Например, прогулка после работы…"/><Pressable style={s.button} onPress={addNote}><Text style={s.buttonText}>Сохранить</Text></Pressable></View>
      {notes.length?notes.map(n=><View key={n.id} style={s.note}><View style={{flex:1}}><Text style={s.noteText}>{n.text}</Text><Text style={s.hint}>{niceDate(n.date)}</Text></View><Pressable onPress={()=>setData(p=>({...p,notes:p.notes.filter(x=>x.id!==n.id)}))}><Text style={s.delete}>×</Text></Pressable></View>):<Text style={s.hint}>Записывай маленькие победы, не связанные с цифрами.</Text>}
    </View>
    <View style={s.card}>
      <View style={s.cardHead}><Text style={s.cardTitle}>📸 Фото-журнал</Text><Text style={s.muted}>{photos.length}/12</Text></View>
      <Text style={s.hint}>Добавляй снимки и сравнивай изменения в похожих условиях.</Text>
      <View style={s.row}><Pressable style={s.button} onPress={addPhoto}><Text style={s.buttonText}>📸 Добавить фото</Text></Pressable>{photos.length>=2&&<Pressable style={s.outline} onPress={()=>setCompare(true)}><Text style={s.outlineText}>Сравнить два фото</Text></Pressable>}</View>
      <View style={s.photoGrid}>{photos.map(p=><Pressable key={p.id} onPress={()=>Alert.alert(niceDate(p.date),p.weightKg?`Вес: ${fmt(p.weightKg,1)} кг`:"Фото прогресса")}><Image source={{uri:p.dataUrl}} style={s.photo}/><Text style={s.hint}>{niceDate(p.date)}</Text><Pressable onPress={()=>setData(d=>({...d,photos:d.photos.filter(x=>x.id!==p.id)}))}><Text style={s.delete}>Удалить</Text></Pressable></Pressable>)}</View>
      <Modal visible={compare} transparent animationType="slide" onRequestClose={()=>setCompare(false)}><View style={s.modal}><Text style={s.cardTitle}>Сравнение фото</Text><View style={s.compareRow}>{[photoA,photoB].map((id,i)=>{const photo=photos.find(p=>p.id===id);return <View key={i} style={{flex:1}}>{photo?<Image source={{uri:photo.dataUrl}} style={s.comparePhoto}/>:<View style={[s.comparePhoto,{alignItems:"center",justifyContent:"center"}]}><Text>Выбери фото ниже</Text></View>}<Text style={s.hint}>{photo?niceDate(photo.date):i===0?"Фото A":"Фото B"}</Text></View>})}</View>
      <Text style={s.hint}>Выбери слот, затем снимок из ленты.</Text>
      <View style={s.row}><Pressable style={[s.pill,compareSlot==="a"&&s.pillOn]} onPress={()=>setCompareSlot("a")}><Text style={[s.pillText,compareSlot==="a"&&s.pillTextOn]}>Выбрать A</Text></Pressable><Pressable style={[s.pill,compareSlot==="b"&&s.pillOn]} onPress={()=>setCompareSlot("b")}><Text style={[s.pillText,compareSlot==="b"&&s.pillTextOn]}>Выбрать B</Text></Pressable></View>
      <View style={s.row}>{photos.map(p=><Pressable key={p.id} onPress={()=>compareSlot==="a"?setPhotoA(p.id):setPhotoB(p.id)}><Image source={{uri:p.dataUrl}} style={[s.photo,(compareSlot==="a"?photoA===p.id:photoB===p.id)&&{borderWidth:3,borderColor:green}]}/></Pressable>)}</View>
      <Pressable style={s.outline} onPress={()=>setCompare(false)}><Text style={s.outlineText}>Закрыть</Text></Pressable></View></Modal>
    </View>
  </View>;
}

function Stat({label,value}:{label:string;value:string}){return <View style={s.stat}><Text style={s.muted}>{label}</Text><Text style={s.statValue}>{value}</Text></View>}
function WeekMetric({label,value}:{label:string;value:number}){return <View style={s.week}><View style={s.cardHead}><Text style={s.weekLabel}>{label}</Text><Text style={s.weekValue}>{value}/7</Text></View><View style={s.track}><View style={[s.fill,{width:`${value/7*100}%`}]}/></View></View>}
const s=StyleSheet.create({
 wrap:{gap:13,paddingTop:17},head:{gap:4},kicker:{color:"#8FD14F",fontSize:10,fontWeight:"900",letterSpacing:1.2},title:{color:dark,fontFamily:"Georgia",fontSize:30,fontWeight:"700"},sub:{color:muted,fontSize:13},
 card:{backgroundColor:card,borderColor:line,borderWidth:1,borderRadius:20,padding:14,gap:10},cardTitle:{color:green,fontSize:14,fontWeight:"900"},cardHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},muted:{color:muted,fontSize:10,fontWeight:"700"},stats:{flexDirection:"row",flexWrap:"wrap",gap:8},stat:{width:"48%",backgroundColor:paper,borderRadius:12,padding:10},statValue:{color:green,fontSize:17,fontWeight:"900",marginTop:4},row:{flexDirection:"row",alignItems:"center",gap:7,flexWrap:"wrap"},pill:{paddingHorizontal:13,paddingVertical:8,borderRadius:20,backgroundColor:paper,borderWidth:1,borderColor:line},pillOn:{backgroundColor:green,borderColor:green},pillText:{color:muted,fontSize:10,fontWeight:"800"},pillTextOn:{color:"#fff"},hint:{color:muted,fontSize:10,lineHeight:15},chart:{height:150,flexDirection:"row",alignItems:"flex-end",gap:5,paddingTop:12},barCol:{flex:1,height:"100%",alignItems:"center",justifyContent:"flex-end",gap:4},barVal:{color:muted,fontSize:8},barTrack:{height:105,width:"80%",backgroundColor:paper,borderRadius:7,justifyContent:"flex-end",overflow:"hidden"},bar:{width:"100%",backgroundColor:"#5FB56E",borderRadius:7},barDate:{color:muted,fontSize:8},rowInput:{flexDirection:"row",gap:7,alignItems:"center"},input:{flex:1,minWidth:90,backgroundColor:"#FFFDF8",borderColor:line,borderWidth:1,borderRadius:11,paddingHorizontal:10,paddingVertical:10,color:"#22322B",fontSize:12},button:{backgroundColor:green,borderRadius:11,paddingHorizontal:12,paddingVertical:11,alignItems:"center",justifyContent:"center"},buttonText:{color:"#fff",fontSize:10,fontWeight:"900"},outline:{borderColor:line,borderWidth:1,borderRadius:10,paddingHorizontal:12,paddingVertical:10,alignItems:"center"},outlineText:{color:green,fontSize:10,fontWeight:"800"},saveText:{color:muted,fontSize:9},track:{height:7,backgroundColor:paper,borderRadius:8,overflow:"hidden",marginTop:4},fill:{height:7,backgroundColor:"#5FB56E",borderRadius:8},big:{color:green,fontSize:28,fontWeight:"900"},week:{gap:3},weekLabel:{color:"#22322B",fontSize:11,fontWeight:"700"},weekValue:{color:green,fontSize:11,fontWeight:"900"},insight:{color:"#8A5A10",backgroundColor:"#FFF6E4",borderRadius:11,padding:10,fontSize:11,lineHeight:16},achievement:{paddingVertical:8,borderBottomWidth:1,borderBottomColor:line,gap:3},achievementTop:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},achievementName:{color:green,fontSize:11,fontWeight:"900"},note:{flexDirection:"row",alignItems:"center",paddingVertical:9,borderTopWidth:1,borderColor:line},noteText:{color:"#22322B",fontSize:12,fontWeight:"700"},delete:{color:"#B45D54",fontSize:12,fontWeight:"900",padding:7},activityChart:{height:48,flexDirection:"row",alignItems:"flex-end",gap:2,marginTop:8},activityCol:{flex:1,height:45,justifyContent:"flex-end",flexDirection:"row",alignItems:"flex-end",gap:1},activityBar:{flex:1,borderRadius:3},legendText:{color:"#5FB56E",fontSize:9,fontWeight:"800"},legendWater:{color:"#2E9BD6",fontSize:9,fontWeight:"800"},legendSteps:{color:"#B47A1D",fontSize:9,fontWeight:"800"},photoGrid:{flexDirection:"row",flexWrap:"wrap",gap:8},photo:{width:88,height:108,borderRadius:10,backgroundColor:paper},modal:{flex:1,backgroundColor:paper,justifyContent:"center",padding:18,gap:15},compareRow:{flexDirection:"row",gap:10},comparePhoto:{width:"100%",height:250,borderRadius:12,resizeMode:"cover"},
});
