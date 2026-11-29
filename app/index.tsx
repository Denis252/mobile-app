import { Link, router } from "expo-router";
import { useEffect } from "react";
import { getSavedToken } from "../src/lib/auth";
import { SafeAreaView } from "react-native-safe-area-context";
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function HomeScreen() {
  useEffect(() => {
    let active = true;
    getSavedToken().then((token) => {
      if (active && token) router.replace("/dashboard");
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  return (
    <SafeAreaView style={styles.page} edges={["top", "bottom"]}>
      <View style={styles.content}>
        <View style={styles.mark}><Text style={styles.markText}>П</Text></View>
        <Text style={styles.brand}>П У Т Ь</Text>
        <View style={styles.hero}>
          <Text style={styles.title}>Маленькие шаги.</Text>
          <Text style={styles.titleAccent}>Большие изменения.</Text>
          <Text style={styles.copy}>Пространство для осознанных привычек, питания и заботы о себе.</Text>
        </View>
        <View style={styles.card}>
          <View style={styles.cardMark} />
          <Text style={styles.cardTitle}>Ваш путь начинается здесь</Text>
          <Text style={styles.cardCopy}>Создайте личный профиль, чтобы постепенно отслеживать привычки, питание и прогресс.</Text>
          <Link href="/register" asChild><Pressable style={styles.primary}><Text style={styles.primaryText}>Создать аккаунт</Text></Pressable></Link>
          <Link href="/login" asChild><Pressable style={styles.secondary}><Text style={styles.secondaryText}>У меня уже есть аккаунт</Text></Pressable></Link>
        </View>
        <Text style={styles.footer}>Один день за раз</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F8F8F3" },
  content: { flex: 1, justifyContent: "center", paddingHorizontal: 28, paddingVertical: 24 },
  mark: { width: 54, height: 54, borderRadius: 18, backgroundColor: "#315D48", alignItems: "center", justifyContent: "center" },
  markText: { color: "#FFFFFF", fontSize: 29, fontWeight: "600" },
  brand: { color: "#315D48", letterSpacing: 5, fontSize: 13, fontWeight: "700", marginTop: 16 },
  hero: { marginTop: 38 },
  title: { color: "#20352C", fontSize: 34, lineHeight: 42, fontFamily: "Georgia" },
  titleAccent: { color: "#315D48", fontSize: 34, lineHeight: 42, fontFamily: "Georgia" },
  copy: { color: "#738178", fontSize: 15, lineHeight: 24, marginTop: 18, maxWidth: 330 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 22, padding: 22, marginTop: 30, borderWidth: 1, borderColor: "#E4E9E1" },
  cardMark: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#91A88F", marginBottom: 15 },
  cardTitle: { color: "#20352C", fontSize: 19, fontFamily: "Georgia" },
  cardCopy: { color: "#738178", fontSize: 14, lineHeight: 22, marginTop: 10 },
  primary: { backgroundColor: "#315D48", borderRadius: 14, padding: 15, alignItems: "center", marginTop: 20 },
  primaryText: { color: "#FFFFFF", fontWeight: "700" },
  secondary: { borderRadius: 14, padding: 14, alignItems: "center", marginTop: 7 },
  secondaryText: { color: "#315D48", fontWeight: "700" },
  footer: { color: "#9AA69C", fontSize: 12, letterSpacing: 1.2, textAlign: "center", marginTop: 24 }
});