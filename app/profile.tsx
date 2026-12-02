import { useEffect, useState } from "react";
import { router } from "expo-router";
import { ActivityIndicator, Alert, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ApiError } from "../src/lib/api";
import { getCachedProfile, getMyProfile, getSavedToken, logoutAccount, saveMyProfile, UserProfile } from "../src/lib/auth";

export default function ProfileScreen() {
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [goal, setGoal] = useState("Улучшить привычки и самочувствие");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const saved = await getSavedToken();
        if (!saved) { router.replace("/login"); return; }
        let profile: UserProfile;
        try {
          profile = await getMyProfile(saved);
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) throw error;
          const cached = await getCachedProfile();
          if (!cached) throw error;
          profile = cached;
        }
        if (!active) return;
        setToken(saved);
        setName(profile.name ?? "");
        setAge(profile.age?.toString() ?? "");
        setHeight(profile.heightCm?.toString() ?? "");
        setWeight(profile.weightKg?.toString() ?? "");
        setGoal(profile.goal ?? "Улучшить привычки и самочувствие");
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          await logoutAccount();
          router.replace("/login");
        } else {
          Alert.alert("Не удалось загрузить профиль", error instanceof Error ? error.message : "Попробуйте ещё раз.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  async function save() {
    if (!token || !name.trim() || name.trim().length > 80) {
      Alert.alert("Проверьте имя", "Укажите имя длиной от 1 до 80 символов.");
      return;
    }
    const numberOrNull = (value: string) => value.trim() ? Number(value.replace(",", ".")) : null;
    const ageValue = numberOrNull(age), heightValue = numberOrNull(height), weightValue = numberOrNull(weight);
    if (
      (ageValue !== null && (!Number.isInteger(ageValue) || ageValue < 1 || ageValue > 120)) ||
      (heightValue !== null && (!Number.isFinite(heightValue) || heightValue <= 0 || heightValue > 300)) ||
      (weightValue !== null && (!Number.isFinite(weightValue) || weightValue <= 0 || weightValue > 500)) ||
      goal.length > 500
    ) {
      Alert.alert("Проверьте значения", "Возраст: целое число от 1 до 120; рост: до 300 см; вес: до 500 кг; цель: не более 500 символов.");
      return;
    }
    setBusy(true);
    try {
      await saveMyProfile(token, { name: name.trim(), age: ageValue, heightCm: heightValue, weightKg: weightValue, goal });
      Alert.alert("Сохранено", "Данные профиля обновлены.");
    } catch (error) {
      Alert.alert("Не удалось сохранить", error instanceof Error ? error.message : "Попробуйте ещё раз.");
    } finally { setBusy(false); }
  }

  async function logout() {
    await logoutAccount();
    router.replace("/");
  }

  if (loading) return <SafeAreaView style={styles.page}><ActivityIndicator color="#315D48" style={{ flex: 1 }} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.brand}>П У Т Ь</Text>
        <Text style={styles.title}>Ваш профиль</Text>
        <Text style={styles.copy}>Заполните только то, чем готовы поделиться. Эти данные помогут настроить ваш путь.</Text>
        <Field label="Имя" value={name} onChangeText={setName} placeholder="Ваше имя" />
        <Field label="Возраст" value={age} onChangeText={setAge} placeholder="Например, 30" keyboardType="numeric" />
        <Field label="Рост, см" value={height} onChangeText={setHeight} placeholder="Например, 170" keyboardType="decimal-pad" />
        <Field label="Вес, кг" value={weight} onChangeText={setWeight} placeholder="Например, 68" keyboardType="decimal-pad" />
        <Text style={styles.label}>Ваша цель</Text>
        <TextInput style={[styles.input, styles.goal]} value={goal} onChangeText={setGoal} multiline />
        <Pressable style={[styles.primary, busy && styles.disabled]} onPress={save} disabled={busy}>
          <Text style={styles.primaryText}>{busy ? "Сохраняем..." : "Сохранить профиль"}</Text>
        </Pressable>
        <Pressable onPress={logout} style={styles.logout}><Text style={styles.logoutText}>Выйти из аккаунта</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field(props: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: "numeric" | "decimal-pad" }) {
  return <View><Text style={styles.label}>{props.label}</Text><TextInput style={styles.input} value={props.value} onChangeText={props.onChangeText} placeholder={props.placeholder} keyboardType={props.keyboardType} /></View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F8F8F3" },
  content: { padding: 26, paddingBottom: 42 },
  brand: { color: "#315D48", letterSpacing: 5, fontSize: 13, fontWeight: "700", marginBottom: 30 },
  title: { color: "#20352C", fontFamily: "Georgia", fontSize: 32 },
  copy: { color: "#738178", fontSize: 14, lineHeight: 22, marginTop: 10, marginBottom: 18 },
  label: { color: "#34483C", fontSize: 13, fontWeight: "600", marginBottom: 8, marginTop: 14 },
  input: { backgroundColor: "#FFFFFF", borderColor: "#E1E7DF", borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: "#20352C" },
  goal: { minHeight: 76, textAlignVertical: "top" },
  primary: { backgroundColor: "#315D48", borderRadius: 16, padding: 17, alignItems: "center", marginTop: 28 },
  disabled: { opacity: 0.6 },
  primaryText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  logout: { padding: 18, alignItems: "center", marginTop: 8 },
  logoutText: { color: "#8A625B", fontWeight: "600" }
});