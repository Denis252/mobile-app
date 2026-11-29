import { useEffect, useMemo, useState } from "react";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError } from "../src/lib/api";
import { getMyProfile, getSavedToken, logoutAccount, UserProfile } from "../src/lib/auth";

type Tab = "today" | "nutrition" | "progress" | "more";
const C = {
  pine950: "#0B241A", pine900: "#0F2E22", pine800: "#143D2C", pine700: "#1B5138", pine600: "#23684A",
  leaf500: "#5FB56E", leaf400: "#8FD14F", leaf300: "#B4E38A", amber: "#F2A93B",
  paper: "#F3EDE2", paper2: "#E9E1D0", card: "#FBF8F1", card2: "#FFFDF8",
  ink: "#22322B", muted: "#5C6B60", faint: "#8B968C", line: "#DDD3BF",
  blue: "#4C8DF5", pink: "#D9569C", fiber: "#6BBF59",
};

const moods = [
  { value: "good", emoji: "🌞", label: "Хорошо" },
  { value: "normal", emoji: "🙂", label: "Нормально" },
  { value: "low", emoji: "😮‍💨", label: "Мало сил" },
  { value: "tense", emoji: "🌧️", label: "Напряжённо" },
];

export default function DashboardScreen() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("today");
  const [mood, setMood] = useState<string | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getSavedToken();
        if (!token) { router.replace("/login"); return; }
        const data = await getMyProfile(token);
        if (active) setProfile(data);
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          await logoutAccount();
          router.replace("/login");
        } else {
          router.replace("/profile");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const firstName = useMemo(() => profile?.name?.trim().split(/\s+/)[0] || "друг", [profile?.name]);
  if (loading) return <SafeAreaView style={styles.loading}><ActivityIndicator color={C.pine600} size="large" /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.page} edges={["top", "bottom"]}>
      <View style={styles.topbar}>
        <Text style={styles.logo}><Text style={styles.leaf}>🌿 </Text>Путь</Text>
        <Pressable style={styles.menuButton} onPress={() => setTab("more")}><Text style={styles.menuGlyph}>☰</Text></Pressable>
        <View style={styles.spacer} />
        <View style={styles.streak}><Text>🔥</Text><Text style={styles.streakText}>0</Text></View>
        <View style={styles.mute}><Text style={styles.muteGlyph}>🔇</Text></View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {tab === "today" && <TodayContent name={firstName} goal={profile?.goal || "Добавь свою причину — она поможет не терять направление."} mood={mood} energy={energy} onMood={setMood} onEnergy={setEnergy} onProfile={() => router.push("/profile")} />}
        {tab === "nutrition" && <EmptySection title="Питание" subtitle="Осознанный выбор начинается с внимания к себе." body="Здесь будет дневник питания и подробная история рациона." />}
        {tab === "progress" && <EmptySection title="Прогресс" subtitle="Большие перемены складываются из небольших шагов." body="Когда появятся первые записи, здесь соберётся история твоего пути." />}
        {tab === "more" && <MoreContent onProfile={() => router.push("/profile")} onLogout={async () => { await logoutAccount(); router.replace("/"); }} />}
      </ScrollView>

      <View style={styles.nav}>
        <NavItem icon="🏠" label="Сегодня" active={tab === "today"} onPress={() => setTab("today")} />
        <NavItem icon="🍽️" label="Питание" active={tab === "nutrition"} onPress={() => setTab("nutrition")} />
        <NavItem icon="📊" label="Прогресс" active={tab === "progress"} onPress={() => setTab("progress")} />
        <NavItem icon="☰" label="Ещё" active={tab === "more"} onPress={() => setTab("more")} />
      </View>
    </SafeAreaView>
  );
}

