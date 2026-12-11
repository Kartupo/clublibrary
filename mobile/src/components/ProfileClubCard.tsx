import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ClubCard, MembershipRole } from '../api/users';
import { CATEGORY, KIND, ROLE, yearOf } from '../display';
import { colors, effects, fontSize, fontWeight, radii } from '../theme';
import { ClubBadge } from './ClubBadge';
import DotBand from './DotBand';

type Props = {
  club: ClubCard;
  // Left out when the owner shows their clubs without roles (T-05): then there is no role chip
  role?: MembershipRole;
  joinedAt?: string | null;
  onOpenClub?: (clubId: number) => void;
};

// One club on a profile (M-19, FR-48): cover (logo or dotted band), badge, name, kind and
// category, matching frontend/components/profile/club-card.tsx. The role chip sits on the
// cover only when the role may be shown.
export function ProfileClubCard({ club, role, joinedAt, onOpenClub }: Props) {
  const [brokenLogo, setBrokenLogo] = useState<string | null>(null);
  const since = yearOf(joinedAt);
  const category = CATEGORY[club.category] ?? CATEGORY.other;
  const roleInfo = role ? ROLE[role] : undefined;
  const meta = `${KIND[club.kind]}, ${category.label}${since ? `, since ${since}` : ''}`;

  return (
    <Pressable
      accessibilityRole={onOpenClub ? 'button' : undefined}
      accessibilityLabel={onOpenClub ? (roleInfo ? `${club.name}, ${roleInfo.label}` : club.name) : undefined}
      disabled={!onOpenClub}
      onPress={() => onOpenClub?.(club.id)}
      style={({ pressed }) => [styles.clubCard, pressed && onOpenClub && styles.pressed]}
    >
      <View style={[styles.clubBanner, { backgroundColor: `${category.color}1F` }]}>
        {club.logo_url && club.logo_url !== brokenLogo ? (
          <Image
            source={{ uri: club.logo_url }}
            style={styles.clubBannerImage}
            resizeMode="cover"
            onError={() => setBrokenLogo(club.logo_url)}
            accessible={false}
            aria-hidden
          />
        ) : (
          <DotBand height={104} color={category.color} />
        )}
        {roleInfo ? (
          <Text style={[styles.roleBadge, { backgroundColor: roleInfo.color }]}>{roleInfo.label}</Text>
        ) : null}
      </View>

      <ClubBadge club={club} size={44} style={styles.clubCardBadge} />

      <View style={styles.clubCardBody}>
        <Text style={styles.clubName}>{club.name}</Text>
        <Text style={styles.clubMeta}>{meta}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  clubCard: {
    overflow: 'hidden',
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    boxShadow: effects.cardShadow,
  },
  clubBanner: { height: 104, position: 'relative' },
  clubBannerImage: { width: '100%', height: '100%' },
  roleBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.chip,
    overflow: 'hidden',
    color: colors.onPrimary,
    fontSize: fontSize.caption,
    fontWeight: fontWeight.bold,
  },
  clubCardBadge: {
    marginTop: -22,
    marginLeft: 16,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  clubCardBody: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  clubName: { fontSize: fontSize.lead, fontWeight: fontWeight.heavy, letterSpacing: -0.3, color: colors.text },
  clubMeta: { marginTop: 2, fontSize: fontSize.small, color: colors.muted },
  pressed: { opacity: 0.78 },
});
