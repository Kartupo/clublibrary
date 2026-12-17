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
  // The track of a switch that is off: 3:1 on white, so it can be told from the card (NFR-13)
  switchOff: '#A3927F',
  // Pale boxes behind a success or error message, with a slightly darker edge
  successWash: '#EEF5F3',
  successEdge: '#BFD9D4',
  errorWash: '#FBEDEB',
  errorEdge: '#EFC7C2',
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

// Interest tags take these in turn by position (blue, terracotta, green, gold, teal). Only the
// tag's border and dot are coloured; its text stays `colors.text`.
export const tagColors = [
  categoryColors.tech,
  categoryColors.arts,
  categoryColors.sports,
  categoryColors.career,
  categoryColors.other,
] as const;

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
  // The soft light circle in the corner of the tab headers
  glow: '#2A5552',
  // Labels on the welcome scene's posters: the logo's own (lighter) shades, like the
  // terracotta of the scene's circle, since they sit on dark glass rather than on paper
  stickerTech: '#2F7FA3',
  stickerArts: '#B4552D',
  stickerCareer: '#8A6A2F',
};

// Corner radius, the same scale as the web interface (StyleGuide §3). Circles and capsules
// use `pill`, so they stay round whatever their size.
export const radii = {
  chip: 8, // badges, chips, small labels
  md: 10, // text fields, primary buttons, message boxes
  control: 12, // outline buttons, photos inside a card, small tiles
  row: 14, // list rows and grouped lists
  card: 18, // cards and dialogs
  large: 24, // big tiles, logos and the upper corners of a sheet
  pill: 999,
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

// Type scale (StyleGuide §2). Nothing a person must read is smaller than `caption`.
export const fontSize = {
  caption: 12, // timestamps, counters, hints, chips
  small: 13, // secondary lines under a name
  label: 14, // field labels, small buttons
  subtitle: 15, // descriptions, button text, list text
  body: 16, // default text and input values
  lead: 18, // section and card titles, dialog titles
  heading: 20, // names on cards, numbers in stats
  headline: 24, // screen titles, compact tab header
  title: 26, // the name on a profile
  display: 30, // the tab header title
};

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  heavy: '800',
} as const;

// sm: inside buttons, md: tab bar, lg: empty and "coming soon" tiles
export const iconSize = { sm: 18, md: 24, lg: 32 };

// Motion. Everything here is switched off when the system's Reduce Motion is on.
export const motion = {
  // Buttons and tappable cards shrink a little while pressed
  pressScale: 0.97,
  // How long a touch must stay before it counts as a press (a scroll takes it otherwise)
  pressDelayMs: 80,
  // Content fades in when it replaces a skeleton
  fadeInMs: 200,
  // The thumb of a two-way slider moves to the other answer
  slideMs: 220,
  // One way of a skeleton's pulse (full to half opacity)
  pulseMs: 1000,
  pulseLowOpacity: 0.5,
};

// Screens stop growing at this width on tablets so text lines stay readable
export const contentMaxWidth = 640;
