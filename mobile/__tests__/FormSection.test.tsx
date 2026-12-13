import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import FormSection from '../src/components/FormSection';
import { TextField } from '../src/components/ui';
import { colors, fontSize, spacing } from '../src/theme';

// One topic of a form: a title over a white card with its fields, the same on every form

// The white card around the field
function card() {
  const [found] = screen.container.queryAll(
    (node) => node.type === 'View' && StyleSheet.flatten(node.props.style)?.backgroundColor === colors.surface && Boolean(StyleSheet.flatten(node.props.style)?.boxShadow),
  );
  return found;
}

describe('FormSection', () => {
  it('puts the fields in a white card under a title that screen readers can jump to', async () => {
    await render(
      <FormSection title="Photos and videos" note="2/10">
        <TextField label="Text" />
      </FormSection>,
    );

    expect(screen.getByRole('header', { name: 'Photos and videos' })).toHaveStyle({ fontSize: fontSize.lead });
    expect(screen.getByText('2/10')).toBeOnTheScreen();
    expect(card()).toHaveStyle({ padding: spacing.md });
    expect(card().queryAll((node) => node === screen.getByLabelText('Text'))).toHaveLength(1);
  });

  it('draws only the card without a title', async () => {
    await render(
      <FormSection>
        <TextField label="Text" />
      </FormSection>,
    );

    expect(screen.queryByRole('header')).toBeNull();
    expect(card()).toBeOnTheScreen();
  });

  it('leaves 16 px under the last field too, counting the 14 px a field leaves below itself', async () => {
    await render(
      <FormSection title="About you" endsWithField>
        <TextField label="Full name" />
      </FormSection>,
    );

    expect(card()).toHaveStyle({ paddingBottom: 2 });
    expect(screen.getByLabelText('Full name').parent?.parent).toHaveStyle({ marginBottom: 14 });
  });
});
