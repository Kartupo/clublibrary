import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { interestList, studyYearLabel } from '../display';
import { colors, effects, fontSize, fontWeight, radii, spacing } from '../theme';
import Avatar from './Avatar';
import DotBand from './DotBand';
import { Bone, Skeleton } from './Skeleton';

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

// Placeholder card shown while a profile loads so layout does not jump on arrival. Its shapes
// pulse like the other skeletons (components/Skeleton).
export function ProfileCardSkeleton({
  label = 'Loading your profile',
  showStats = true,
}: {
  label?: string;
  showStats?: boolean;
}) {
  return (
    <Skeleton label={label}>
      <View style={styles.card}>
        <DotBand height={92} />
        <Bone width={AVATAR_SIZE} height={AVATAR_SIZE} radius={radii.pill} style={styles.avatar} />
        <Bone width="60%" height={28} style={styles.skeletonName} />
        <Bone width="45%" height={16} style={styles.skeletonDetails} />
        {showStats ? (
          <View style={styles.stats}>
            <Bone width={56} height={36} />
            <Bone width={56} height={36} />
            <Bone width={56} height={36} />
          </View>
        ) : null}
      </View>
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: spacing.lg,
    borderRadius: radii.card,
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
    fontSize: fontSize.title,
    fontWeight: fontWeight.heavy,
    letterSpacing: -0.6,
    color: colors.text,
  },
  details: { marginTop: spacing.xs, fontSize: fontSize.subtitle, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: fontSize.small,
    lineHeight: 20,
    fontWeight: fontWeight.semibold,
  },
  stats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.sm, marginTop: 20 },
  statValue: { fontSize: fontSize.heading, fontWeight: fontWeight.heavy, color: colors.text },
  statLabel: { fontSize: fontSize.small, color: colors.muted },
  skeletonName: { marginTop: spacing.md },
  skeletonDetails: { marginTop: spacing.sm },
});
