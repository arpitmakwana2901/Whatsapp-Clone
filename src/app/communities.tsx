import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { logUserActivity } from '@/utils/activityLogger';

export default function CommunitiesScreen() {
  useEffect(() => {
    logUserActivity('NAV', 'User opened Communities tab');
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Communities</Text>
      <Text style={styles.subtitle}>
        Bring groups together in one place.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    padding: 20,
    paddingTop: 28,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#111B21',
  },
  subtitle: {
    marginTop: 12,
    fontSize: 15,
    color: '#667781',
  },
});
