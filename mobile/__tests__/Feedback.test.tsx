import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { EmptyState, StateView } from '../src/components/Feedback';
import { ClubPageSkeleton } from '../src/components/Skeleton';
import type { RemoteState } from '../src/hooks/useRemoteData';
import { colors } from '../src/theme';

// StateView draws the loading, failed and not-found states of a screen. With a `skeleton` it
// shows the shapes of the content while loading (one busy element, components/Skeleton); without
// one it keeps the spinner. The busy label is the same either way.

const LOADING = 'Loading the club';
const MISSING = 'This club does not exist.';
const LOADING_STATE: RemoteState<unknown> = { status: 'loading' };

// React Native's ActivityIndicator (the spinner), as the Jest preset draws it
const spinnersIn = (element: TestInstance) => element.queryAll((node) => node.type === 'ActivityIndicator');

// The shapes of a skeleton (Bone): views filled with the wash colour
const shapesIn = (element: TestInstance) =>
  element.queryAll((node) => node.type === 'View' && StyleSheet.flatten(node.props.style)?.backgroundColor === colors.wash);

describe('EmptyState', () => {
  it('shows an icon in a soft circle, a title, a line of help and one action', async () => {
    const onAction = jest.fn();
    await render(
      <EmptyState icon="users" title="No clubs yet" message="Join or follow clubs to see them here." actionLabel="Discover clubs" onAction={onAction} />,
    );

    expect(screen.getByRole('header', { name: 'No clubs yet' })).toBeOnTheScreen();
    expect(screen.getByText('Join or follow clubs to see them here.')).toBeOnTheScreen();
    const [circle] = shapesIn(screen.container);
    expect(circle).toHaveStyle({ width: 52, height: 52 });
    // The icon is decoration: the title says the same
    expect(circle.queryAll((node) => node.type === 'Text' && node.props['aria-hidden'] === true)).toHaveLength(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Discover clubs' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('can be only a title', async () => {
    await render(<EmptyState icon="eye-off" title="This user keeps their clubs private" />);

    expect(screen.getAllByText(/./)).toHaveLength(1);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('StateView while loading', () => {
  it('shows the skeleton instead of a spinner, as one busy element named by the loading label', async () => {
    await render(<StateView state={LOADING_STATE} onRetry={jest.fn()} loadingLabel={LOADING} skeleton={<ClubPageSkeleton />} />);

    expect(screen.getAllByLabelText(LOADING)).toHaveLength(1);
    const loading = screen.getByLabelText(LOADING);
    expect(loading).toBeBusy();
    // The shapes of the club page are inside the busy element...
    expect(shapesIn(loading).length).toBeGreaterThan(0);
    expect(shapesIn(screen.container)).toHaveLength(shapesIn(loading).length);
    // ...and no spinner is drawn
    expect(spinnersIn(screen.container)).toHaveLength(0);
  });

  it('keeps the spinner, with the same busy label, when no skeleton is given', async () => {
    await render(<StateView state={LOADING_STATE} onRetry={jest.fn()} loadingLabel={LOADING} />);

    const loading = screen.getByLabelText(LOADING);
    expect(loading).toBeBusy();
    expect(spinnersIn(loading)).toHaveLength(1);
    expect(shapesIn(screen.container)).toHaveLength(0);
  });
});

describe('StateView with a skeleton, once loading has ended', () => {
  it('shows the error and a Try again button, not the skeleton, when loading failed', async () => {
    const onRetry = jest.fn();
    await render(
      <StateView
        state={{ status: 'error', reason: 'failed', message: 'Could not reach the server. Check your connection.' }}
        onRetry={onRetry}
        loadingLabel={LOADING}
        missingText={MISSING}
        skeleton={<ClubPageSkeleton />}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the server. Check your connection.');
    expect(screen.queryByLabelText(LOADING)).toBeNull();
    expect(shapesIn(screen.container)).toHaveLength(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows the missing text, not the skeleton, when the club does not exist', async () => {
    await render(
      <StateView
        state={{ status: 'error', reason: 'not_found', message: 'Club not found' }}
        onRetry={jest.fn()}
        loadingLabel={LOADING}
        missingText={MISSING}
        skeleton={<ClubPageSkeleton />}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(MISSING);
    // A club that does not exist will not appear by trying again
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByLabelText(LOADING)).toBeNull();
    expect(shapesIn(screen.container)).toHaveLength(0);
  });

  it('draws nothing once the data is ready', async () => {
    await render(
      <StateView
        state={{ status: 'ready', data: { id: 3, name: 'Robotics Club' } }}
        onRetry={jest.fn()}
        loadingLabel={LOADING}
        skeleton={<ClubPageSkeleton />}
      />,
    );

    expect(screen.toJSON()).toBeNull();
  });
});
