import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import SelectField from '../src/components/SelectField';

// SelectField: a dropdown that opens the same centred card as the Date field, with one radio
// row per answer (the Type and Visible to fields of the event form)

const TYPES = [
  { value: 'social', label: 'Social' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'workshop', label: 'Workshop' },
] as const;

type TypeValue = (typeof TYPES)[number]['value'];

function TypeField({ initial = null, onChange = jest.fn() }: { initial?: TypeValue | null; onChange?: jest.Mock }) {
  const [value, setValue] = useState<TypeValue | null>(initial);
  return (
    <SelectField
      label="Type"
      choices={TYPES}
      value={value}
      placeholder="Choose a type"
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

describe('SelectField', () => {
  it('shows the placeholder and says nothing is chosen yet, with the list closed', async () => {
    await render(<TypeField />);

    const field = screen.getByRole('button', { name: 'Type: not chosen' });
    expect(field).toBeCollapsed();
    expect(screen.getByText('Choose a type')).toBeOnTheScreen();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('opens a list of the answers with the chosen one checked', async () => {
    await render(<TypeField initial="meeting" />);

    await fireEvent.press(screen.getByRole('button', { name: 'Type: Meeting' }));

    expect(screen.getByRole('header', { name: 'Type' })).toBeOnTheScreen();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'Meeting' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Social' })).not.toBeChecked();
  });

  it('takes the answer that is tapped and closes the list', async () => {
    const onChange = jest.fn();
    await render(<TypeField onChange={onChange} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Type: not chosen' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Workshop' }));

    expect(onChange).toHaveBeenCalledWith('workshop');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByRole('button', { name: 'Type: Workshop' })).toBeOnTheScreen();
  });

  it('closes on Cancel without changing the answer', async () => {
    const onChange = jest.fn();
    await render(<TypeField initial="social" onChange={onChange} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Type: Social' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByRole('button', { name: 'Type: Social' })).toBeOnTheScreen();
  });
});