function TodayContent({ name, goal, mood, energy, onMood, onEnergy, onProfile }: {
  name: string; goal: string; mood: string | null; energy: number | null;
  onMood: (v: string) => void; onEnergy: (v: number) => void; onProfile: () => void;
}) {
  const h = new Date().getHours();
  const greeting = h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
  const date = new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
  return (
    <>
      <View style={styles.hero}>
        <Text style={styles.hello}>{greeting}, <Text style={styles.helloName}>{name}</Text></Text>
        <Text style={styles.date}>{date} · твой путь продолжается</Text>
        <Pressable style={styles.reason} onPress={onProfile}>
          <Text style={styles.reasonQuote}>«</Text>
          <View style={styles.reasonBody}>
            <Text style={styles.reasonLabel}>ЧТО ДЛЯ ТЕБЯ ВАЖНО</Text>
            <Text style={styles.reasonText} numberOfLines={2}>{goal}</Text>
          </View>
          <Text style={styles.edit}>✎</Text>
        </Pressable>
        <Text style={styles.priority}>Не нужно делать всё идеально. Достаточно одного полезного шага сегодня.</Text>
      </View>

      <View style={styles.checkin}>
        <View style={styles.checkinHeader}>
          <Text style={styles.checkinTitle}>Как ты сегодня?</Text>
          <Text style={styles.checkinHint}>{mood ? "Отметка выбрана" : "Прислушайся к себе"}</Text>
        </View>
        <View style={styles.moods}>
          {moods.map(item => (
            <Pressable key={item.value} onPress={() => onMood(item.value)} style={[styles.moodButton, mood === item.value && styles.moodSelected]}>
              <Text style={styles.moodEmoji}>{item.emoji}</Text>
              <Text style={[styles.moodLabel, mood === item.value && styles.selectedText]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.energyRow}>
          <Text style={styles.energyTitle}>Энергия</Text>
          {[1, 2, 3, 4, 5].map(n => (
            <Pressable key={n} onPress={() => onEnergy(n)} style={[styles.energyButton, energy === n && styles.energySelected]}>
              <Text style={[styles.energyNumber, energy === n && styles.energyNumberSelected]}>{n}</Text>
            </Pressable>
          ))}
          <Text style={styles.energyHint}>{energy ? `${energy}/5` : "1–5"}</Text>
        </View>
      </View>

      <View style={styles.nutritionCard}>
        <View style={styles.nutritionHeading}>
          <Text style={styles.nutritionTitle}>🍽️ Питание за сегодня</Text>
          <Text style={styles.target}>ориентир — ккал</Text>
        </View>
        <View style={styles.ringLayout}>
          <View style={styles.ring}>
            <View style={styles.ringInner}>
              <Text style={styles.ringNumber}>—</Text>
              <Text style={styles.ringLabel}>НЕТ ЗАПИСЕЙ</Text>
              <Text style={styles.ringSub}>из — ккал</Text>
            </View>
          </View>
          <View style={styles.macros}>
            <Macro label="Белки" color={C.blue} />
            <Macro label="Жиры" color={C.pink} />
            <Macro label="Углеводы" color={C.amber} />
            <Macro label="Клетчатка" color={C.fiber} />
          </View>
        </View>
        <Text style={styles.noNutrition}>Добавь первый приём пищи — здесь появятся калории и состав рациона.</Text>
        <Pressable style={styles.primaryButton} onPress={() => router.push("/profile")}>
          <Text style={styles.primaryButtonText}>Настроить профиль и цели</Text>
        </Pressable>
      </View>
    </>
  );
}

function Macro({ label, color }: { label: string; color: string }) {
  return (
    <View style={styles.macro}>
      <View style={styles.macroTop}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={styles.macroName}>{label}</Text>
        <Text style={styles.macroValue}>— / — г</Text>
      </View>
      <View style={styles.macroTrack} />
    </View>
  );
}

function EmptySection({ title, subtitle, body }: { title: string; subtitle: string; body: string }) {
  return <View style={styles.sectionPage}><Text style={styles.kicker}>ПУТЬ · PERSONAL LIFE OS</Text><Text style={styles.sectionTitleLarge}>{title}</Text><Text style={styles.sectionSubtitle}>{subtitle}</Text><View style={styles.emptyCard}><Text style={styles.emptyLeaf}>🌿</Text><Text style={styles.emptyTitle}>Это пространство для тебя</Text><Text style={styles.emptyCopy}>{body}</Text></View></View>;
}

function MoreContent({ onProfile, onLogout }: { onProfile: () => void; onLogout: () => void }) {
  return <View style={styles.sectionPage}><Text style={styles.kicker}>ТВОЁ ПРОСТРАНСТВО</Text><Text style={styles.sectionTitleLarge}>Ещё</Text><Pressable style={styles.menuCard} onPress={onProfile}><Text style={styles.menuIcon}>◉</Text><View style={styles.menuText}><Text style={styles.menuTitle}>Личный профиль</Text><Text style={styles.menuSub}>Данные и твоя цель</Text></View><Text style={styles.chevron}>›</Text></Pressable><Pressable style={styles.menuCard} onPress={onLogout}><Text style={styles.menuIcon}>↪</Text><View style={styles.menuText}><Text style={styles.menuTitle}>Выйти из аккаунта</Text><Text style={styles.menuSub}>Завершить текущий сеанс</Text></View><Text style={styles.chevron}>›</Text></Pressable></View>;
}

function NavItem({ icon, label, active, onPress }: { icon: string; label: string; active: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={styles.navItem}><View style={[styles.navIconWrap, active && styles.navIconActive]}><Text style={styles.navIcon}>{icon}</Text></View><Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: C.paper, alignItems: "center", justifyContent: "center" },
  page: { flex: 1, backgroundColor: C.paper },
  topbar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 20, paddingTop: 9, paddingBottom: 13, borderBottomWidth: 1, borderBottomColor: "#E8E0CE" },
  logo: { color: C.pine800, fontFamily: "Georgia", fontSize: 24, fontWeight: "800" },
  leaf: { fontSize: 21 },
  menuButton: { width: 43, height: 43, borderRadius: 13, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  menuGlyph: { color: C.pine800, fontSize: 24 },
  spacer: { flex: 1 },
  streak: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 22, backgroundColor: "#FBE8C8", borderWidth: 1, borderColor: "#EBC98F" },
  streakText: { color: "#8A5A10", fontWeight: "800", fontSize: 13 },
  mute: { width: 43, height: 43, borderRadius: 13, backgroundColor: C.paper2, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  muteGlyph: { fontSize: 19 },
  scroll: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 14 },
  hero: { backgroundColor: C.pine800, borderRadius: 26, padding: 20, paddingBottom: 17, overflow: "hidden", borderWidth: 1, borderColor: "rgba(143,209,79,0.22)" },
  hello: { color: "#EAF3E6", fontFamily: "Georgia", fontSize: 27, lineHeight: 34, fontWeight: "700" },
  helloName: { color: C.leaf300, fontStyle: "italic" },
  date: { color: "#9DB4A6", fontSize: 12, fontWeight: "600", marginTop: 4, textTransform: "capitalize" },
  reason: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 18, padding: 13, borderRadius: 15, backgroundColor: "rgba(255,253,248,0.07)", borderWidth: 1, borderColor: "rgba(180,227,138,0.25)" },
  reasonQuote: { color: C.amber, fontFamily: "Georgia", fontSize: 30, lineHeight: 27, fontWeight: "700" },
  reasonBody: { flex: 1 },
  reasonLabel: { color: C.amber, fontSize: 11, fontWeight: "800", letterSpacing: 0.6, marginBottom: 4 },
  reasonText: { color: "#EAF3E6", fontSize: 13, lineHeight: 19 },
  edit: { color: "#9DB4A6", fontSize: 17 },
  priority: { color: "#C9DCC3", fontSize: 13, lineHeight: 19, fontWeight: "600", marginTop: 17 },
  checkin: { backgroundColor: C.card, borderRadius: 23, padding: 15, borderWidth: 1, borderColor: C.line },
  checkinHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 13, flexWrap: "wrap" },
  checkinTitle: { color: C.pine800, fontSize: 16, fontWeight: "800" },
  checkinHint: { color: C.faint, fontSize: 11, flex: 1 },
  moods: { flexDirection: "row", gap: 7 },
  moodButton: { flex: 1, minHeight: 75, borderRadius: 13, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center", paddingVertical: 7, paddingHorizontal: 2 },
  moodSelected: { backgroundColor: "#E4EEE5", borderColor: C.pine600, borderWidth: 1.5 },
  moodEmoji: { fontSize: 23, marginBottom: 4 },
  moodLabel: { color: C.muted, fontSize: 9, fontWeight: "700" },
  selectedText: { color: C.pine800 },
  energyRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 13 },
  energyTitle: { color: C.muted, fontSize: 11, fontWeight: "700", marginRight: 3 },
  energyButton: { width: 35, height: 35, borderRadius: 11, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  energySelected: { backgroundColor: C.pine600, borderColor: C.pine600 },
  energyNumber: { color: C.muted, fontSize: 12, fontWeight: "700" },
  energyNumberSelected: { color: "#FFFFFF" },
  energyHint: { color: C.faint, fontSize: 10, marginLeft: "auto" },
  nutritionCard: { backgroundColor: C.card, borderRadius: 23, padding: 16, borderWidth: 1, borderColor: C.line },
  nutritionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 },
  nutritionTitle: { color: C.pine800, fontSize: 15, fontWeight: "800" },
  target: { color: C.muted, fontSize: 11, fontWeight: "700" },
  ringLayout: { flexDirection: "row", alignItems: "center", gap: 13, marginTop: 18 },
  ring: { width: 150, height: 150, borderRadius: 75, borderWidth: 12, borderColor: C.paper2, alignItems: "center", justifyContent: "center" },
  ringInner: { alignItems: "center", justifyContent: "center" },
  ringNumber: { color: C.pine800, fontFamily: "Georgia", fontSize: 35, fontStyle: "italic" },
  ringLabel: { color: C.muted, fontSize: 9, fontWeight: "800", letterSpacing: 0.7, marginTop: 2 },
  ringSub: { color: C.faint, fontSize: 10, marginTop: 4 },
  macros: { flex: 1, gap: 12 },
  macro: { gap: 5 },
  macroTop: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  macroName: { color: C.ink, fontSize: 11, fontWeight: "800", flex: 1 },
  macroValue: { color: C.muted, fontSize: 9, fontWeight: "600" },
  macroTrack: { height: 8, borderRadius: 5, backgroundColor: C.paper2 },
  noNutrition: { color: C.muted, fontSize: 11, lineHeight: 17, marginTop: 16 },
  primaryButton: { alignSelf: "flex-start", backgroundColor: C.pine700, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, marginTop: 13 },
  primaryButtonText: { color: "#F4F9EF", fontSize: 11, fontWeight: "800" },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingTop: 9, paddingBottom: 6, paddingHorizontal: 8, backgroundColor: C.pine900, borderTopWidth: 1, borderTopColor: "rgba(143,209,79,0.25)" },
  navItem: { flex: 1, alignItems: "center", gap: 3 },
  navIconWrap: { minWidth: 47, height: 31, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  navIconActive: { backgroundColor: "rgba(143,209,79,0.16)" },
  navIcon: { fontSize: 20 },
  navLabel: { color: "#9DB4A6", fontSize: 10, fontWeight: "700" },
  navLabelActive: { color: C.leaf300, fontWeight: "800" },
  sectionPage: { paddingTop: 18 },
  kicker: { color: C.leaf500, fontSize: 10, fontWeight: "800", letterSpacing: 1.4 },
  sectionTitleLarge: { color: C.pine800, fontFamily: "Georgia", fontSize: 30, fontWeight: "700", marginTop: 8 },
  sectionSubtitle: { color: C.muted, fontSize: 14, marginTop: 7 },
  emptyCard: { backgroundColor: C.card, borderRadius: 22, padding: 24, alignItems: "center", marginTop: 25, borderWidth: 1, borderColor: C.line },
  emptyLeaf: { fontSize: 36, marginBottom: 13 },
  emptyTitle: { color: C.ink, fontSize: 17, fontWeight: "800" },
  emptyCopy: { color: C.muted, fontSize: 13, lineHeight: 20, textAlign: "center", marginTop: 9 },
  menuCard: { flexDirection: "row", alignItems: "center", backgroundColor: C.card, borderRadius: 17, borderWidth: 1, borderColor: C.line, padding: 16, marginTop: 12 },
  menuIcon: { color: C.pine600, fontSize: 21, width: 38 },
  menuText: { flex: 1 },
  menuTitle: { color: C.ink, fontWeight: "800", fontSize: 13 },
  menuSub: { color: C.muted, fontSize: 10, marginTop: 4 },
  chevron: { color: C.muted, fontSize: 25, paddingLeft: 8 },
});
