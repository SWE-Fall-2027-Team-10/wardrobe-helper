import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../AuthContext";
import { useTheme } from "../../themes/ThemeContext";

export default function WelcomeScreen() {
  const { user, dismissWelcome } = useAuth();
  const theme = useTheme();

  useEffect(() => {
    const timer = setTimeout(dismissWelcome, 3000);
    return () => clearTimeout(timer);
  }, [dismissWelcome]);

  const firstName = user?.first_name?.trim() || "there";

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: theme.text }]}>
          Welcome {firstName}!
        </Text>
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>
          Getting your wardrobe ready...
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: {
    fontSize: 30,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 16,
    marginTop: 12,
    textAlign: "center",
  },
});
