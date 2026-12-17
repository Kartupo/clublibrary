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
import BottomSheet from './BottomSheet';
import PillTabs from './PillTabs';
import { HeaderButton } from './TabHeader';
import { Button, type FeatherIconName } from './ui';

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

const TABS = DISCOVER_TAB_OPTIONS.map(({ value, label }) => ({ value, label, icon: TAB_ICONS[value], color: sectionColors[value] }));

// Clubs / Events / Posts, across the lower edge of the header
export function DiscoverTabBar({ activeTab, onSelectTab }: TabBarProps) {
  return <PillTabs tabs={TABS} selected={activeTab} onSelect={onSelectTab} />;
}

type FilterChipRowProps<T extends string> = {
  label: string;
  options: ReadonlyArray<FilterOption<T>>;
  selected: T | null;
  onSelect: (value: T | null) => void;
  allLabel?: string;
  // Lays the chips out in lines that wrap (in the Filters sheet) instead of one row that scrolls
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

// The labels of the choices in use, for the Filters button's spoken name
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

// The round Filters button in Discover's header: its number is how many choices of the sheet are
// in use, and its spoken name lists them
export function DiscoverFilterButton({ value, onPress }: { value: DiscoverFilterState; onPress: () => void }) {
  const labels = selectedLabels(value);
  return (
    <HeaderButton
      icon="sliders"
      label={`Filters${labels.length > 0 ? `, ${labels.length} selected: ${labels.join(', ')}` : ''}`}
      hint="Opens the filter options"
      badge={countDropdownFilters(value)}
      onPress={onPress}
    />
  );
}

const ONE: Record<DiscoverTab, string> = { clubs: 'club', events: 'event', posts: 'post' };

// The filters of the current tab, in a sheet from the bottom. A choice works at once, and the
// button says how many results it leaves.
export function DiscoverFilterSheet({
  visible,
  value,
  onChange,
  onClose,
  resultCount,
}: {
  visible: boolean;
  value: DiscoverFilterState;
  onChange: (next: DiscoverFilterState) => void;
  onClose: () => void;
  // undefined while the results load, or when they could not be loaded
  resultCount?: number;
}) {
  // Only what is in the sheet; the search word stays
  function reset() {
    onChange({
      ...value,
      category: null,
      kind: value.tab === 'clubs' ? null : value.kind,
      eventType: value.tab === 'events' ? null : value.eventType,
    });
  }

  return (
    <BottomSheet visible={visible} label="Filters" onClose={onClose} gap={12}>
      <View style={styles.sheetHead}>
        <Text style={styles.sheetTitle} accessibilityRole="header">
          Filters
        </Text>
        {countDropdownFilters(value) > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset these filters"
            onPress={reset}
            style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}
          >
            <Text style={styles.sheetReset}>Reset</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetContent} alwaysBounceVertical={false}>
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
      </ScrollView>
      <Button
        title={resultCount === undefined ? 'Show results' : `Show ${resultCount} ${ONE[value.tab]}${resultCount === 1 ? '' : 's'}`}
        onPress={onClose}
      />
    </BottomSheet>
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
 * the search box (Clubs and Events) and, only while something is searched or filtered, the result
 * count with "Reset filters". The tabs sit on the header's edge and the other filters in the sheet
 * opened by the header's Filters button (DiscoverTabBar, DiscoverFilterButton, DiscoverFilterSheet).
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

      {activeCount > 0 ? (
        <View style={styles.summaryRow}>
          <Text style={styles.summaryText}>
            {resultCount !== undefined
              ? `${resultCount} ${resultCount === 1 ? 'result' : 'results'}`
              : `${activeCount} active ${activeCount === 1 ? 'filter' : 'filters'}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset active Discover filters"
            onPress={handleResetFilters}
            style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}
          >
            <Text style={styles.resetText}>Reset filters</Text>
          </Pressable>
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
  // As tall as Reset, so the sheet does not move when that appears
  sheetHead: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { flexShrink: 1, fontSize: fontSize.lead, fontWeight: fontWeight.heavy, color: colors.text },
  sheetReset: { fontSize: fontSize.subtitle, fontWeight: fontWeight.bold, color: colors.primary },
  // The options scroll on a small phone or with large text, with the button always in view
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetContent: { gap: 12 },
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
