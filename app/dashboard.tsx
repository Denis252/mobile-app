import { useEffect, useMemo, useState } from "react";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError } from "../src/lib/api";
import { getMyProfile, getSavedToken, logoutAccount, UserProfile } from "../src/lib/auth";

type Tab = "today" | "nutrition" | "progress" | "more";

const palette = {
  bg: "#F3EDE2",
  surface: "#FBF8F1",
  ink: "#22322B",
  muted: "#5C6B60",
  blue: "#23684A",
  blueSoft: "#E4EEFB",
  aqua: "#5FB56E",
  aquaSoft: "#EAF3E6",
  line: "#DDD3BF",
  purple: "#F2A93B",
};

export default function DashboardScreen() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("today");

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

  const firstName = useMemo(() => profile?.name?.trim().split(/\\s+/)[0] || "друг", [profile?.name]);

  if (loading) {
    return <SafeAreaView style={styles.loading}><ActivityIndicator color={palette.blue} size="large" /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.page} edges={["top", "bottom"]}>
      <View style={styles.topbar}>
        <View>
          <Text style={styles.brand}>П У Т Ь <Text style={styles.infinity}>∞</Text></Text>
          <Text style={styles.eyebrow}>PERSONAL LIFE OS</Text>
        </View>
        <Pressable onPress={() => router.push("/profile")} style={styles.avatarButton} accessibilityLabel="Открыть профиль">
          <Text style={styles.avatarText}>{firstName.slice(0, 1).toUpperCase()}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {tab === "today" && <TodayContent name={firstName} goal={profile?.goal || "Твой личный путь начинается с одного небольшого шага."} onProfile={() => router.push("/profile")} />}
        {tab === "nutrition" && <EmptySection icon="◉" title="Питание" subtitle="Осознанный выбор начинается с внимания к себе." body="Здесь появится дневник питания, блюда и удобный обзор рациона." />}
        {tab === "progress" && <EmptySection icon="↗" title="Твой прогресс" subtitle="Большие перемены складываются из небольших шагов." body="Когда появятся первые записи, здесь соберётся история твоего пути." />}
        {tab === "more" && <MoreContent onProfile={() => router.push("/profile")} onLogout={async () => { await logoutAccount(); router.replace("/"); }} />}
      </ScrollView>

      <View style={styles.nav}>
        <NavItem icon="⌂" label="Сегодня" active={tab === "today"} onPress={() => setTab("today")} />
        <NavItem icon="◉" label="Питание" active={tab === "nutrition"} onPress={() => setTab("nutrition")} />
        <NavItem icon="↗" label="Прогресс" active={tab === "progress"} onPress={() => setTab("progress")} />
        <NavItem icon="•••" label="Ещё" active={tab === "more"} onPress={() => setTab("more")} />
      </View>
    </SafeAreaView>
  );
}

function TodayContent({ name, goal, onProfile }: { name: string; goal: string; onProfile: () => void }) {
  return (
    <>
      <View style={styles.greeting}>
        <View style={styles.greetingText}>
          <Text style={styles.kicker}>СЕГОДНЯ · ТВОЙ НОВЫЙ ДЕНЬ</Text>
          <Text style={styles.heading}>Привет, {name}!</Text>
          <Text style={styles.subtitle}>Сегодня — хорошее время сделать что-то для себя.</Text>
        </View>
        <View style={styles.sunOrb}><Text style={styles.sunGlyph}>✦</Text></View>
      </View>

      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}><Text style={styles.heroBadgeText}>ТВОЙ ОРИЕНТИР</Text></View>
          <Text style={styles.sparkle}>✧</Text>
        </View>
        <Text style={styles.heroTitle}>Двигайся в своём ритме</Text>
        <Text style={styles.heroCopy}>{goal}</Text>
        <Pressable style={styles.heroButton} onPress={onProfile}>
          <Text style={styles.heroButtonText}>Настроить свой путь  →</Text>
        </Pressable>
        <View style={styles.heroDecoration} />
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Твой день</Text>
        <Text style={styles.sectionHint}>МЯГКО И БЕЗ СПЕШКИ</Text>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: palette.aquaSoft }]}><Text style={styles.statGlyph}>◌</Text></View>
          <Text style={styles.statLabel}>Вода</Text>
          <Text style={styles.statValue}>— <Text style={styles.statUnit}>мл</Text></Text>
          <Text style={styles.statNote}>Пока нет записей</Text>
        </View>
        <View style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: palette.blueSoft }]}><Text style={[styles.statGlyph, { color: palette.blue }]}>✓</Text></View>
          <Text style={styles.statLabel}>Привычки</Text>
          <Text style={styles.statValue}>— <Text style={styles.statUnit}>/ —</Text></Text>
          <Text style={styles.statNote}>Начни с малого</Text>
        </View>
      </View>

      <View style={styles.progressCard}>
        <View style={styles.progressHeader}>
          <View><Text style={styles.cardEyebrow}>ТВОЙ ПРОГРЕСС</Text><Text style={styles.progressTitle}>Каждый шаг имеет значение</Text></View>
          <View style={styles.progressIcon}><Text style={{ color: palette.aqua, fontSize: 20 }}>↗</Text></View>
        </View>
        <View style={styles.progressTrack}><View style={styles.progressFill} /></View>
        <Text style={styles.progressFoot}>Здесь появится твоя история достижений</Text>
      </View>

      <View style={styles.quoteCard}>
        <Text style={styles.quoteMark}>“</Text>
        <Text style={styles.quote}>Не нужно менять всё сразу. Достаточно выбрать следующий хороший шаг.</Text>
        <Text style={styles.quoteCaption}>ТВОЙ ПУТЬ · ОДИН ДЕНЬ ЗА РАЗ</Text>
      </View>
    </>
  );
}

