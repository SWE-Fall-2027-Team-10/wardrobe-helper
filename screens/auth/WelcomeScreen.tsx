import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../AuthContext';
import { useTheme } from '../../themes/ThemeContext';

export default function WelcomeScreen() {
  const { user, dismissWelcome } = useAuth();
  const theme = useTheme();

  useEffect(() => {
    const timeout = setTimeout(dismissWelcome, 3000);
    return () => clearTimeout(timeout);
  }, [dismissWelcome]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Text style={[styles.title, { color: theme.text }]}>
        Welcome {user?.first_name || 'to Wardrobe Helper'}!
      </Text>
      <Text style={[styles.subtitle, { color: theme.textMuted }]}>
        Getting your wardrobe ready...
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    fontSize: 30,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
  },
});
