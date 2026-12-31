import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ImageBackground,
  Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { requestPasswordReset, resetPasswordWithCode, EMAIL_REGEX } from '../../services/auth';
import { Spacing } from '../../constants/theme';
import { BrandLogo } from '../../components/ui/BrandLogo';

const { height: SCREEN_HEIGHT } = Dimensions.get('screen');

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<'email' | 'reset' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleRequestCode = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMessage('Please enter your registered email address.');
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address (e.g. name@domain.com).');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const res = await requestPasswordReset(cleanEmail);
      setEmail(cleanEmail);
      setInfoMessage(res.message);
      setStep('reset');
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Could not send reset code. Please check your email and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const res = await requestPasswordReset(email);
      setInfoMessage(res.message || 'A new 6-digit code has been sent to your email.');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to resend code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMessage('Please enter the 6-digit code sent to your email.');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMessage('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const res = await resetPasswordWithCode(email, cleanCode, newPassword);
      setInfoMessage(res.message);
      setStep('done');
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Invalid or expired reset code. Please request a new one.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ImageBackground
      source={require('../../../assets/images/auth-bg.png')}
      style={styles.backgroundImage}
      resizeMode="cover"
    >
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top + 4, 16),
              paddingBottom: Math.max(insets.bottom + 16, 48),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topLogoSection}>
            <View style={styles.logoHalo}>
              <BrandLogo size={44} />
            </View>
          </View>

          <View style={styles.header}>
            <Text style={styles.title}>
              {step === 'done'
                ? 'Password Updated'
                : step === 'reset'
                  ? 'Reset Password'
                  : 'Forgot Password?'}
            </Text>
            <Text style={styles.subtitle}>
              {step === 'done'
                ? 'You can now sign in with your new password.'
                : step === 'reset'
                  ? `Enter the 6-digit code sent to ${email}`
                  : 'Enter your registered email to receive a 6-digit reset code.'}
            </Text>
          </View>

          <View style={styles.formContainer}>
            {errorMessage && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>⚠️ {errorMessage}</Text>
              </View>
            )}

            {infoMessage && (
              <View style={styles.infoBanner}>
                <Text style={styles.infoText}>✅ {infoMessage}</Text>
              </View>
            )}

            {step === 'email' && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>REGISTERED EMAIL</Text>
                  <View style={styles.inputRow}>
                    <Text style={styles.inputPrefixIcon}>✉️</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="name@domain.com"
                      placeholderTextColor="#94a3b8"
                      selectionColor="#0284c7"
                      value={email}
                      onChangeText={(text) => {
                        setEmail(text);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, submitting && styles.buttonDisabled]}
                  onPress={() => void handleRequestCode()}
                  disabled={submitting}
                  activeOpacity={0.85}
                >
                  {submitting ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Send Reset Code  →</Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            {step === 'reset' && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>6-DIGIT CODE</Text>
                  <View style={styles.inputRow}>
                    <Text style={styles.inputPrefixIcon}>🔑</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="123456"
                      placeholderTextColor="#94a3b8"
                      selectionColor="#0284c7"
                      value={code}
                      onChangeText={(text) => {
                        setCode(text.replace(/\D/g, '').slice(0, 6));
                        if (errorMessage) setErrorMessage(null);
                      }}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>NEW PASSWORD</Text>
                  <View style={styles.inputRow}>
                    <Text style={styles.inputPrefixIcon}>🔒</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Min 8 characters"
                      placeholderTextColor="#94a3b8"
                      selectionColor="#0284c7"
                      value={newPassword}
                      onChangeText={(text) => {
                        setNewPassword(text);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <TouchableOpacity
                      style={styles.eyeToggleBtn}
                      onPress={() => setShowPassword((prev) => !prev)}
                      activeOpacity={0.7}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color="#475569"
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>CONFIRM PASSWORD</Text>
                  <View style={styles.inputRow}>
                    <Text style={styles.inputPrefixIcon}>🔒</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Repeat new password"
                      placeholderTextColor="#94a3b8"
                      selectionColor="#0284c7"
                      value={confirmPassword}
                      onChangeText={(text) => {
                        setConfirmPassword(text);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      secureTextEntry={!showConfirmPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <TouchableOpacity
                      style={styles.eyeToggleBtn}
                      onPress={() => setShowConfirmPassword((prev) => !prev)}
                      activeOpacity={0.7}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      accessibilityRole="button"
                      accessibilityLabel={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      <Ionicons
                        name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color="#475569"
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, submitting && styles.buttonDisabled]}
                  onPress={() => void handleResetPassword()}
                  disabled={submitting}
                  activeOpacity={0.85}
                >
                  {submitting ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Reset Password</Text>
                  )}
                </TouchableOpacity>

                <View style={styles.actionRow}>
                  <TouchableOpacity onPress={() => void handleResend()} disabled={submitting}>
                    <Text style={styles.linkText}>Resend Code</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setStep('email');
                      setCode('');
                      setErrorMessage(null);
                      setInfoMessage(null);
                    }}
                  >
                    <Text style={styles.secondaryLinkText}>Change Email</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {step === 'done' && (
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => router.replace('/(auth)/login')}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryButtonText}>Back to Sign In  →</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Remembered your password? </Text>
            <TouchableOpacity onPress={() => router.replace('/(auth)/login')}>
              <Text style={styles.linkText}>Sign In</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  backgroundImage: {
    flex: 1,
    width: '100%',
    height: '100%',
    minHeight: SCREEN_HEIGHT,
    backgroundColor: '#bde4fe',
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.xl,
  },
  topLogoSection: {
    alignItems: 'center',
    marginTop: 4,
  },
  logoHalo: {
    padding: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    shadowColor: '#1877F2',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 3,
  },
  header: {
    alignItems: 'center',
    marginTop: 110,
    marginBottom: 16,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.5,
    marginBottom: 4,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    paddingHorizontal: Spacing.sm,
  },
  formContainer: {
    width: '100%',
    gap: 14,
  },
  errorBanner: {
    padding: Spacing.md,
    borderRadius: 14,
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#e11d48',
  },
  infoBanner: {
    padding: Spacing.md,
    borderRadius: 14,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  infoText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#047857',
  },
  inputGroup: {
    gap: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingLeft: 2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 15,
    borderWidth: 1.2,
    borderColor: 'rgba(219, 234, 254, 0.95)',
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  inputPrefixIcon: {
    fontSize: 16,
    marginRight: 10,
    opacity: 0.85,
  },
  input: {
    flex: 1,
    height: 50,
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
    padding: 0,
    margin: 0,
  },
  eyeToggleBtn: {
    paddingLeft: 8,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  eyeToggleText: {
    fontSize: 18,
    opacity: 0.8,
  },
  primaryButton: {
    height: 50,
    borderRadius: 15,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  footerText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '500',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0284c7',
  },
  secondaryLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
});

