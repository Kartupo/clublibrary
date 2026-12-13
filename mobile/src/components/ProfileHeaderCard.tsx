import { Pressable, StyleSheet, Text, View } from 'react-native';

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

type Stat = {
  value: number;
  label: string;
  icon: FeatherIconName;
  // #RRGGBB, as theme.ts writes them
  color: string;
  // Goes to the list with them; left out when there is none, and the tile is then grey
  onPress?: () => void;
};

type Props = {
  person: ProfilePerson;
  // Only on your own profile
  stats?: Stat[];
};

const AVATAR_SIZE = 104;

// The top card of a profile (own profile or another student's public profile), drawn
// like frontend/components/profile/profile-header.tsx: dotted band, avatar, name,
// department and year, interest tags and optional counts, each a tile that goes to its list.
// Actions such as Edit profile live in the screen's header, not on the card.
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
          {stats.map((stat) => (
            <StatTile key={stat.label} {...stat} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function StatTile({ value, label, icon, color, onPress }: Stat) {
  const content = (
    <>
      <View style={styles.statNumber}>
        <DecorativeIcon name={icon} size={15} color={onPress ? color : colors.muted} />
        <Text style={[styles.statValue, onPress && { color }]}>{value}</Text>
      </View>
      <Text style={styles.statLabel} maxFontSizeMultiplier={1.3} numberOfLines={1}>
        {label}
      </Text>
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${value} ${label}`}
      accessibilityHint="Goes to the list below"
      onPress={onPress}
      // 8% of its colour: text in that colour and in the dark text colour stays above 4.5:1
      style={({ pressed }) => [styles.stat, { backgroundColor: `${color}14` }, pressed && styles.statPressed]}
    >
      {content}
    </Pressable>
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
              // As tall as a real count
              <Bone key={index} height={62} radius={radii.control} style={styles.statBone} />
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
    padding: spacing.md,
    // The avatar lies half on the dotted band
    paddingTop: 40,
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
  // A little over the card's padding, so three tiles fit side by side on a small phone
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: 20, marginHorizontal: -spacing.xs },
  stat: {
    flex: 1,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 6,
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.control,
    backgroundColor: colors.background,
  },
  statPressed: { opacity: 0.7 },
  statNumber: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statValue: { fontSize: fontSize.heading, fontWeight: fontWeight.heavy, color: colors.text },
  statLabel: { fontSize: fontSize.small, color: colors.text },
  statBone: { flex: 1 },
  skeletonName: { marginTop: spacing.md },
  skeletonDetails: { marginTop: spacing.sm },
});
