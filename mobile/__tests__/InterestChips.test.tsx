import { isHiddenFromAccessibility, render, screen } from '@testing-library/react-native';
import type { TestInstance } from 'test-renderer';

import { InterestChips, tagColorAt } from '../src/components/InterestChips';
import { categoryColors, colors, tagColors } from '../src/theme';

// Interest tags (profile card and the Edit profile preview): white tags outlined in a colour
// that goes by position, with a dot in the same colour before the text.

// The tag around an interest's text, and the dot inside it
const tagOf = (text: string) => screen.getByText(text).parent as TestInstance;
const dotOf = (tag: TestInstance) => tag.children[0] as TestInstance;

const SIX = ['AI', 'Music', 'Hiking', 'Chess', 'Photography', 'Volleyball'];

describe('InterestChips', () => {
  it('outlines the tags in blue, terracotta, green, gold and teal, then starts again', async () => {
    await render(<InterestChips interests={SIX} label="Interests" />);

    const expected = [
      categoryColors.tech,
      categoryColors.arts,
      categoryColors.sports,
      categoryColors.career,
      categoryColors.other,
      categoryColors.tech,
    ];
    SIX.forEach((interest, index) => {
      const tag = tagOf(interest);
      expect(tag).toHaveStyle({ borderColor: expected[index], borderWidth: 1.5, backgroundColor: colors.surface });
      expect(dotOf(tag)).toHaveStyle({ backgroundColor: expected[index], width: 7, height: 7 });
      // Only the outline and dot are coloured: the text keeps the body colour
      expect(screen.getByText(interest)).toHaveStyle({ color: colors.text });
    });
  });

  it('keeps the tags in the order given', async () => {
    await render(<InterestChips interests={SIX} label="Interests" />);

    const row = screen.getByLabelText(`Interests: ${SIX.join(', ')}`);
    const texts = row.queryAll((node) => node.type === 'Text').map((node) => node.children.join(''));
    expect(texts).toEqual(SIX);
  });

  it('reads the row as one element named by the label, with the dots hidden from screen readers', async () => {
    await render(<InterestChips interests={['AI', 'Music']} label="Interests preview" />);

    const row = screen.getByLabelText('Interests preview: AI, Music');
    expect(row.props.accessible).toBe(true);
    expect(isHiddenFromAccessibility(dotOf(tagOf('AI')))).toBe(true);
    expect(isHiddenFromAccessibility(dotOf(tagOf('Music')))).toBe(true);
  });

  it('draws nothing for an empty list', async () => {
    await render(<InterestChips interests={[]} label="Interests" />);

    expect(screen.queryByLabelText(/^Interests/)).toBeNull();
    expect(screen.toJSON()).toBeNull();
  });

  it('takes the colours from the theme palette, each dark enough for text on white (NFR-13)', () => {
    expect(tagColors).toEqual(['#236B8E', '#9A4524', '#1F6E52', '#7D6029', '#1F5F5B']);
    expect(tagColorAt(0)).toBe(tagColors[0]);
    expect(tagColorAt(7)).toBe(tagColors[2]);
    // Contrast ratio against white (WCAG relative luminance)
    const channel = (hex: string) => {
      const value = parseInt(hex, 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (color: string) =>
      0.2126 * channel(color.slice(1, 3)) + 0.7152 * channel(color.slice(3, 5)) + 0.0722 * channel(color.slice(5, 7));
    tagColors.forEach((color) => expect(1.05 / (luminance(color) + 0.05)).toBeGreaterThanOrEqual(4.5));
  });
});
