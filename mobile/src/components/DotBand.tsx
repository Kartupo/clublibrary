import { StyleSheet, View } from 'react-native';

import { effects } from '../theme';

type Props = {
  height: number;
  color?: string;
};

// The dotted band at the top of profile and club cards on the web
// (.dot-band in frontend/app/globals.css). Decoration only.
export default function DotBand({ height, color = effects.dotColor }: Props) {
  return (
    <View
      accessible={false}
      aria-hidden
      style={[styles.band, { height, backgroundImage: `radial-gradient(${color} 1.6px, transparent 2px)` }]}
    />
  );
}

const styles = StyleSheet.create({
  band: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundSize: '12px 12px',
    opacity: 0.5,
    pointerEvents: 'none',
  },
});
