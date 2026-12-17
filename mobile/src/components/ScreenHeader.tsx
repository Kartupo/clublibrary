import type { ReactNode } from 'react';

import TabHeader from './TabHeader';

type Props = {
  title: string;
  onBack?: () => void;
  // "close" for forms that discard their changes (wireframes M-08, M-12, M-17)
  backIcon?: 'arrow-left' | 'x';
  backLabel?: string;
  // While a form is saving, leaving is not offered (the request would go on unseen)
  backDisabled?: boolean;
  // An action at the right end, e.g. a Save button (use the sand Button: it shows on the teal)
  right?: ReactNode;
};

// The top of a screen opened over the tabs (a post, an event, the forms). It is the same teal
// band as the tabs and the club page (components/TabHeader), with Back or Close on the left.
export default function ScreenHeader({ title, onBack, backIcon = 'arrow-left', backLabel, backDisabled = false, right }: Props) {
  return (
    <TabHeader
      title={title}
      onBack={onBack}
      backIcon={backIcon}
      backLabel={backLabel ?? (backIcon === 'x' ? 'Close' : 'Back')}
      backDisabled={backDisabled}
      right={right}
    />
  );
}
