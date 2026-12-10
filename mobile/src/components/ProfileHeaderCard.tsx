import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { interestList, studyYearLabel } from '../display';
import { colors, effects, spacing } from '../theme';
import Avatar from './Avatar';
import DotBand from './DotBand';

export type ProfilePerson = {
  name: string;
  department: string | null;
  study_year: number | null;
  interests: string | null;
  photo_url: string | null;
};

type Props = {
  person: ProfilePerson;
  action?: ReactNode;
  stats?: { value: number; label: string }[];
};

const AVATAR_SIZE = 104;

// The top card of a profile (own profile or another student's public profile), drawn
// like frontend/components/profile/profile-header.tsx: dotted band, avatar, name,
// department and year, interest chips, optional action button, and optional counts.
export function ProfileHeaderCard({ person, action, stats }: Props) {
  const details = [person.department, studyYearLabel(person.study_year)].filter(Boolean).join(', ');
  const interests = interestList(person.interests);

  return (
    <View style={styles.card}>
      <DotBand height={92} />
      <View style={styles.topRow}>
        <Avatar name={person.name} photoUrl={person.photo_url} size={AVATAR_SIZE} style={styles.avatar} />
        {action ? <View style={styles.actionWrap}>{action}</View> : null}
      </View>

      <Text style={styles.name} accessibilityRole="header">
        {person.name}
      </Text>
      {details ? <Text style={styles.details}>{details}</Text> : null}

      {interests.length > 0 ? (
        <View style={styles.chips} accessible accessibilityLabel={`Interests: ${interests.join(', ')}`}>
          {interests.map((item, index) => (
            <Text key={`${index}-${item}`} style={styles.chip}>
              {item}
            </Text>
          ))}
        </View>
      ) : null}

      {stats && stats.length > 0 ? (
        <View style={styles.stats}>
          {stats.map((stat) => (
            <View key={stat.label} accessible accessibilityLabel={`${stat.value} ${stat.label}`}>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// Placeholder card shown while a profile loads so layout does not jump on arrival
export function ProfileCardSkeleton({
  label = 'Loading your profile',
  showStats = true,
}: {
  label?: string;
  showStats?: boolean;
}) {
  return (
    <View style={styles.card} accessible accessibilityLabel={label} accessibilityState={{ busy: true }}>
      <DotBand height={92} />
      <View style={[styles.avatar, styles.skeletonAvatar]} />
      <View style={[styles.skeletonLine, styles.skeletonName]} />
      <View style={[styles.skeletonLine, styles.skeletonDetails]} />
      {showStats ? (
        <View style={styles.stats}>
          <View style={[styles.skeletonLine, styles.skeletonStat]} />
          <View style={[styles.skeletonLine, styles.skeletonStat]} />
          <View style={[styles.skeletonLine, styles.skeletonStat]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: spacing.lg,
    borderRadius: 18,
    backgroundColor: colors.surface,
    boxShadow: effects.cardShadow,
  },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  actionWrap: { marginBottom: spacing.xs },
  avatar: {
    borderWidth: 5,
    borderColor: colors.surface,
    boxShadow: effects.raisedShadow,
  },
  name: {
    marginTop: spacing.md,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: colors.text,
  },
  details: { marginTop: spacing.xs, fontSize: 15, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '600',
  },
  stats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.sm, marginTop: 20 },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 13, color: colors.muted },
  skeletonAvatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: colors.wash,
  },
  skeletonLine: { borderRadius: 6, backgroundColor: colors.wash },
  skeletonName: { width: '60%', height: 28, marginTop: spacing.md },
  skeletonDetails: { width: '45%', height: 16, marginTop: spacing.sm },
  skeletonStat: { width: 56, height: 36 },
});
