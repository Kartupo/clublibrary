import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getHealth, USE_MOCK } from '../api/client';
import { colors, fontSize, radii, scene } from '../theme';

type Status = 'checking' | 'online' | 'offline' | 'mock';

// Calls the backend health check once and shows whether the API is reachable.
// tone "dark" is for the dark scene before login.
export default function ApiStatus({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const [status, setStatus] = useState<Status>(USE_MOCK ? 'mock' : 'checking');

  useEffect(() => {
    if (USE_MOCK) return;
    getHealth()
      .then((health) => setStatus(health.status === 'ok' ? 'online' : 'offline'))
      .catch(() => setStatus('offline'));
  }, []);

  const dark = tone === 'dark';
  const label = {
    checking: 'Checking API…',
    online: 'API: online',
    offline: 'API: offline',
    mock: 'API: mock mode',
  }[status];
  const dotColor =
    status === 'online'
      ? dark
        ? scene.success
        : colors.success
      : status === 'offline'
        ? dark
          ? scene.error
          : colors.error
        : dark
          ? scene.placeholder
          : colors.muted;

  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <Text style={[styles.text, dark && styles.textDark]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  dot: { width: 8, height: 8, borderRadius: radii.pill, marginRight: 8 },
  text: { fontSize: fontSize.small, color: colors.muted },
  textDark: { color: scene.textMuted },
});
