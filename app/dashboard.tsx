import { useEffect, useMemo, useRef, useState } from "react";
import { router } from "expo-router";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView, Platform, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import { ApiError } from "../src/lib/api";
import { getCachedProfile, getMyProfile, getSavedToken, logoutAccount, UserProfile } from "../src/lib/auth";
import { getDailyData, getDailyRange, parseDailyCache, saveDailyData, serializeDailyCache, DailyData } from "../src/lib/daily";
import ProgressContent from "../src/components/ProgressContent";
import NutritionContent from "../src/components/NutritionContent";
import MoreContent from "../src/components/MoreContent";
import { AppData, emptyAppData, normalizeAppData, parseAppDataCache, serializeAppDataCache, getAppData, saveAppData } from "../src/lib/appData";

type Tab = "today" | "nutrition" | "progress" | "more";
type Meal = { id: string; name: string; kcal: number; protein: number; fat: number; carbs: number; meal: string; createdAt: number };
type DayData = DailyData;
const C = {
  pine950: "#0B241A", pine900: "#0F2E22", pine800: "#143D2C", pine700: "#1B5138", pine600: "#23684A",
  leaf500: "#5FB56E", leaf400: "#8FD14F", leaf300: "#B4E38A", amber: "#F2A93B",
  paper: "#F3EDE2", paper2: "#E9E1D0", card: "#FBF8F1", card2: "#FFFDF8",
  ink: "#22322B", muted: "#5C6B60", faint: "#8B968C", line: "#DDD3BF",
  blue: "#4C8DF5", pink: "#D9569C", fiber: "#6BBF59", water: "#2E9BD6",
};
const moods = [
  { value: "good", emoji: "🌞", label: "Хорошо" },
  { value: "normal", emoji: "🙂", label: "Нормально" },
  { value: "low", emoji: "😮‍💨", label: "Мало сил" },
  { value: "tense", emoji: "🌧️", label: "Напряжённо" },
];
const habitDefaults = [
  { id: "water", emoji: "💧", label: "Пить достаточно воды" },
  { id: "move", emoji: "🚶", label: "Немного подвигаться" },
  { id: "rest", emoji: "🌙", label: "Вовремя отдохнуть" },
];
const emptyDay = (): DayData => ({ waterMl: 0, mood: null, energy: null, habits: [], meals: [] });
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
const fmt = (n: number) => Math.round(n).toLocaleString("ru-RU");
const dateOffset = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
const moodLabel = (value: string | null) => moods.find(m => m.value === value)?.label || "Не отмечено";