function EmptySection({ icon, title, subtitle, body }: { icon: string; title: string; subtitle: string; body: string }) {
  return (
    <View style={styles.sectionPage}>
      <Text style={styles.kicker}>HORIZON 2080 · PERSONAL LIFE OS</Text>
      <Text style={styles.heading}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
      <View style={styles.emptyCard}>
        <View style={styles.emptyIcon}><Text style={styles.emptyGlyph}>{icon}</Text></View>
        <Text style={styles.emptyTitle}>Это пространство для тебя</Text>
        <Text style={styles.emptyCopy}>{body}</Text>
        <View style={styles.comingSoon}><Text style={styles.comingSoonText}>РАЗДЕЛ БУДЕТ РАЗВИВАТЬСЯ</Text></View>
      </View>
    </View>
  );
}

function MoreContent({ onProfile, onLogout }: { onProfile: () => void; onLogout: () => void }) {
  return (
    <View style={styles.sectionPage}>
      <Text style={styles.kicker}>ТВОЁ ПРОСТРАНСТВО</Text>
      <Text style={styles.heading}>Ещё</Text>
      <Text style={styles.subtitle}>Всё важное — рядом.</Text>
      <Pressable style={styles.menuCard} onPress={onProfile}><Text style={styles.menuIcon}>◉</Text><View style={styles.menuText}><Text style={styles.menuTitle}>Личный профиль</Text><Text style={styles.menuSub}>Данные и твоя цель</Text></View><Text style={styles.chevron}>›</Text></Pressable>
      <Pressable style={styles.menuCard} onPress={onLogout}><Text style={styles.menuIcon}>↪</Text><View style={styles.menuText}><Text style={styles.menuTitle}>Выйти из аккаунта</Text><Text style={styles.menuSub}>Завершить текущий сеанс</Text></View><Text style={styles.chevron}>›</Text></Pressable>
    </View>
  );
}

