// Design tokens from docs/StyleGuide.md (palette taken from the team's tattoo artwork)
export const colors = {
  primary: '#1F5F5B',
  // Darkened from #B4552D for contrast (docs/design/StyleGuide.md §6), same as the web
  accent: '#AD512B',
  sea: '#3A93A8',
  sand: '#E3C9A0',
  background: '#F5F3EF',
  surface: '#FFFFFF',
  text: '#3B2F26',
  muted: '#7A6B5E',
  border: '#E3C9A0',
  onPrimary: '#FFFFFF',
  error: '#B3261E',
  success: '#1F5F5B',
  // Lighter sand shades the web interface uses for card outlines, chips and highlights
  hairline: '#E7DCC8',
  wash: '#EFE8DC',
};

// Category colours used as text, dots and chip fills. Darker than the logo's shades so each one
// reaches 4.5:1 on white and on `background`, also with white text on top (NFR-13).
export const categoryColors = {
  tech: '#236B8E',
  sports: '#1F6E52',
  // Not the accent colour itself: accent is never a text colour (StyleGuide §1)
  arts: '#9A4524',
  career: '#7D6029',
  other: '#1F5F5B',
};

// Discover's three sections each have their own colour: Clubs teal, Events terracotta, Posts
// blue. The chosen tab fills with a gradient from `from` to `to`; white text reaches 4.5:1 on
// both ends (5.9:1 and 7.4:1, 6.5:1 and 5.3:1, 4.8:1 and 5.9:1). `glow` is its coloured shadow.
export const sectionColors = {
  clubs: { from: '#236B8E', to: '#1F5F5B', glow: 'rgba(31, 95, 91, 0.35)' },
  events: { from: '#9A4524', to: '#AD512B', glow: 'rgba(173, 81, 43, 0.35)' },
  posts: { from: '#2A7C97', to: '#236B8E', glow: 'rgba(35, 107, 142, 0.35)' },
} as const;

// Decoration taken from the web interface: avatar gradient (frontend/components/avatar.tsx),
// dotted band (.dot-band in frontend/app/globals.css) and card shadows (frontend/components/profile)
export const effects = {
  avatarGradient: 'linear-gradient(135deg, #2F7FA3, #1F5F5B)',
  dotColor: '#2F7FA3',
  cardShadow: '0px 1px 2px rgba(59, 47, 38, 0.06), 0px 6px 18px rgba(59, 47, 38, 0.06)',
  raisedShadow: '0px 6px 18px rgba(59, 47, 38, 0.12)',
};

// The screens before login: a deep teal scene with light-on-glass forms, as on the web
// (frontend/app/globals.css, "Hero scene" and .auth-card)
export const scene = {
  background: '#0F2A28',
  // Card glass, darker than on the web's wide screens so white text stays 4.5:1 over the bright parts of the circle
  glass: 'rgba(15, 42, 40, 0.66)',
  // Android draws no blur, so its card is a little more opaque
  glassOpaque: 'rgba(15, 42, 40, 0.8)',
  // Reduce Transparency: no see-through card at all
  glassSolid: '#173B38',
  edge: 'rgba(255, 255, 255, 0.25)',
  text: '#FFFFFF',
  textMuted: 'rgba(255, 255, 255, 0.78)',
  inputBackground: 'rgba(255, 255, 255, 0.1)',
  inputBorder: 'rgba(255, 255, 255, 0.28)',
  placeholder: 'rgba(255, 255, 255, 0.5)',
  // Light red and green that read well on the dark glass
  error: '#FFD9D2',
  success: '#A8E3D0',
  logoWord: '#F5F3EF',
};

export const radius = 10;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

export const fontSize = { caption: 12, body: 16, subtitle: 15, title: 26, heading: 20 };

// sm: inside buttons, md: tab bar, lg: empty and "coming soon" tiles
export const iconSize = { sm: 18, md: 24, lg: 32 };

// Screens stop growing at this width on tablets so text lines stay readable
export const contentMaxWidth = 640;