export default function DashboardScreen() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [dataReady, setDataReady] = useState(false);
  const [appData, setAppData] = useState<AppData>(emptyAppData());
  const [appDataReady, setAppDataReady] = useState(false);
  const [dailySyncStatus, setDailySyncStatus] = useState<"synced" | "pending" | "offline">("pending");
  const [appDataSyncStatus, setAppDataSyncStatus] = useState<"synced" | "pending" | "offline">("pending");
  const [tab, setTab] = useState<Tab>("today");
  const [day, setDay] = useState<DayData>(emptyDay());
  const [history, setHistory] = useState<Record<string, DayData>>({});
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedHistoryDate, setSelectedHistoryDate] = useState(todayKey());
  const [mealOpen, setMealOpen] = useState(false);
  const [mealName, setMealName] = useState("");
  const [mealKcal, setMealKcal] = useState("");
  const [mealProtein, setMealProtein] = useState("");
  const [mealFat, setMealFat] = useState("");
  const [mealCarbs, setMealCarbs] = useState("");
  const [mealType, setMealType] = useState("Обед");
  const dailySyncVersion = useRef(0);
  const appDataSyncVersion = useRef(0);
  const currentDate = todayKey();
  const historyDates = useMemo(() => Array.from({ length: 7 }, (_, i) => dateOffset(i - 6)), [currentDate]);
  const historyFrom = dateOffset(-365);
  const selectedHistory = history[selectedHistoryDate] || emptyDay();
  const historyTotals = useMemo(() => historyDates.reduce((acc, key) => {
    const item = history[key];
    if (!item) return acc;
    return {
      days: acc.days + 1,
      water: acc.water + item.waterMl,
      kcal: acc.kcal + item.meals.reduce((sum, meal) => sum + meal.kcal, 0),
    };
  }, { days: 0, water: 0, kcal: 0 }), [history, historyDates]);
  const maxWater = Math.max(1, ...historyDates.map(key => history[key]?.waterMl || 0));
  const storageKey = profile ? `putpath_day_${profile.id}_${todayKey()}` : null;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getSavedToken();
        if (!token) { router.replace("/login"); return; }
        let user: UserProfile;
        try {
          user = await getMyProfile(token);
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) throw error;
          const cachedProfile = await getCachedProfile();
          if (!cachedProfile) throw error;
          user = cachedProfile;
        }
        if (!active) return;
        setProfile(user);
        const appDataKey = `putpath_appdata_${user.id}`;
        const savedAppData = await SecureStore.getItemAsync(appDataKey);
        const localAppCache = parseAppDataCache(savedAppData);
        let initialAppData = localAppCache?.data ?? emptyAppData();
        setAppDataSyncStatus(localAppCache?.pendingSync ? "pending" : "synced");
        try {
          const cloudAppData = await getAppData(token);
          if (localAppCache?.pendingSync && localAppCache.data) {
            await saveAppData(token, localAppCache.data);
            await SecureStore.setItemAsync(appDataKey, serializeAppDataCache(localAppCache.data, false));
            setAppDataSyncStatus("synced");
          } else if (cloudAppData.data) {
            initialAppData = normalizeAppData(cloudAppData.data);
            await SecureStore.setItemAsync(appDataKey, serializeAppDataCache(initialAppData, false));
            setAppDataSyncStatus("synced");
          } else if (localAppCache?.data) {
            await saveAppData(token, localAppCache.data);
            await SecureStore.setItemAsync(appDataKey, serializeAppDataCache(localAppCache.data, false));
            setAppDataSyncStatus("synced");
          }
        } catch {
          setAppDataSyncStatus("offline");
          // A pending local snapshot remains authoritative until the server confirms the upload.
        }
        if (active) { setAppData(initialAppData); setAppDataReady(true); }
        const key = `putpath_day_${user.id}_${todayKey()}`;
        const saved = await SecureStore.getItemAsync(key);
        const localDayCache = parseDailyCache(saved);
        const localDay = localDayCache?.data ?? emptyDay();
        setDailySyncStatus(localDayCache?.pendingSync ? "pending" : "synced");
        let initialDay = localDay;
        try {
          const cloud = await getDailyData(token, todayKey());
          if (localDayCache?.pendingSync && localDayCache.data) {
            await saveDailyData(token, todayKey(), localDay);
            await SecureStore.setItemAsync(key, serializeDailyCache(localDay, false));
            setDailySyncStatus("synced");
          } else if (cloud.data) {
            initialDay = { ...emptyDay(), ...cloud.data };
            await SecureStore.setItemAsync(key, serializeDailyCache(initialDay, false));
            setDailySyncStatus("synced");
          } else if (localDayCache?.data) {
            await saveDailyData(token, todayKey(), localDay);
            await SecureStore.setItemAsync(key, serializeDailyCache(localDay, false));
            setDailySyncStatus("synced");
          }
        } catch {
          setDailySyncStatus("offline");
          // Keep the device snapshot available while the API is offline.
        }
        if (active) { setDay(initialDay); setDataReady(true); }
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          await logoutAccount();
          router.replace("/login");
        } else {
          Alert.alert("Не удалось открыть дневник", error instanceof Error ? error.message : "Проверь подключение.");
          router.replace("/profile");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const token = await getSavedToken();
      if (!token) return;
      const result = await getDailyRange(token, dateOffset(-90), todayKey());
      if (active) {
        const next: Record<string, DayData> = {};
        for (const entry of result.entries) next[entry.date] = { ...emptyDay(), ...entry.data };
        setHistory(next);
      }
    })().catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (tab !== "progress") return;
    let active = true;
    setHistoryLoading(true);
    (async () => {
      const token = await getSavedToken();
      if (!token) { if (active) setHistoryLoading(false); return; }
      try {
        const result = await getDailyRange(token, historyFrom, todayKey());
        if (active) {
          const next: Record<string, DayData> = {};
          for (const entry of result.entries) next[entry.date] = { ...emptyDay(), ...entry.data };
          setHistory(next);
        }
      } finally {
        if (active) setHistoryLoading(false);
      }
    })().catch(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [tab, historyFrom]);

  useEffect(() => {
    if (!dataReady || !storageKey) return;
    const version = ++dailySyncVersion.current;
    const serialized = JSON.stringify(day);
    setDailySyncStatus("pending");
    SecureStore.setItemAsync(storageKey, serializeDailyCache(day, true)).catch(() => {
      setDailySyncStatus("offline");
      Alert.alert("Не удалось сохранить", "Проверь доступное место на устройстве и попробуй ещё раз.");
    });
    let cancelled = false;
    const timeout = setTimeout(async () => {
      try {
        const token = await getSavedToken();
        if (!token || cancelled || version !== dailySyncVersion.current) return;
        await saveDailyData(token, todayKey(), day);
        if (!cancelled && version === dailySyncVersion.current) {
          const cached = parseDailyCache(await SecureStore.getItemAsync(storageKey));
          if (cached && JSON.stringify(cached.data) === serialized) {
            await SecureStore.setItemAsync(storageKey, serializeDailyCache(day, false));
            setDailySyncStatus("synced");
          }
        }
      } catch {
        setDailySyncStatus("offline");
        // Keep the pending snapshot for retry at the next launch or edit.
      }
    }, 500);
    return () => { cancelled = true; clearTimeout(timeout); };
  }, [day, dataReady, storageKey]);

  useEffect(() => {
    if (!appDataReady || !profile) return;
    const version = ++appDataSyncVersion.current;
    const storageKey = `putpath_appdata_${profile.id}`;
    const serialized = JSON.stringify(appData);
    setAppDataSyncStatus("pending");
    SecureStore.setItemAsync(storageKey, serializeAppDataCache(appData, true)).catch(() => setAppDataSyncStatus("offline"));
    let cancelled = false;
    const timeout = setTimeout(async () => {
      try {
        const token = await getSavedToken();
        if (!token || cancelled || version !== appDataSyncVersion.current) return;
        await saveAppData(token, appData);
        if (!cancelled && version === appDataSyncVersion.current) {
          const cached = parseAppDataCache(await SecureStore.getItemAsync(storageKey));
          if (cached && JSON.stringify(cached.data) === serialized) {
            await SecureStore.setItemAsync(storageKey, serializeAppDataCache(appData, false));
            setAppDataSyncStatus("synced");
          }
        }
      } catch {
        setAppDataSyncStatus("offline");
        // Keep the pending snapshot for retry at the next launch or edit.
      }
    }, 700);
    return () => { cancelled = true; clearTimeout(timeout); };
  }, [appData, appDataReady, profile]);

  const firstName = useMemo(() => profile?.name?.trim().split(/\s+/)[0] || "друг", [profile?.name]);
  const todayHabits = useMemo(() => [...habitDefaults, ...appData.customHabits], [appData.customHabits]);
  const tips = [
    "Белок в каждом приёме пищи помогает дольше сохранять сытость.",
    "Стакан воды и короткая пауза помогают прислушаться к жажде и голоду.",
    "Половина тарелки из овощей добавляет объём и разнообразие.",
    "Смотри на привычки в динамике, а не требуй от себя идеального дня.",
    "Не нужно наверстывать пропущенное. Выбери один посильный шаг и продолжай в своём темпе.",
    "Готовь часть продуктов заранее — так проще собрать спокойный приём пищи."
  ];

  const totals = useMemo(() => day.meals.reduce((a, m) => ({
    kcal: a.kcal + m.kcal, protein: a.protein + m.protein, fat: a.fat + m.fat, carbs: a.carbs + m.carbs,
    fiber: a.fiber + (typeof m.fiber === "number" ? m.fiber : 0),
    fiberKnown: a.fiberKnown + (typeof m.fiber === "number" ? 1 : 0),
  }), { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, fiberKnown: 0 }), [day.meals]);
  // Personal nutrition targets are intentionally not guessed: the current profile API does not provide enough settings to calculate them safely.
  const streak = useMemo(() => {
    let count = 0;
    let offset = day.meals.length ? 0 : 1;
    while (offset < 90) {
      const key = dateOffset(-offset);
      const entry = offset === 0 ? day : history[key];
      if (!entry?.meals.length) break;
      count += 1;
      offset += 1;
    }
    return count;
  }, [day, history]);

  function addWater(amount: number) {
    setDay(d => ({ ...d, waterMl: Math.max(0, Math.min(20_000, d.waterMl + amount)) }));
  }
  function saveMeal() {
    const kcal = Number(mealKcal.replace(",", "."));
    const p = Number(mealProtein.replace(",", ".") || 0);
    const f = Number(mealFat.replace(",", ".") || 0);
    const c = Number(mealCarbs.replace(",", ".") || 0);
    if (!mealName.trim() || !Number.isFinite(kcal) || kcal <= 0 || kcal > 5000 ||
        [p,f,c].some(v => !Number.isFinite(v) || v < 0 || v > 500)) {
      Alert.alert("Проверь запись", "Укажи название и калории. БЖУ можно оставить пустыми.");
      return;
    }
    if (day.meals.length >= 100) {
      Alert.alert("Лимит записей", "В одном дне можно сохранить не более 100 записей питания.");
      return;
    }
    const item: Meal = { id: `${Date.now()}-${Math.random().toString(36).slice(2,7)}`, name: mealName.trim(), kcal, protein: p, fat: f, carbs: c, meal: mealType, createdAt: Date.now() };
    setDay(d => ({ ...d, meals: [...d.meals, item] }));
    setMealName(""); setMealKcal(""); setMealProtein(""); setMealFat(""); setMealCarbs("");
    setMealOpen(false);
  }
  function removeMeal(id: string) {
    setDay(d => ({ ...d, meals: d.meals.filter(m => m.id !== id) }));
  }

  if (loading) return <SafeAreaView style={styles.loading}><ActivityIndicator color={C.pine600} size="large" /></SafeAreaView>;

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: appData.settings.theme === "dark" ? "#15241B" : appData.settings.theme === "light" ? "#FFFDF8" : C.paper }]} edges={["top", "bottom"]}>
      <View style={styles.topbar}>
        <Text style={styles.logo}><Text style={styles.leaf}>🌿 </Text>Путь</Text>
        <Pressable style={styles.menuButton} onPress={() => setTab("more")}><Text style={styles.menuGlyph}>☰</Text></Pressable>
        <View style={styles.spacer} />
        <View style={styles.streak}><Text>🔥</Text><Text style={styles.streakText}>{streak}</Text></View>
        <Pressable style={styles.mute} onPress={() => Alert.alert("Звук", "Звуковые сигналы пока не подключены.")}><Text style={styles.muteGlyph}>🔊</Text></Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {(dailySyncStatus !== "synced" || appDataSyncStatus !== "synced") && (
          <Text style={styles.syncMessage}>
            {dailySyncStatus === "offline" || appDataSyncStatus === "offline"
              ? "Нет связи с сервером. Изменения сохранены на устройстве и ждут синхронизации."
              : "Синхронизируем изменения…"}
          </Text>
        )}
        {tab === "today" && (
          <>
            <TodayHero name={firstName} goal={profile?.goal || "Добавь свою причину — она поможет не терять направление."} onProfile={() => router.push("/profile")} />
            <View style={styles.navigator}>
              <View style={styles.navigatorHead}>
                <View style={styles.navigatorCopy}>
                  <Text style={styles.kicker}>ТВОЙ РИТМ · СЕГОДНЯ</Text>
                  <Text style={styles.navigatorTitle}>Один шаг за раз</Text>
                  <Text style={styles.navigatorSubtitle}>Отмечай то, что действительно произошло. Без оценок и чувства вины.</Text>
                </View>
                <View style={styles.scoreCircle}><Text style={styles.scoreNumber}>{Math.min(100, Math.round((day.habits.length / todayHabits.length) * 100))}%</Text><Text style={styles.scoreLabel}>ритм</Text></View>
              </View>
              <View style={styles.trackRow}>{[0,1,2,3].map(i => <View key={i} style={styles.track}><View style={[styles.trackFill, { width: `${Math.min(100, day.habits.length / todayHabits.length * 100)}%` }]} /></View>)}</View>
              <View style={styles.checkinHeader}>
                <Text style={styles.checkinTitle}>Как ты сегодня?</Text>
                <Text style={styles.checkinHint}>{day.mood ? "Отметка сохранена на устройстве" : "Прислушайся к себе"}</Text>
              </View>
              <View style={styles.moods}>
                {moods.map(item => (
                  <Pressable key={item.value} onPress={() => setDay(d => ({ ...d, mood: item.value }))} style={[styles.moodButton, day.mood === item.value && styles.moodSelected]}>
                    <Text style={styles.moodEmoji}>{item.emoji}</Text>
                    <Text style={[styles.moodLabel, day.mood === item.value && styles.selectedText]}>{item.label}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.energyRow}>
                <Text style={styles.energyTitle}>Энергия</Text>
                {[1,2,3,4,5].map(n => <Pressable key={n} onPress={() => setDay(d => ({ ...d, energy: n }))} style={[styles.energyButton, day.energy === n && styles.energySelected]}><Text style={[styles.energyNumber, day.energy === n && styles.energyNumberSelected]}>{n}</Text></Pressable>)}
                <Text style={styles.energyHint}>{day.energy ? `${day.energy}/5` : "по ощущениям"}</Text>
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.sectionHeading}><Text style={styles.cardTitle}>🍽 Питание за сегодня</Text><Text style={styles.target}>личный ориентир не задан</Text></View>
              <View style={styles.nutritionLayout}>
                <View style={styles.ringWrap}>
                  {Array.from({ length: 48 }, (_, i) => {
                    const active = false;
                    const colors = [C.leaf500, C.leaf400, C.amber, C.blue];
                    return <View key={i} style={[styles.ringDot, { backgroundColor: active ? colors[Math.floor(i / 12)] : C.paper2, transform: [{ rotate: `${i * 7.5}deg` }, { translateY: -59 }] }]} />;
                  })}
                  <View style={styles.ringCenter}><Text style={styles.ringNumber}>{fmt(totals.kcal)}</Text><Text style={styles.ringLabel}>ККАЛ</Text><Text style={styles.ringSub}>ориентир не задан</Text></View>
                </View>
                <View style={styles.macros}>
                  <Macro label="Белки" value={totals.protein} color={C.blue} />
                  <Macro label="Жиры" value={totals.fat} color={C.pink} />
                  <Macro label="Углеводы" value={totals.carbs} color={C.amber} />
                  <Macro label={totals.fiberKnown > 0 && totals.fiberKnown < day.meals.length ? "Клетчатка · частично" : "Клетчатка"} value={totals.fiberKnown > 0 ? totals.fiber : null} color={C.fiber} />
                </View>
              </View>
              {day.meals.length === 0 ? <Text style={styles.helper}>Добавь первый приём пищи — калории и БЖУ появятся здесь.</Text> : <Text style={styles.helper}>Записей сегодня: {day.meals.length}. Значения введены тобой и носят справочный характер.</Text>}
              {day.meals.slice(-3).map(m => <View key={m.id} style={styles.mealRow}><View style={styles.mealCopy}><Text style={styles.mealName}>{m.name}</Text><Text style={styles.helper}>{m.meal}</Text></View><Text style={styles.mealKcal}>{fmt(m.kcal)} ккал</Text><Pressable onPress={() => removeMeal(m.id)} style={styles.removeMeal}><Text style={styles.removeMealText}>×</Text></Pressable></View>)}
              <View style={styles.buttonRow}>
                <Pressable style={styles.primaryButton} onPress={() => setMealOpen(true)}><Text style={styles.primaryButtonText}>＋ Записать еду</Text></Pressable>
                <Pressable style={styles.secondaryButton} onPress={() => setTab("nutrition")}><Text style={styles.secondaryButtonText}>Дневник →</Text></Pressable>
              </View>
            </View>

            <View style={styles.twoCols}>
              <View style={[styles.card, styles.flexCard]}>
                <View style={styles.sectionHeading}><Text style={styles.cardTitle}>💧 Вода</Text><Text style={styles.waterPercent}>{appData.settings.waterGoalMl ? `ориентир ${fmt(appData.settings.waterGoalMl)} мл` : "ориентир не задан"}</Text></View>
                <View style={styles.waterBody}>
                  <View style={styles.bottle}><View style={[styles.waterFill, { height: `${appData.settings.waterGoalMl ? Math.min(100, day.waterMl / appData.settings.waterGoalMl * 100) : 0}%` }]} /></View>
                  <View style={styles.waterNumbers}><Text style={styles.waterAmount}>{fmt(day.waterMl)} <Text style={styles.waterUnit}>мл</Text></Text><Text style={styles.helper}>{appData.settings.waterGoalMl ? "объём за сегодня" : "отметки без обязательной цели"}</Text></View>
                </View>
                <View style={styles.waterButtons}>
                  <Pressable style={styles.waterSmall} onPress={() => addWater(-250)}><Text style={styles.waterSmallText}>−250</Text></Pressable>
                  <Pressable style={styles.waterAdd} onPress={() => addWater(250)}><Text style={styles.waterAddText}>＋250 мл</Text></Pressable>
                </View>
                <View style={styles.waterButtons}>
                  {[200,330,500].map(n => <Pressable key={n} style={styles.waterChip} onPress={() => addWater(n)}><Text style={styles.waterChipText}>{n}</Text></Pressable>)}
                </View>
              </View>
              <View style={[styles.card, styles.flexCard]}>
                <View style={styles.sectionHeading}><Text style={styles.cardTitle}>✅ Привычки дня</Text><Text style={styles.target}>{day.habits.length}/{todayHabits.length}</Text></View>
                {todayHabits.map(h => {
                  const done = day.habits.includes(h.id);
                  return <Pressable key={h.id} style={styles.habitRow} onPress={() => setDay(d => ({ ...d, habits: done ? d.habits.filter(x => x !== h.id) : [...d.habits, h.id] }))}>
                    <View style={[styles.habitCheck, done && styles.habitDone]}><Text style={styles.habitCheckText}>{done ? "✓" : ""}</Text></View>
                    <Text style={styles.habitEmoji}>{h.emoji}</Text><Text style={[styles.habitLabel, done && styles.habitLabelDone]}>{h.label}</Text>
                  </Pressable>;
                })}
                <View style={styles.habitTrack}><View style={[styles.habitTrackFill, { width: `${day.habits.length / todayHabits.length * 100}%` }]} /></View>
              </View>
            </View>
            <View style={styles.tipCard}><View style={styles.sectionHeading}><Text style={styles.tipTitle}>💡 Подсказка дня</Text><Pressable onPress={() => setAppData(p => ({ ...p, tipOffset: (p.tipOffset + 1) % tips.length }))}><Text style={styles.addText}>Другой совет ↻</Text></Pressable></View><Text style={styles.tipText}>{tips[appData.tipOffset % tips.length]}</Text></View>
          </>
        )}

        {tab === "nutrition" && profile && (
          <NutritionContent day={day} onDayChange={setDay} profileId={profile.id} customFoods={appData.customFoods} onCustomFoodsChange={foods => setAppData(p => ({ ...p, customFoods: foods }))} />
        )}
        {tab === "progress" && <ProgressContent history={history} profileWeight={profile?.weightKg ?? null} profileId={profile?.id ?? ""} />}
        <MoreContent data={appData} onChange={setAppData} day={day} onDayChange={setDay} profileName={profile?.name || ""} onProfile={() => router.push("/profile")} onLogout={async () => { await logoutAccount(); router.replace("/"); }} visible={tab === "more"} />
      </ScrollView>

      <View style={styles.nav}>
        <NavItem icon="⌂" label="Сегодня" active={tab === "today"} onPress={() => setTab("today")} />
        <NavItem icon="🍽" label="Питание" active={tab === "nutrition"} onPress={() => setTab("nutrition")} />
        <NavItem icon="◷" label="Прогресс" active={tab === "progress"} onPress={() => setTab("progress")} />
        <NavItem icon="☰" label="Ещё" active={tab === "more"} onPress={() => setTab("more")} />
      </View>

      <Modal visible={mealOpen} transparent animationType="slide" onRequestClose={() => setMealOpen(false)}>
        <KeyboardAvoidingView style={styles.modalRoot} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Pressable style={styles.scrim} onPress={() => setMealOpen(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} /><Text style={styles.modalTitle}>Записать приём пищи</Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>Что ты ел(а)?</Text><TextInput style={styles.input} value={mealName} onChangeText={setMealName} placeholder="Например, овсянка с бананом" />
              <Text style={styles.fieldLabel}>Приём пищи</Text><View style={styles.mealTypes}>{["Завтрак","Обед","Ужин","Перекус"].map(t => <Pressable key={t} onPress={() => setMealType(t)} style={[styles.mealType, mealType === t && styles.mealTypeOn]}><Text style={[styles.mealTypeText, mealType === t && styles.mealTypeTextOn]}>{t}</Text></Pressable>)}</View>
              <Text style={styles.fieldLabel}>Калории, ккал *</Text><TextInput style={styles.input} value={mealKcal} onChangeText={setMealKcal} placeholder="Например, 350" keyboardType="decimal-pad" />
              <Text style={styles.fieldLabel}>Белки, г</Text><TextInput style={styles.input} value={mealProtein} onChangeText={setMealProtein} placeholder="Можно оставить пустым" keyboardType="decimal-pad" />
              <Text style={styles.fieldLabel}>Жиры, г</Text><TextInput style={styles.input} value={mealFat} onChangeText={setMealFat} placeholder="Можно оставить пустым" keyboardType="decimal-pad" />
              <Text style={styles.fieldLabel}>Углеводы, г</Text><TextInput style={styles.input} value={mealCarbs} onChangeText={setMealCarbs} placeholder="Можно оставить пустым" keyboardType="decimal-pad" />
              <Pressable style={styles.primaryButtonFull} onPress={saveMeal}><Text style={styles.primaryButtonText}>Сохранить запись</Text></Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function TodayHero({ name, goal, onProfile }: { name: string; goal: string; onProfile: () => void }) {
  const h = new Date().getHours();
  const greeting = h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
  const date = new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
  return <View style={styles.hero}>
    <Text style={styles.hello}>{greeting}, <Text style={styles.helloName}>{name}</Text></Text>
    <Text style={styles.date}>{date} · продолжаем путь</Text>
    <Pressable style={styles.reason} onPress={onProfile}>
      <Text style={styles.reasonQuote}>«</Text><View style={styles.reasonBody}><Text style={styles.reasonLabel}>ЧТО ДЛЯ ТЕБЯ ВАЖНО</Text><Text style={styles.reasonText} numberOfLines={3}>{goal}</Text></View><Text style={styles.edit}>✎</Text>
    </Pressable>
    <Text style={styles.priority}>Не нужно делать всё идеально. Достаточно одного полезного шага сегодня.</Text>
  </View>;
}
function Macro({ label, value, target, color }: { label: string; value: number | null; target?: number; color: string }) {
  const pct = target && value !== null ? Math.max(0, Math.min(100, value / target * 100)) : 0;
  return <View style={styles.macro}><View style={styles.macroTop}><View style={[styles.dot,{backgroundColor:color}]} /><Text style={styles.macroName}>{label}</Text><Text style={styles.macroValue}>{value === null ? "—" : `${fmt(value)} г${target ? ` / ${fmt(target)} г` : ""}`}</Text></View><View style={styles.macroTrack}><View style={[styles.macroFill,{width:`${pct}%`,backgroundColor:color}]} /></View></View>;
}
function NavItem({ icon, label, active, onPress }: { icon: string; label: string; active: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={styles.navItem}><View style={[styles.navIconWrap, active && styles.navIconActive]}><Text style={styles.navIcon}>{icon}</Text></View><Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  loading:{flex:1,backgroundColor:C.paper,alignItems:"center",justifyContent:"center"},
  syncMessage:{color:C.muted,fontSize:10,lineHeight:15,paddingHorizontal:3},
  page:{flex:1,backgroundColor:C.paper},
  topbar:{flexDirection:"row",alignItems:"center",gap:10,paddingHorizontal:18,paddingTop:8,paddingBottom:11,borderBottomWidth:1,borderBottomColor:"#E8E0CE"},
  logo:{color:C.pine800,fontFamily:"Georgia",fontSize:24,fontWeight:"800"}, leaf:{fontSize:21}, menuButton:{width:40,height:40,borderRadius:12,backgroundColor:C.card,borderWidth:1,borderColor:C.line,alignItems:"center",justifyContent:"center"},menuGlyph:{color:C.pine800,fontSize:23},spacer:{flex:1},
  streak:{flexDirection:"row",alignItems:"center",gap:5,paddingHorizontal:12,paddingVertical:8,borderRadius:22,backgroundColor:"#FBE8C8",borderWidth:1,borderColor:"#EBC98F"},streakText:{color:"#8A5A10",fontWeight:"800",fontSize:13},mute:{width:40,height:40,borderRadius:12,backgroundColor:C.card,borderWidth:1,borderColor:C.line,alignItems:"center",justifyContent:"center"},muteGlyph:{fontSize:18},
  scroll:{paddingHorizontal:12,paddingTop:13,paddingBottom:26,gap:13},hero:{backgroundColor:C.pine800,borderRadius:25,padding:18,paddingBottom:15,overflow:"hidden",borderWidth:1,borderColor:"rgba(143,209,79,0.22)"},
  hello:{color:"#EAF3E6",fontFamily:"Georgia",fontSize:26,lineHeight:33,fontWeight:"700"},helloName:{color:C.leaf300,fontStyle:"italic"},date:{color:"#9DB4A6",fontSize:11,fontWeight:"600",marginTop:4,textTransform:"capitalize"},reason:{flexDirection:"row",alignItems:"flex-start",gap:10,marginTop:12,padding:11,borderRadius:14,backgroundColor:"rgba(255,253,248,0.07)",borderWidth:1,borderColor:"rgba(180,227,138,0.25)"},reasonQuote:{color:C.amber,fontFamily:"Georgia",fontSize:29,lineHeight:27,fontWeight:"700"},reasonBody:{flex:1},reasonLabel:{color:C.amber,fontSize:10,fontWeight:"900",letterSpacing:.7,marginBottom:4},reasonText:{color:"#EAF3E6",fontSize:12,lineHeight:17},edit:{color:"#9DB4A6",fontSize:17},priority:{color:"#C9DCC3",fontSize:11,lineHeight:16,fontWeight:"600",marginTop:10},
  navigator:{backgroundColor:C.pine900,borderRadius:21,padding:14,borderWidth:1,borderColor:"rgba(143,209,79,.24)"},navigatorHead:{flexDirection:"row",gap:10,justifyContent:"space-between"},navigatorCopy:{flex:1},kicker:{color:C.leaf300,fontSize:9,fontWeight:"900",letterSpacing:1.1},navigatorTitle:{color:"#F5F8EF",fontFamily:"Georgia",fontSize:19,fontWeight:"700",marginTop:4},navigatorSubtitle:{color:"#B3C8B7",fontSize:11,lineHeight:16,marginTop:4},scoreCircle:{width:61,height:61,borderRadius:31,borderWidth:1,borderColor:"rgba(180,227,138,.45)",alignItems:"center",justifyContent:"center",backgroundColor:"rgba(143,209,79,.1)"},scoreNumber:{color:C.leaf300,fontSize:19,fontWeight:"900"},scoreLabel:{color:"#C4D7C6",fontSize:8,fontWeight:"800"},trackRow:{flexDirection:"row",gap:5,marginTop:13,marginBottom:12},track:{flex:1,height:6,borderRadius:5,backgroundColor:"rgba(255,255,255,.12)",overflow:"hidden"},trackFill:{height:6,backgroundColor:C.leaf400,borderRadius:5},checkinHeader:{flexDirection:"row",alignItems:"center",gap:8,marginBottom:8,flexWrap:"wrap"},checkinTitle:{color:"#EFF7EA",fontSize:13,fontWeight:"800"},checkinHint:{color:"#A9C1AD",fontSize:9,flex:1},moods:{flexDirection:"row",gap:6},moodButton:{flex:1,minHeight:47,borderRadius:11,backgroundColor:"rgba(255,255,255,.045)",borderWidth:1,borderColor:"rgba(180,227,138,.18)",alignItems:"center",justifyContent:"center",paddingVertical:6,paddingHorizontal:1},moodSelected:{backgroundColor:"rgba(143,209,79,.18)",borderColor:C.leaf400},moodEmoji:{fontSize:19,marginBottom:2},moodLabel:{color:"#D9E8D8",fontSize:8.5,fontWeight:"800"},selectedText:{color:"#FFFFFF"},energyRow:{flexDirection:"row",alignItems:"center",gap:6,marginTop:9},energyTitle:{color:"#C8D9C8",fontSize:10,fontWeight:"800",marginRight:2},energyButton:{width:27,height:27,borderRadius:8,backgroundColor:"rgba(255,255,255,.06)",borderWidth:1,borderColor:"rgba(180,227,138,.18)",alignItems:"center",justifyContent:"center"},energySelected:{backgroundColor:C.leaf400,borderColor:C.leaf400},energyNumber:{color:"#DCE9DB",fontSize:11,fontWeight:"900"},energyNumberSelected:{color:C.pine950},energyHint:{color:"#9FB6A2",fontSize:9,marginLeft:"auto"},
  card:{backgroundColor:C.card,borderRadius:21,padding:14,borderWidth:1,borderColor:C.line},sectionHeading:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:7,flexWrap:"wrap",marginBottom:9},cardTitle:{color:C.pine800,fontSize:14,fontWeight:"900"},target:{color:C.muted,fontSize:10,fontWeight:"700"},nutritionLayout:{flexDirection:"row",alignItems:"center",gap:10},ringWrap:{width:132,height:132,alignItems:"center",justifyContent:"center",position:"relative"},ringDot:{position:"absolute",width:8,height:8,borderRadius:4,top:"50%",left:"50%",marginTop:-4,marginLeft:-4},ringCenter:{alignItems:"center",justifyContent:"center"},ringNumber:{color:C.pine800,fontFamily:"Georgia",fontSize:27,fontWeight:"800"},ringLabel:{color:C.muted,fontSize:8,fontWeight:"900",letterSpacing:.7,marginTop:1},ringSub:{color:C.faint,fontSize:9,marginTop:2},macros:{flex:1,gap:10},macro:{gap:4},macroTop:{flexDirection:"row",alignItems:"center",gap:5},dot:{width:7,height:7,borderRadius:4},macroName:{color:C.ink,fontSize:10,fontWeight:"800",flex:1},macroValue:{color:C.muted,fontSize:8.5,fontWeight:"700"},macroTrack:{height:7,borderRadius:5,backgroundColor:C.paper2,overflow:"hidden"},macroFill:{height:7,borderRadius:5},helper:{color:C.muted,fontSize:10,lineHeight:15,marginTop:9},buttonRow:{flexDirection:"row",gap:8,marginTop:12},primaryButton:{flex:1,backgroundColor:C.pine700,borderRadius:12,paddingHorizontal:12,paddingVertical:11,alignItems:"center",justifyContent:"center"},primaryButtonFull:{backgroundColor:C.pine700,borderRadius:13,padding:14,alignItems:"center",marginTop:18,marginBottom:10},primaryButtonText:{color:"#F4F9EF",fontSize:11,fontWeight:"900"},secondaryButton:{borderRadius:12,borderWidth:1,borderColor:C.line,paddingHorizontal:13,paddingVertical:11,alignItems:"center",justifyContent:"center"},secondaryButtonText:{color:C.pine700,fontSize:11,fontWeight:"800"},
  twoCols:{flexDirection:"row",gap:9,alignItems:"stretch"},flexCard:{flex:1,minWidth:0,padding:11},waterPercent:{color:C.water,fontSize:11,fontWeight:"900"},waterBody:{flexDirection:"row",alignItems:"center",gap:10},bottle:{width:35,height:74,borderRadius:10,borderWidth:2,borderColor:"#BBDDF0",backgroundColor:"#D9EEF9",overflow:"hidden",justifyContent:"flex-end"},waterFill:{width:"100%",backgroundColor:C.water,borderRadius:7},waterNumbers:{flex:1},waterAmount:{color:"#1F7FA8",fontSize:18,fontWeight:"900"},waterUnit:{fontSize:10},waterButtons:{flexDirection:"row",gap:5,marginTop:8},waterSmall:{flex:1,alignItems:"center",justifyContent:"center",backgroundColor:C.paper2,borderRadius:8,paddingVertical:7},waterSmallText:{color:C.muted,fontSize:9,fontWeight:"800"},waterAdd:{flex:1.4,alignItems:"center",justifyContent:"center",backgroundColor:"#D9EEF9",borderRadius:8,paddingVertical:7},waterAddText:{color:"#1F7FA8",fontSize:9,fontWeight:"900"},waterChip:{flex:1,alignItems:"center",backgroundColor:C.card2,borderWidth:1,borderColor:C.line,borderRadius:8,paddingVertical:5},waterChipText:{color:C.muted,fontSize:9,fontWeight:"800"},habitRow:{flexDirection:"row",alignItems:"center",gap:5,paddingVertical:7},habitCheck:{width:19,height:19,borderRadius:6,borderWidth:1.5,borderColor:C.line,alignItems:"center",justifyContent:"center"},habitDone:{backgroundColor:C.pine600,borderColor:C.pine600},habitCheckText:{color:"#fff",fontSize:12,fontWeight:"900"},habitEmoji:{fontSize:14},habitLabel:{flex:1,color:C.ink,fontSize:9.5,fontWeight:"700"},habitLabelDone:{color:C.faint,textDecorationLine:"line-through"},habitTrack:{height:6,borderRadius:5,backgroundColor:C.paper2,overflow:"hidden",marginTop:6},habitTrackFill:{height:6,backgroundColor:C.leaf500},tipCard:{backgroundColor:"#FFF6E4",borderColor:"#EBC98F",borderWidth:1,borderRadius:17,padding:14},tipTitle:{color:"#8A5A10",fontSize:13,fontWeight:"900"},tipText:{color:"#6B4A12",fontSize:11,lineHeight:17,marginTop:6,fontWeight:"600"},
  sectionPage:{paddingTop:17,gap:13},historyDays:{flexDirection:"row",justifyContent:"space-between",gap:4,marginTop:8,marginBottom:15},historyDay:{flex:1,minWidth:0,alignItems:"center",paddingVertical:8,borderRadius:11,backgroundColor:C.paper2,borderWidth:1,borderColor:"transparent"},historyDayActive:{backgroundColor:C.pine700,borderColor:C.pine700},historyDayName:{color:C.muted,fontSize:9,fontWeight:"800",textTransform:"capitalize"},historyDayNumber:{color:C.pine800,fontSize:14,fontWeight:"900",marginTop:4},historyDayTextActive:{color:"#FFFFFF"},historyDot:{width:5,height:5,borderRadius:3,backgroundColor:"transparent",marginTop:5},historyDotOn:{backgroundColor:C.leaf400},historyLoading:{flexDirection:"row",alignItems:"center",gap:8,paddingVertical:8},historySelectedTitle:{color:C.pine800,fontSize:14,fontWeight:"900",textTransform:"capitalize",marginBottom:8},historyMetrics:{flexDirection:"row",gap:8},historyMetric:{flex:1,backgroundColor:C.paper,borderRadius:12,padding:10},historyMetricValue:{color:C.pine800,fontSize:16,fontWeight:"900"},historyDetail:{borderTopWidth:1,borderTopColor:C.line,marginTop:14,paddingTop:10,gap:4},historyDetailLabel:{color:C.muted,fontSize:9,fontWeight:"900",textTransform:"uppercase",marginTop:5},historyDetailValue:{color:C.ink,fontSize:11,lineHeight:16},historyTotalsRow:{flexDirection:"row",gap:10,marginTop:12},historyTotal:{flex:1,backgroundColor:C.paper,borderRadius:12,padding:11},historyTotalValue:{color:C.pine800,fontSize:20,fontWeight:"900"},historyChartTitle:{color:C.pine800,fontSize:11,fontWeight:"900",marginTop:16,marginBottom:8},historyChart:{height:120,flexDirection:"row",alignItems:"flex-end",justifyContent:"space-around",gap:5},historyBarColumn:{flex:1,height:"100%",alignItems:"center",justifyContent:"flex-end",gap:4},historyBarValue:{color:C.muted,fontSize:8,fontWeight:"700"},historyBarTrack:{height:78,width:"70%",backgroundColor:C.paper2,borderRadius:7,justifyContent:"flex-end",overflow:"hidden"},historyBar:{width:"100%",backgroundColor:C.leaf500,borderRadius:7,minHeight:3},historyBarLabel:{color:C.muted,fontSize:8,textTransform:"capitalize"},sectionTitleLarge:{color:C.pine800,fontFamily:"Georgia",fontSize:30,fontWeight:"700",marginTop:6},sectionSubtitle:{color:C.muted,fontSize:13,lineHeight:19,marginTop:-6},progressBig:{color:C.pine800,fontSize:25,fontWeight:"900",marginTop:12},addText:{color:C.pine600,fontWeight:"900",fontSize:12},mealRow:{flexDirection:"row",alignItems:"center",gap:7,borderTopWidth:1,borderTopColor:C.line,paddingVertical:10},mealCopy:{flex:1},mealName:{color:C.ink,fontWeight:"800",fontSize:12},mealKcal:{color:C.pine800,fontWeight:"900",fontSize:10},removeMeal:{width:25,height:25,alignItems:"center",justifyContent:"center",borderRadius:8,backgroundColor:C.paper2},removeMealText:{color:C.muted,fontSize:18},menuCard:{flexDirection:"row",alignItems:"center",backgroundColor:C.card,borderRadius:17,borderWidth:1,borderColor:C.line,padding:16,marginTop:10},menuIcon:{color:C.pine600,fontSize:21,width:38},menuText:{flex:1},menuTitle:{color:C.ink,fontWeight:"800",fontSize:13},menuSub:{color:C.muted,fontSize:10,marginTop:4},chevron:{color:C.muted,fontSize:25,paddingLeft:8},
  nav:{flexDirection:"row",alignItems:"center",justifyContent:"space-around",paddingTop:8,paddingBottom:6,paddingHorizontal:8,backgroundColor:C.pine900,borderTopWidth:1,borderTopColor:"rgba(143,209,79,.25)"},navItem:{flex:1,alignItems:"center",gap:3},navIconWrap:{minWidth:46,height:29,borderRadius:10,alignItems:"center",justifyContent:"center"},navIconActive:{backgroundColor:"rgba(143,209,79,.16)"},navIcon:{fontSize:20,color:"#EAF3E6"},navLabel:{color:"#9DB4A6",fontSize:9.5,fontWeight:"700"},navLabelActive:{color:C.leaf300,fontWeight:"900"},
  modalRoot:{flex:1,justifyContent:"flex-end"},scrim:{...StyleSheet.absoluteFill,backgroundColor:"rgba(11,30,22,.55)"},modalSheet:{maxHeight:"90%",backgroundColor:C.paper,borderTopLeftRadius:24,borderTopRightRadius:24,padding:18,paddingBottom:28},modalHandle:{width:42,height:5,borderRadius:4,backgroundColor:C.line,alignSelf:"center",marginBottom:14},modalTitle:{color:C.pine800,fontFamily:"Georgia",fontSize:22,fontWeight:"700",marginBottom:10},fieldLabel:{color:C.muted,fontSize:10,fontWeight:"900",letterSpacing:.5,marginTop:12,marginBottom:6,textTransform:"uppercase"},input:{backgroundColor:C.card2,borderWidth:1,borderColor:C.line,borderRadius:12,paddingHorizontal:13,paddingVertical:12,color:C.ink,fontSize:14},mealTypes:{flexDirection:"row",gap:6,flexWrap:"wrap"},mealType:{paddingHorizontal:10,paddingVertical:8,borderRadius:10,borderWidth:1,borderColor:C.line,backgroundColor:C.card},mealTypeOn:{backgroundColor:C.pine700,borderColor:C.pine700},mealTypeText:{color:C.muted,fontSize:10,fontWeight:"800"},mealTypeTextOn:{color:"#fff"},
});
