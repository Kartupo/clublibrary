import { StyleSheet, Text, View } from 'react-native';

import { interestList, studyYearLabel } from '../display';
import { colors, effects, fontSize, fontWeight, radii, spacing } from '../theme';
import Avatar from './Avatar';
import DotBand from './DotBand';
import { InterestChips } from './InterestChips';
import { Bone, Skeleton } from './Skeleton';
import { DecorativeIcon, type FeatherIconName } from './ui';

export type ProfilePerson = {
  name: string;
  department: string | null;
  study_year: number | null;
  interests: string | null;
  photo_url: string | null;
};

type Props = {
  person: ProfilePerson;
  // With an icon and a colour (#RRGGBB, as theme.ts writes them) a count gets a round badge
  // and a coloured number
  stats?: { value: number; label: string; icon?: FeatherIconName; color?: string }[];
};

const AVATAR_SIZE = 104;
const STAT_BADGE_SIZE = 30;

// The top card of a profile (own profile or another student's public profile), drawn
// like frontend/components/profile/profile-header.tsx: dotted band, avatar, name,
// department and year, interest tags and optional counts. Actions such as Edit profile
// live in the screen's header, not on the card.
export function ProfileHeaderCard({ person, stats }: Props) {
  const details = [person.department, studyYearLabel(person.study_year)].filter(Boolean).join(', ');

  return (
    <View style={styles.card}>
      <DotBand height={92} />
      <Avatar name={person.name} photoUrl={person.photo_url} size={AVATAR_SIZE} style={styles.avatar} />

      <Text style={styles.name} accessibilityRole="header">
        {person.name}
      </Text>
      {details ? <Text style={styles.details}>{details}</Text> : null}

      <InterestChips interests={interestList(person.interests)} label="Interests" style={styles.chips} />

      {stats && stats.length > 0 ? (
        <View style={styles.stats}>
          {stats.map(({ value, label, icon, color }) => {
            const badge = icon && color ? { icon, color } : null;
            return (
              <View
                key={label}
                style={badge ? styles.badgedStat : undefined}
                accessible
                accessibilityLabel={`${value} ${label}`}
              >
                {/* 12% of the colour behind the icon, as on ProfileClubCard's cover */}
                {badge ? (
                  <View style={[styles.statBadge, { backgroundColor: `${badge.color}1F` }]}>
                    <DecorativeIcon name={badge.icon} size={16} color={badge.color} />
                  </View>
                ) : null}
                <View>
                  <Text style={[styles.statValue, badge && { color: badge.color }]}>{value}</Text>
                  <Text style={styles.statLabel}>{label}</Text>
                </View>
              </View>
            );
          })}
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
            {[0, 1, 2].map((index) => (
              // Badge, number and label, about as tall as a real count
              <View key={index} style={styles.badgedStat}>
                <Bone width={STAT_BADGE_SIZE} height={STAT_BADGE_SIZE} radius={radii.pill} />
                <View style={styles.skeletonStatText}>
                  <Bone width={28} height={22} />
                  <Bone width={52} height={14} />
                </View>
              </View>
            ))}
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
  chips: { marginTop: 12 },
  // The counts spread across the card and wrap onto a second line on narrow screens
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: spacing.md,
    rowGap: 12,
    marginTop: 20,
  },
  badgedStat: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  statBadge: {
    width: STAT_BADGE_SIZE,
    height: STAT_BADGE_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: { fontSize: fontSize.heading, fontWeight: fontWeight.heavy, color: colors.text },
  statLabel: { fontSize: fontSize.small, color: colors.muted },
  skeletonName: { marginTop: spacing.md },
  skeletonDetails: { marginTop: spacing.sm },
  skeletonStatText: { gap: spacing.xs },
});
