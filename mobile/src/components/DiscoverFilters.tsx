import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  CLUB_CATEGORY_OPTIONS,
  CLUB_KIND_OPTIONS,
  countActiveDiscoverFilters,
  countDropdownFilters,
  DISCOVER_TAB_OPTIONS,
  DiscoverFilterState,
  DiscoverTab,
  EVENT_TYPE_OPTIONS,
  FilterOption,
} from '../api/discover';
import { colors, fontSize, fontWeight, radii, sectionColors, spacing } from '../theme';
import { HeaderButton } from './TabHeader';
import { DecorativeIcon, type FeatherIconName } from './ui';

type SearchBarProps = {
  value: string;
  placeholder: string;
  onChangeText: (text: string) => void;
  onSubmit?: () => void;
};

export function DiscoverSearchBar({ value, placeholder, onChangeText, onSubmit }: SearchBarProps) {
  return (
    <View style={styles.searchBox}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={placeholder}
        style={styles.searchInput}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search text"
          onPress={() => onChangeText('')}
          style={({ pressed }) => [styles.clearSearchButton, pressed && styles.pressed]}
        >
          <Text style={styles.clearSearchText}>Clear</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

type TabBarProps = {
  activeTab: DiscoverTab;
  onSelectTab: (tab: DiscoverTab) => void;
};

const TAB_ICONS: Record<DiscoverTab, FeatherIconName> = { clubs: 'users', events: 'calendar', posts: 'image' };

// Clubs / Events / Posts as three separate pills, each with its own colour (theme sectionColors).
// The chosen one fills with a gradient in its colour and white text; the others are white with
// an icon in their colour. Selection is also told by the fill, not by colour alone.
export function DiscoverTabBar({ activeTab, onSelectTab }: TabBarProps) {
  return (
    <View accessibilityRole="tablist" style={styles.tabBar}>
      {DISCOVER_TAB_OPTIONS.map((option) => {
        const selected = option.value === activeTab;
        const color = sectionColors[option.value];
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            // Named by its text alone: the icon is decoration
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onSelectTab(option.value)}
            style={({ pressed }) => [
              styles.tabButton,
              selected
                ? {
                    backgroundColor: color.to,
                    backgroundImage: `linear-gradient(135deg, ${color.from}, ${color.to})`,
                    boxShadow: `0px 6px 14px ${color.glow}`,
                  }
                : null,
              pressed && styles.pressed,
            ]}
          >
            <DecorativeIcon name={TAB_ICONS[option.value]} color={selected ? colors.onPrimary : color.to} />
            <Text style={[styles.tabLabel, selected ? styles.tabLabelSelected : null]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type FilterChipRowProps<T extends string> = {
  label: string;
  options: ReadonlyArray<FilterOption<T>>;
  selected: T | null;
  onSelect: (value: T | null) => void;
  allLabel?: string;
  // Lays the chips out in lines that wrap (in the Filters dropdown) instead of one row that scrolls
  wrap?: boolean;
};

export function FilterChipRow<T extends string>({
  label,
  options,
  selected,
  onSelect,
  allLabel = 'All',
  wrap = false,
}: FilterChipRowProps<T>) {
  const isAllSelected = selected === null;

  const chips = (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: isAllSelected }}
        accessibilityLabel={`${label}: ${allLabel}`}
        onPress={() => onSelect(null)}
        style={({ pressed }) => [styles.chipTarget, pressed && styles.pressed]}
      >
        <View style={[styles.chip, isAllSelected ? styles.chipSelected : null]}>
          <Text style={[styles.chipText, isAllSelected ? styles.chipTextSelected : null]}>{allLabel}</Text>
        </View>
      </Pressable>

      {options.map((option) => {
        const isSelected = selected === option.value;
        const activeBg = option.color ?? colors.primary;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={`${label}: ${option.label}`}
            onPress={() => onSelect(isSelected ? null : option.value)}
            style={({ pressed }) => [styles.chipTarget, pressed && styles.pressed]}
          >
            <View style={[styles.chip, isSelected ? { backgroundColor: activeBg, borderColor: activeBg } : null]}>
              {option.color && !isSelected ? (
                <View style={[styles.colorDot, { backgroundColor: option.color }]} />
              ) : null}
              <Text style={[styles.chipText, isSelected ? styles.chipTextSelected : null]}>{option.label}</Text>
            </View>
          </Pressable>
        );
      })}
    </>
  );

  return (
    <View>
      <Text style={styles.filterLabel}>{label}</Text>
      {wrap ? (
        <View style={styles.chipWrap}>{chips}</View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chipRow}
        >
          {chips}
        </ScrollView>
      )}
    </View>
  );
}

// The labels of the dropdown choices in use, for the Filters button's spoken name
function selectedLabels(value: DiscoverFilterState): string[] {
  const labels: string[] = [];
  const find = <T extends string>(options: ReadonlyArray<FilterOption<T>>, selected: T | null) =>
    options.find((option) => option.value === selected)?.label;
  const kind = value.tab === 'clubs' ? find(CLUB_KIND_OPTIONS, value.kind) : undefined;
  const eventType = value.tab === 'events' ? find(EVENT_TYPE_OPTIONS, value.eventType) : undefined;
  const category = find(CLUB_CATEGORY_OPTIONS, value.category);
  for (const label of [kind, eventType, category]) if (label) labels.push(label);
  return labels;
}

// The round Filters button in Discover's header: its number is how many dropdown choices are
// in use, and its spoken name lists them
export function DiscoverFilterButton({
  value,
  open,
  onToggle,
}: {
  value: DiscoverFilterState;
  open: boolean;
  onToggle: () => void;
}) {
  const labels = selectedLabels(value);
  return (
    <HeaderButton
      icon="sliders"
      label={`Filters${labels.length > 0 ? `, ${labels.length} selected: ${labels.join(', ')}` : ''}`}
      hint={open ? 'Hides the filter options' : 'Shows the filter options'}
      badge={countDropdownFilters(value)}
      expanded={open}
      onPress={onToggle}
    />
  );
}

// The dropdown under the header: the type, event type and category chips of the current tab
export function DiscoverFilterPanel({
  value,
  onChange,
  onClose,
}: {
  value: DiscoverFilterState;
  onChange: (next: DiscoverFilterState) => void;
  onClose: () => void;
}) {
  return (
    <View style={styles.panel}>
      {value.tab === 'clubs' ? (
        <FilterChipRow
          wrap
          label="Type"
          options={CLUB_KIND_OPTIONS}
          selected={value.kind}
          onSelect={(kind) => onChange({ ...value, kind })}
        />
      ) : null}
      {value.tab === 'events' ? (
        <FilterChipRow
          wrap
          label="Event type"
          options={EVENT_TYPE_OPTIONS}
          selected={value.eventType}
          onSelect={(eventType) => onChange({ ...value, eventType })}
        />
      ) : null}
      <FilterChipRow
        wrap
        label="Category"
        options={CLUB_CATEGORY_OPTIONS}
        selected={value.category}
        onSelect={(category) => onChange({ ...value, category })}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Done, hide the filter options"
        onPress={onClose}
        style={({ pressed }) => [styles.doneButton, pressed && styles.pressed]}
      >
        <Text style={styles.doneText}>Done</Text>
      </Pressable>
    </View>
  );
}

type DiscoverFiltersProps = {
  value: DiscoverFilterState;
  onChange: (next: DiscoverFilterState) => void;
  onSubmitSearch?: () => void;
  resultCount?: number;
};

/**
 * Mobile Discover filter controls (WBS-18.2, M-09 Discover, FR-75..79), at the top of the list:
 * the search box (Clubs and Events) and the result count with "Reset filters". The tabs sit on
 * the header's edge and the other filters in the dropdown opened from the header's Filters
 * button (DiscoverTabBar, DiscoverFilterButton, DiscoverFilterPanel).
 */
export default function DiscoverFilters({ value, onChange, onSubmitSearch, resultCount }: DiscoverFiltersProps) {
  const activeCount = countActiveDiscoverFilters(value);
  const showSearch = value.tab !== 'posts';
  const searchPlaceholder = value.tab === 'clubs' ? 'Search clubs and project teams...' : 'Search public events...';

  function handleResetFilters() {
    onChange({
      ...value,
      query: value.tab === 'posts' ? value.query : '',
      category: null,
      kind: value.tab === 'clubs' ? null : value.kind,
      eventType: value.tab === 'events' ? null : value.eventType,
    });
  }

  return (
    <View style={styles.container}>
      {showSearch ? (
        <DiscoverSearchBar
          value={value.query}
          placeholder={searchPlaceholder}
          onChangeText={(query) => onChange({ ...value, query })}
          onSubmit={onSubmitSearch}
        />
      ) : null}

      {activeCount > 0 || resultCount !== undefined ? (
        <View style={styles.summaryRow}>
          <Text style={styles.summaryText}>
            {resultCount !== undefined
              ? `${resultCount} ${resultCount === 1 ? 'result' : 'results'}`
              : `${activeCount} active ${activeCount === 1 ? 'filter' : 'filters'}`}
          </Text>
          {activeCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset active Discover filters"
              onPress={handleResetFilters}
              style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}
            >
              <Text style={styles.resetText}>Reset filters</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    fontSize: fontSize.body,
    color: colors.text,
    paddingVertical: 8,
  },
  // Touch targets are at least 48 px tall (NFR-13), also where the text or pill inside is smaller
  clearSearchButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingLeft: spacing.sm,
  },
  clearSearchText: {
    fontSize: fontSize.small,
    fontWeight: fontWeight.semibold,
    color: colors.primary,
  },
  tabBar: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  // A pill of its own, 48 px tall (NFR-13), lifted off the header's edge by a soft shadow
  tabButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    boxShadow: '0px 2px 8px rgba(59, 47, 38, 0.14)',
  },
  tabLabel: {
    fontSize: fontSize.subtitle,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  tabLabelSelected: {
    color: colors.onPrimary,
  },
  filterLabel: {
    fontSize: fontSize.caption,
    fontWeight: fontWeight.semibold,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingRight: spacing.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.sm,
  },
  chipTarget: {
    minHeight: 48,
    justifyContent: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: 6,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: fontSize.label,
    fontWeight: fontWeight.medium,
    color: colors.text,
  },
  chipTextSelected: {
    color: colors.onPrimary,
    fontWeight: fontWeight.semibold,
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 48,
  },
  // A square beside the tabs, as tall as their bar
  // The number of filters in use, on the button's corner
  panel: {
    gap: spacing.sm,
    padding: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: '0px 6px 18px rgba(59, 47, 38, 0.12)',
  },
  doneButton: {
    alignSelf: 'flex-end',
    minHeight: 48,
    minWidth: 88,
    paddingHorizontal: 20,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  doneText: {
    fontSize: fontSize.subtitle,
    fontWeight: fontWeight.semibold,
    color: colors.onPrimary,
  },
  summaryText: {
    fontSize: fontSize.small,
    color: colors.muted,
  },
  pressed: {
    opacity: 0.75,
  },
  resetButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingLeft: spacing.sm,
  },
  resetText: {
    fontSize: fontSize.small,
    fontWeight: fontWeight.semibold,
    color: colors.primary,
  },
});
