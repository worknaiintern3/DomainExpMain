import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../store/theme-context';

export interface SummaryHighlightItem {
  key: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string;
  supporting: string;
  valueColor?: string;
  supportingColor?: string;
  showStatusDot?: boolean;
  onPress?: () => void;
}

interface SummaryHighlightsGridProps {
  items: SummaryHighlightItem[];
}

/**
 * Shared 2x2 summary highlights grid displayed above paywall gates on detail screens.
 */
export const SummaryHighlightsGrid: React.FC<SummaryHighlightsGridProps> = ({ items }) => {
  const { colors, isDark } = useTheme();

  return (
    <View
      style={[
        gridStyles.card,
        {
          backgroundColor: isDark ? '#111827' : '#ffffff',
          borderColor: isDark ? '#1f2937' : '#e2e8f0',
        },
      ]}
    >
      {items.map((item, idx) => {
        const CellWrapper: React.ComponentType<any> = item.onPress ? TouchableOpacity : View;
        return (
          <CellWrapper
            key={item.key}
            {...(item.onPress ? { onPress: item.onPress, activeOpacity: 0.7 } : {})}
            style={[
              gridStyles.cell,
              {
                borderColor: isDark ? '#1f2937' : '#f1f5f9',
                borderRightWidth: idx % 2 === 0 ? 1 : 0,
                borderBottomWidth: idx < items.length - (items.length % 2 === 0 ? 2 : 1) ? 1 : 0,
              },
            ]}
          >
            <View style={gridStyles.labelRow}>
              <Ionicons name={item.icon} size={14} color="#4f46e5" />
              <Text style={[gridStyles.labelText, { color: colors.textSecondary }]}>
                {item.label}
              </Text>
            </View>
            <View style={gridStyles.valueRow}>
              {item.showStatusDot ? <View style={gridStyles.onlineDot} /> : null}
              <Text
                style={[gridStyles.valueText, { color: item.valueColor || colors.text }]}
                numberOfLines={2}
              >
                {item.value}
              </Text>
            </View>
            <Text
              style={[
                gridStyles.supportingText,
                { color: item.supportingColor || colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              {item.supporting}
            </Text>
          </CellWrapper>
        );
      })}
    </View>
  );
};

const gridStyles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1.5,
  },
  cell: {
    width: '50%',
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 4,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  labelText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  valueText: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  supportingText: {
    fontSize: 11,
    fontWeight: '500',
  },
});

