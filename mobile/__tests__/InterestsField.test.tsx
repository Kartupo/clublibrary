import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import InterestsField, { INTEREST_SUGGESTIONS, withInterests } from '../src/components/InterestsField';
import { colors, tagColors } from '../src/theme';

// InterestsField: interests as tags inside one field, with suggestions to tap (M-20, FR-21)

function Field({ initial = [], onChange = jest.fn(), ...props }: { initial?: string[]; onChange?: jest.Mock; error?: string; disabled?: boolean }) {
  const [interests, setInterests] = useState(initial);
  const [draft, setDraft] = useState('');
  return (
    <InterestsField
      interests={interests}
      onChange={(next) => {
        onChange(next);
        setInterests(next);
      }}
      draft={draft}
      onChangeDraft={setDraft}
      {...props}
    />
  );
}

const input = () => screen.getByLabelText('Add an interest');
const suggestions = () =>
  screen.queryAllByRole('button', { name: /^Add (?!interest$)/ }).map((button) => String(button.props.accessibilityLabel).slice(4));

describe('withInterests', () => {
  it('splits on commas, trims, and skips empty parts', () => {
    expect(withInterests(['AI'], ' chess ,, film ')).toEqual(['AI', 'chess', 'film']);
  });

  it('does not add one that is there already, in any case and with Turkish letters', () => {
    expect(withInterests(['AI', 'Müzik'], 'ai, MÜZİK, Film, film')).toEqual(['AI', 'Müzik', 'Film']);
  });
});

describe('InterestsField', () => {
  it('adds what was typed with Add, which waits until something is typed', async () => {
    const onChange = jest.fn();
    await render(<Field initial={['AI']} onChange={onChange} />);
    // Sand, like every button that cannot be pressed
    expect(screen.getByRole('button', { name: 'Add interest' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add interest' })).toHaveStyle({ backgroundColor: colors.sand });

    await fireEvent.changeText(input(), ' Rocketry ');
    expect(screen.getByRole('button', { name: 'Add interest' })).toHaveStyle({ backgroundColor: colors.successWash });
    await fireEvent.press(screen.getByRole('button', { name: 'Add interest' }));

    expect(onChange).toHaveBeenLastCalledWith(['AI', 'Rocketry']);
    expect(input()).toHaveDisplayValue('');
  });

  it('counts the one text they are saved as, with what is being typed', async () => {
    await render(<Field initial={['AI', 'chess']} />);
    // "AI, chess"
    expect(screen.getByText('9/500')).toBeOnTheScreen();

    await fireEvent.changeText(input(), 'film');
    expect(screen.getByText('15/500')).toBeOnTheScreen();
  });

  it('adds with the Done key, and with a comma while typing goes on', async () => {
    const onChange = jest.fn();
    await render(<Field onChange={onChange} />);

    await fireEvent.changeText(input(), 'Rocketry');
    await fireEvent(input(), 'submitEditing');
    expect(onChange).toHaveBeenLastCalledWith(['Rocketry']);

    await fireEvent.changeText(input(), 'Jazz, Vio');
    expect(onChange).toHaveBeenLastCalledWith(['Rocketry', 'Jazz']);
    expect(input()).toHaveDisplayValue('Vio');
  });

  it('removes only the tag whose x is pressed, and colours the tags by position', async () => {
    const onChange = jest.fn();
    const initial = ['AI', 'Chess', 'Film', 'Go', 'Jazz', 'CAD'];
    await render(<Field initial={initial} onChange={onChange} />);
    initial.forEach((item, index) =>
      expect(screen.getByText(item).parent).toHaveStyle({ borderColor: tagColors[index % tagColors.length] }),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Film' }));
    expect(onChange).toHaveBeenLastCalledWith(['AI', 'Chess', 'Go', 'Jazz', 'CAD']);
  });

  it('suggests six interests that are not chosen yet, and moves the next one up', async () => {
    const onChange = jest.fn();
    await render(<Field initial={['robotics']} onChange={onChange} />);
    expect(suggestions()).toEqual(INTEREST_SUGGESTIONS.slice(1, 7));

    await fireEvent.press(screen.getByRole('button', { name: 'Add Music' }));
    expect(onChange).toHaveBeenLastCalledWith(['robotics', 'Music']);
    expect(suggestions()).toEqual(INTEREST_SUGGESTIONS.slice(2, 8));
  });

  it('hides Suggestions once every one is taken', async () => {
    await render(<Field initial={INTEREST_SUGGESTIONS} />);
    expect(suggestions()).toEqual([]);
    expect(screen.queryByText('Suggestions')).toBeNull();
  });

  it('cannot be changed while saving', async () => {
    const onChange = jest.fn();
    await render(<Field initial={['AI']} onChange={onChange} disabled />);

    expect(screen.getByRole('button', { name: 'Remove AI' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add Music' })).toBeDisabled();
    expect(input()).toHaveProp('editable', false);
  });

  it('shows its error and reads it with the input', async () => {
    await render(<Field error="Use at most 500 characters" />);
    expect(screen.getByText('Use at most 500 characters')).toBeOnTheScreen();
    expect(input()).toHaveProp('accessibilityHint', 'Use at most 500 characters');
  });

  it('is 48 px to touch for tags, suggestions and Add (NFR-13)', async () => {
    await render(<Field initial={['AI']} />);
    const tag = screen.getByText('AI').parent!;
    for (const [target, box] of [
      [screen.getByRole('button', { name: 'Remove AI' }), tag],
      [screen.getByRole('button', { name: 'Add Music' }), null],
      [screen.getByRole('button', { name: 'Add interest' }), null],
    ] as const) {
      const { minHeight } = StyleSheet.flatten((box ?? target).props.style) as { minHeight: number };
      const { top, bottom } = target.props.hitSlop as { top: number; bottom: number };
      expect(minHeight + top + bottom).toBeGreaterThanOrEqual(48);
    }
  });
});
