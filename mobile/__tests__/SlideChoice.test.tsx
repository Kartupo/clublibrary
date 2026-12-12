import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import SlideChoice from '../src/components/SlideChoice';

// SlideChoice: two answers with a thumb that slides under the chosen one (Type in M-17)

const CHOICES = [
  { value: 'club', label: 'Clubs', icon: 'users' },
  { value: 'project_team', label: 'Project teams', icon: 'tool' },
] as const;
type Value = (typeof CHOICES)[number]['value'];

function Field({ initial = 'club', onChange = jest.fn(), disabled }: { initial?: Value; onChange?: jest.Mock; disabled?: boolean }) {
  const [value, setValue] = useState<Value>(initial);
  return (
    <SlideChoice
      label="Type"
      choices={CHOICES}
      value={value}
      disabled={disabled}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

const answers = () => screen.getByRole('radio', { name: 'Clubs' }).parent!;

// One finger moving by dx and dy, as the responder system reports it: a first small move decides
// who gets the gesture, and the rest of the way moves the thumb. Returns whether the slider took it.
async function drag(dx: number, dy = 0) {
  let previous = { x: 0, y: 0, time: 1 };
  const touch = (x: number, y: number) => {
    const time = previous.time + 1;
    const track = {
      touchActive: true,
      startPageX: 0, startPageY: 0, startTimeStamp: 1,
      previousPageX: previous.x, previousPageY: previous.y, previousTimeStamp: previous.time,
      currentPageX: x, currentPageY: y, currentTimeStamp: time,
    };
    previous = { x, y, time };
    return {
      nativeEvent: { pageX: x, pageY: y, touches: [{ pageX: x, pageY: y }], changedTouches: [] },
      touchHistory: { indexOfSingleActiveTouch: 0, mostRecentTimeStamp: time, numberActiveTouches: 1, touchBank: [track] },
    };
  };
  const handlers = () => (answers() as unknown as { props: Record<string, (event: unknown) => unknown> }).props;
  let taken = false;
  await act(async () => {
    handlers().onStartShouldSetResponderCapture(touch(0, 0));
    const first = touch(dx / 10, dy / 10);
    taken = Boolean(handlers().onMoveShouldSetResponderCapture(first));
    if (!taken) return;
    handlers().onResponderGrant(first);
    handlers().onResponderMove(touch(dx / 2, dy / 2));
    const last = touch(dx, dy);
    handlers().onResponderMove(last);
    handlers().onResponderRelease(last);
  });
  return taken;
}

async function renderField(props: Parameters<typeof Field>[0] = {}) {
  await render(<Field {...props} />);
  // 150 px per answer
  await fireEvent.layout(answers(), { width: 300, height: 44 });
}

describe('SlideChoice', () => {
  it('is a group of radio buttons with the chosen one checked, each named once', async () => {
    await renderField({ initial: 'project_team' });

    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByRole('radio', { name: 'Project teams' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Clubs' })).not.toBeChecked();
    // The white copy of the text that fades in over the thumb is not read a second time
    expect(screen.getAllByText('Clubs')).toHaveLength(1);
  });

  it('changes when the other answer is tapped', async () => {
    const onChange = jest.fn();
    await renderField({ onChange });

    await fireEvent.press(screen.getByRole('radio', { name: 'Project teams' }));

    expect(onChange).toHaveBeenCalledWith('project_team');
    expect(screen.getByRole('radio', { name: 'Project teams' })).toBeChecked();
  });

  it('changes when the thumb is dragged more than halfway, in both directions', async () => {
    const onChange = jest.fn();
    await renderField({ onChange });

    await expect(drag(100)).resolves.toBe(true);
    expect(onChange).toHaveBeenLastCalledWith('project_team');

    await drag(-100);
    expect(onChange).toHaveBeenLastCalledWith('club');
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('goes back when dragged less than halfway or past the end', async () => {
    const onChange = jest.fn();
    await renderField({ onChange });

    await expect(drag(70)).resolves.toBe(true);
    await drag(-200);

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Clubs' })).toBeChecked();
  });

  it('leaves up and down movements to the page', async () => {
    await renderField();
    await expect(drag(20, 80)).resolves.toBe(false);
  });

  it('can be neither tapped nor dragged while disabled', async () => {
    const onChange = jest.fn();
    await renderField({ onChange, disabled: true });

    await fireEvent.press(screen.getByRole('radio', { name: 'Project teams' }));
    await expect(drag(100)).resolves.toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is at least 48 px tall to touch (NFR-13)', async () => {
    await renderField();
    const answer = screen.getByRole('radio', { name: 'Clubs' });
    const { minHeight } = StyleSheet.flatten(answer.props.style) as { minHeight: number };
    const { top, bottom } = answer.props.hitSlop as { top: number; bottom: number };
    expect(minHeight + top + bottom).toBeGreaterThanOrEqual(48);
  });
});