function NavItem({ icon, label, active, onPress }: { icon: string; label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.navItem}>
      <View style={[styles.navIconWrap, active && styles.navIconActive]}><Text style={[styles.navIcon, active && styles.navIconSelected]}>{icon}</Text></View>
      <Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: palette.bg, alignItems: "center", justifyContent: "center" },
  page: { flex: 1, backgroundColor: palette.bg },
  topbar: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: { color: "#143D2C", fontFamily: "Georgia", fontSize: 22, fontWeight: "800", letterSpacing: 0.5 },
  infinity: { color: palette.blue, letterSpacing: 0 },
  eyebrow: { color: palette.muted, fontSize: 8, letterSpacing: 2.2, marginTop: 4, fontWeight: "700" },
  avatarButton: { width: 42, height: 42, borderRadius: 16, backgroundColor: "#E4EEFB", borderWidth: 1, borderColor: "#CFE1C2", alignItems: "center", justifyContent: "center" },
  avatarText: { color: palette.blue, fontWeight: "800", fontSize: 17 },
  scroll: { paddingHorizontal: 20, paddingBottom: 44 },
  greeting: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8, marginBottom: 20 },
  greetingText: { flex: 1, paddingRight: 8 },
  kicker: { color: palette.aqua, fontSize: 9, letterSpacing: 1.6, fontWeight: "800", marginBottom: 8 },
  heading: { color: palette.ink, fontFamily: "Georgia", fontSize: 30, lineHeight: 37, fontWeight: "700", letterSpacing: -0.4 },
  subtitle: { color: palette.muted, fontSize: 13, lineHeight: 20, marginTop: 7 },
  sunOrb: { width: 58, height: 58, borderRadius: 22, backgroundColor: "#E4EEFB", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#CFE1C2" },
  sunGlyph: { color: palette.blue, fontSize: 29 },
  heroCard: { backgroundColor: "#143D2C", borderRadius: 24, padding: 21, overflow: "hidden", marginBottom: 25 },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  heroBadge: { backgroundColor: "rgba(255,255,255,0.12)", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  heroBadgeText: { color: "#B4E38A", fontSize: 8, fontWeight: "800", letterSpacing: 1.5 },
  sparkle: { color: "#F2A93B", fontSize: 24 },
  heroTitle: { color: "#FBF8F1", fontFamily: "Georgia", fontSize: 23, lineHeight: 29, fontWeight: "700", marginTop: 16, maxWidth: 260 },
  heroCopy: { color: "#C9DCC3", fontSize: 13, lineHeight: 20, marginTop: 8, maxWidth: 300 },
  heroButton: { alignSelf: "flex-start", backgroundColor: "#2F7F5B", paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, marginTop: 17 },
  heroButtonText: { color: "#FBF8F1", fontWeight: "700", fontSize: 11 },
  heroDecoration: { position: "absolute", width: 150, height: 150, borderRadius: 75, borderWidth: 1, borderColor: "rgba(124,225,220,0.18)", right: -70, bottom: -88 },
  sectionHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 },
  sectionTitle: { color: "#143D2C", fontFamily: "Georgia", fontSize: 20, fontWeight: "700" },
  sectionHint: { color: palette.muted, fontSize: 8, letterSpacing: 1.1, fontWeight: "700" },
  statsRow: { flexDirection: "row", gap: 12 },
  statCard: { flex: 1, backgroundColor: palette.surface, borderRadius: 19, padding: 15, borderWidth: 1, borderColor: palette.line, minHeight: 146 },
  statIcon: { width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  statGlyph: { color: palette.aqua, fontSize: 20, fontWeight: "800" },
  statLabel: { color: palette.muted, fontSize: 11, fontWeight: "600" },
  statValue: { color: palette.ink, fontSize: 24, fontWeight: "800", marginTop: 3 },
  statUnit: { color: palette.muted, fontSize: 11, fontWeight: "600" },
  statNote: { color: palette.muted, fontSize: 9, marginTop: 4 },
  progressCard: { backgroundColor: palette.surface, borderRadius: 19, padding: 17, borderWidth: 1, borderColor: palette.line, marginTop: 13 },
  progressHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardEyebrow: { color: palette.aqua, fontSize: 8, letterSpacing: 1.5, fontWeight: "800" },
  progressTitle: { color: palette.ink, fontFamily: "Georgia", fontSize: 15, fontWeight: "700", marginTop: 5 },
  progressIcon: { width: 36, height: 36, borderRadius: 13, backgroundColor: palette.aquaSoft, alignItems: "center", justifyContent: "center" },
  progressTrack: { height: 7, backgroundColor: "#E9E1D0", borderRadius: 5, marginTop: 17, overflow: "hidden" },
  progressFill: { width: "8%", height: 7, backgroundColor: palette.aqua, borderRadius: 5 },
  progressFoot: { color: palette.muted, fontSize: 10, marginTop: 8 },
  quoteCard: { backgroundColor: "#E9E1D0", borderRadius: 19, padding: 17, marginTop: 13, marginBottom: 10 },
  quoteMark: { color: palette.blue, fontSize: 30, lineHeight: 30, fontWeight: "800" },
  quote: { color: palette.ink, fontSize: 14, lineHeight: 21, fontWeight: "600", marginTop: 2 },
  quoteCaption: { color: palette.muted, fontSize: 8, letterSpacing: 1.2, fontWeight: "800", marginTop: 12 },
  nav: { flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingTop: 9, paddingBottom: 5, paddingHorizontal: 8, backgroundColor: "#0F2E22", borderTopWidth: 1, borderTopColor: "#23684A" },
  navItem: { flex: 1, alignItems: "center", gap: 3 },
  navIconWrap: { minWidth: 46, height: 29, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  navIconActive: { backgroundColor: "rgba(143,209,79,0.16)" },
  navIcon: { color: "#9DB4A6", fontSize: 20, fontWeight: "700" },
  navIconSelected: { color: "#B4E38A" },
  navLabel: { color: "#9DB4A6", fontSize: 9, fontWeight: "600" },
  navLabelActive: { color: "#B4E38A", fontWeight: "800" },
  sectionPage: { paddingTop: 22 },
  emptyCard: { backgroundColor: palette.surface, borderRadius: 23, padding: 24, alignItems: "center", marginTop: 28, borderWidth: 1, borderColor: palette.line },
  emptyIcon: { width: 62, height: 62, borderRadius: 22, backgroundColor: palette.blueSoft, alignItems: "center", justifyContent: "center", marginBottom: 18 },
  emptyGlyph: { color: palette.blue, fontSize: 28, fontWeight: "700" },
  emptyTitle: { color: palette.ink, fontSize: 17, fontWeight: "800", textAlign: "center" },
  emptyCopy: { color: palette.muted, fontSize: 13, lineHeight: 20, textAlign: "center", marginTop: 9 },
  comingSoon: { backgroundColor: palette.aquaSoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, marginTop: 18 },
  comingSoonText: { color: "#23684A", fontSize: 8, fontWeight: "800", letterSpacing: 1.1 },
  menuCard: { flexDirection: "row", alignItems: "center", backgroundColor: palette.surface, borderRadius: 17, borderWidth: 1, borderColor: palette.line, padding: 16, marginTop: 12 },
  menuIcon: { color: palette.blue, fontSize: 21, width: 38 },
  menuText: { flex: 1 },
  menuTitle: { color: palette.ink, fontWeight: "800", fontSize: 13 },
  menuSub: { color: palette.muted, fontSize: 10, marginTop: 4 },
  chevron: { color: palette.muted, fontSize: 25, paddingLeft: 8 },
});
