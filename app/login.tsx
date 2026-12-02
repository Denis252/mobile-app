import { useState } from "react";
import { Link, router } from "expo-router";
import { Alert, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ApiError } from "../src/lib/api";
import { loginAccount } from "../src/lib/auth";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.trim() || !password) {
      Alert.alert("Заполните поля", "Введите электронную почту и пароль.");
      return;
    }
    setBusy(true);
    try {
      await loginAccount({ email: email.trim().toLowerCase(), password });
      router.replace("/dashboard");
    } catch (error) {
      const message = error instanceof ApiError && error.status === 401
        ? "Неверная почта или пароль."
        : error instanceof Error ? error.message : "Не удалось войти.";
      Alert.alert("Не получилось войти", message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.brand}>П У Т Ь</Text>
        <Text style={styles.title}>С возвращением</Text>
        <Text style={styles.copy}>Войдите, чтобы продолжить свой путь.</Text>
        <Text style={styles.label}>Электронная почта</Text>
        <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
        <Text style={styles.label}>Пароль</Text>
        <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Ваш пароль" secureTextEntry />
        <Pressable style={[styles.primary, busy && styles.disabled]} onPress={submit} disabled={busy}>
          <Text style={styles.primaryText}>{busy ? "Входим..." : "Войти"}</Text>
        </Pressable>
        <Text style={styles.bottom}>Нет аккаунта? <Link href="/register" style={styles.link}>Зарегистрироваться</Link></Text>
        <Link href="/" style={styles.back}>← На главную</Link>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F8F8F3" },
  keyboard: { flex: 1 },
  content: { flexGrow: 1, justifyContent: "center", padding: 28, paddingBottom: 36 },
  brand: { color: "#315D48", letterSpacing: 5, fontSize: 13, fontWeight: "700", marginBottom: 34 },
  title: { color: "#20352C", fontFamily: "Georgia", fontSize: 32 },
  copy: { color: "#738178", fontSize: 15, marginTop: 10, marginBottom: 30 },
  label: { color: "#34483C", fontSize: 13, fontWeight: "600", marginBottom: 8, marginTop: 14 },
  input: { backgroundColor: "#FFFFFF", borderColor: "#E1E7DF", borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 15, fontSize: 15, color: "#20352C" },
  primary: { backgroundColor: "#315D48", borderRadius: 16, padding: 17, alignItems: "center", marginTop: 28 },
  disabled: { opacity: 0.6 },
  primaryText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  bottom: { color: "#738178", textAlign: "center", marginTop: 24 },
  link: { color: "#315D48", fontWeight: "700" },
  back: { color: "#738178", textAlign: "center", marginTop: 28 }
});