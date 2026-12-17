import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ClubCard, MembershipRole } from '../api/users';
import { CATEGORY, KIND, ROLE } from '../display';
import { colors, fontSize, fontWeight, radii } from '../theme';
import { Badge, RoleBadge } from './Badges';
import { ClubBadge } from './ClubBadge';
import { DecorativeIcon } from './ui';

type Props = {
  club: ClubCard;
  // Left out for a followed club, and when the owner of a profile hides their roles (T-05)
  role?: MembershipRole;
  // A join request the club has not answered yet
  pending?: boolean;
  onPress?: () => void;
};

const PENDING_NOTE = 'Waiting for the club to answer';

// One club in a list: the Clubs tab and the clubs on a profile (M-13, M-19, FR-48). The role is
// under the name, which so gets the full width.
export default function ClubRow({ club, role, pending = false, onPress }: Props) {
  const category = (CATEGORY[club.category] ?? CATEGORY.other).label;
  const content = (
    <>
      <ClubBadge club={club} size={44} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={2}>
          {club.name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {KIND[club.kind]} · {category}
        </Text>
        {pending ? <Text style={styles.meta}>{PENDING_NOTE}</Text> : null}
        {role || pending ? (
          <View style={styles.badge}>{role ? <RoleBadge role={role} /> : <Badge label="Pending" tone="accent" />}</View>
        ) : null}
      </View>
      {onPress ? <DecorativeIcon name="chevron-right" color={colors.muted} /> : null}
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[club.name, KIND[club.kind], category, role && ROLE[role].label, pending && PENDING_NOTE].filter(Boolean).join(', ')}
      accessibilityHint="Opens the club page"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    padding: 12,
    borderRadius: radii.row,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  text: { flex: 1, gap: 2 },
  name: { fontSize: fontSize.body, fontWeight: fontWeight.bold, color: colors.text },
  meta: { fontSize: fontSize.label, color: colors.muted },
  badge: { marginTop: 4 },
  // Pressed rows turn the page colour, where grey text still reaches 4.5:1 (NFR-13); on wash it fell to 4.2:1
  pressed: { backgroundColor: colors.background },
});
