import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  CLUB_CATEGORY_OPTIONS,
  CLUB_KIND_OPTIONS,
  countActiveDiscoverFilters,
  DISCOVER_TAB_OPTIONS,
  DiscoverFilterState,
  DiscoverTab,
  EVENT_TYPE_OPTIONS,
  FilterOption,
} from '../api/discover';
import { colors, fontSize, radius, spacing } from '../theme';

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
          style={styles.clearSearchButton}
          hitSlop={8}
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

export function DiscoverTabBar({ activeTab, onSelectTab }: TabBarProps) {
  return (
    <View accessibilityRole="tablist" style={styles.tabBar}>
      {DISCOVER_TAB_OPTIONS.map((option) => {
        const selected = option.value === activeTab;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onSelectTab(option.value)}
            style={[styles.tabButton, selected ? styles.tabButtonSelected : null]}
          >
            <Text style={[styles.tabLabel, selected ? styles.tabLabelSelected : null]}>
              {option.label}
            </Text>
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
};

export function FilterChipRow<T extends string>({
  label,
  options,
  selected,
  onSelect,
  allLabel = 'All',
}: FilterChipRowProps<T>) {
  const isAllSelected = selected === null;

  return (
    <View style={styles.filterGroup}>
      <Text style={styles.filterLabel}>{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.chipRow}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: isAllSelected }}
          accessibilityLabel={`${label}: ${allLabel}`}
          onPress={() => onSelect(null)}
          style={[styles.chip, isAllSelected ? styles.chipSelected : null]}
        >
          <Text style={[styles.chipText, isAllSelected ? styles.chipTextSelected : null]}>
            {allLabel}
          </Text>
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
              style={[
                styles.chip,
                isSelected ? { backgroundColor: activeBg, borderColor: activeBg } : null,
              ]}
            >
              {option.color && !isSelected ? (
                <View style={[styles.colorDot, { backgroundColor: option.color }]} />
              ) : null}
              <Text style={[styles.chipText, isSelected ? styles.chipTextSelected : null]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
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
 * Mobile Discover filter controls (WBS-18.2, M-09 Discover, FR-75..79).
 *
 * Combines tab switching (Clubs / Events / Posts), contextual search input,
 * club kind / category chips, event type chips, and a one-tap reset action.
 */
export default function DiscoverFilters({
  value,
  onChange,
  onSubmitSearch,
  resultCount,
}: DiscoverFiltersProps) {
  const activeCount = countActiveDiscoverFilters(value);
  const showSearch = value.tab !== 'posts';
  const searchPlaceholder =
    value.tab === 'clubs' ? 'Search clubs and project teams...' : 'Search public events...';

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

      <DiscoverTabBar
        activeTab={value.tab}
        onSelectTab={(tab) => onChange({ ...value, tab })}
      />

      {value.tab === 'clubs' ? (
        <>
          <FilterChipRow
            label="Type"
            options={CLUB_KIND_OPTIONS}
            selected={value.kind}
            onSelect={(kind) => onChange({ ...value, kind })}
          />
          <FilterChipRow
            label="Category"
            options={CLUB_CATEGORY_OPTIONS}
            selected={value.category}
            onSelect={(category) => onChange({ ...value, category })}
          />
        </>
      ) : null}

      {value.tab === 'events' ? (
        <>
          <FilterChipRow
            label="Event type"
            options={EVENT_TYPE_OPTIONS}
            selected={value.eventType}
            onSelect={(eventType) => onChange({ ...value, eventType })}
          />
          <FilterChipRow
            label="Category"
            options={CLUB_CATEGORY_OPTIONS}
            selected={value.category}
            onSelect={(category) => onChange({ ...value, category })}
          />
        </>
      ) : null}

      {value.tab === 'posts' ? (
        <FilterChipRow
          label="Category"
          options={CLUB_CATEGORY_OPTIONS}
          selected={value.category}
          onSelect={(category) => onChange({ ...value, category })}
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
              hitSlop={8}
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
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: fontSize.body,
    color: colors.text,
    paddingVertical: 8,
  },
  clearSearchButton: {
    paddingLeft: spacing.sm,
    paddingVertical: 6,
  },
  clearSearchText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.accent,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    padding: 4,
    gap: 4,
  },
  tabButton: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius - 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  tabButtonSelected: {
    backgroundColor: colors.primary,
  },
  tabLabel: {
    fontSize: fontSize.subtitle,
    fontWeight: '600',
    color: colors.muted,
  },
  tabLabelSelected: {
    color: colors.onPrimary,
  },
  filterGroup: {
    gap: 6,
  },
  filterLabel: {
    fontSize: fontSize.caption,
    fontWeight: '600',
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
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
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
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
  },
  chipTextSelected: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  summaryText: {
    fontSize: 13,
    color: colors.muted,
  },
  resetText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.accent,
  },
});
