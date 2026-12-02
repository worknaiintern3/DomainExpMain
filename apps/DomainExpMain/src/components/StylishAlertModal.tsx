import React from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../store/theme-context';

export type StylishAlertType = 'success' | 'error' | 'info';

export interface StylishAlertState {
  title: string;
  message: string;
  type: StylishAlertType;
  badgeText?: string;
  ctaText?: string;
}

interface StylishAlertModalProps {
  alert: StylishAlertState | null;
  onClose: () => void;
}

export const StylishAlertModal: React.FC<StylishAlertModalProps> = ({
  alert,
  onClose,
}) => {
  const { colors, isDark } = useTheme();

  if (!alert) return null;

  const isSuccess = alert.type === 'success';
  const isError = alert.type === 'error';

  const accent = isSuccess ? '#10b981' : isError ? '#ef4444' : '#3b82f6';
  const haloBg = isSuccess
    ? 'rgba(16, 185, 129, 0.16)'
    : isError
      ? 'rgba(239, 68, 68, 0.16)'
      : 'rgba(59, 130, 246, 0.16)';
  const badgeBg = isSuccess
    ? 'rgba(16, 185, 129, 0.14)'
    : isError
      ? 'rgba(239, 68, 68, 0.14)'
      : 'rgba(59, 130, 246, 0.14)';
  const badgeBorder = isSuccess
    ? 'rgba(16, 185, 129, 0.35)'
    : isError
      ? 'rgba(239, 68, 68, 0.35)'
      : 'rgba(59, 130, 246, 0.35)';
  const iconName: keyof typeof Ionicons.glyphMap = isSuccess
    ? 'checkmark-done'
    : isError
      ? 'alert-circle'
      : 'information-circle';

  const defaultBadge = isSuccess ? 'CONFIRMED' : isError ? 'ACTION NEEDED' : 'NOTICE';
  const defaultCta = isSuccess ? 'Continue' : 'Got it';

  return (
    <Modal
      visible={Boolean(alert)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />

        <View
          style={[
            styles.card,
            {
              backgroundColor: isDark ? '#13141B' : '#ffffff',
              borderColor: isDark ? '#262938' : '#e2e8f0',
            },
          ]}
        >
          {/* Glowing Halo Icon */}
          <View style={[styles.haloRing, { backgroundColor: haloBg }]}>
            <View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: accent,
                  shadowColor: accent,
                },
              ]}
            >
              <Ionicons name={iconName} size={28} color="#ffffff" />
            </View>
          </View>

          {/* Status Pill */}
          <View
            style={[
              styles.badge,
              {
                backgroundColor: badgeBg,
                borderColor: badgeBorder,
              },
            ]}
          >
            <View style={[styles.badgeDot, { backgroundColor: accent }]} />
            <Text style={[styles.badgeText, { color: accent }]}>
              {alert.badgeText || defaultBadge}
            </Text>
          </View>

          {/* Title */}
          <Text style={[styles.title, { color: isDark ? '#F5F6FA' : colors.text }]}>
            {alert.title}
          </Text>

          {/* Message */}
          <Text
            style={[
              styles.message,
              { color: isDark ? '#959CB0' : colors.textSecondary },
            ]}
          >
            {alert.message}
          </Text>

          {/* Primary CTA */}
          <TouchableOpacity
            style={[
              styles.ctaBtn,
              {
                backgroundColor: accent,
                shadowColor: accent,
              },
            ]}
            onPress={onClose}
            activeOpacity={0.88}
          >
            <Text style={styles.ctaText}>{alert.ctaText || defaultCta}</Text>
            <Ionicons name="arrow-forward" size={16} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 7, 17, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 24,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.32,
    shadowRadius: 28,
    elevation: 18,
  },
  haloRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 4,
    marginBottom: 12,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  message: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  ctaBtn: {
    width: '100%',
    marginTop: 22,
    borderRadius: 999,
    paddingVertical: 13.5,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 5,
  },
  ctaText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '800',
  },
});

