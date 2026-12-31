import React, { useState, useEffect, useRef } from 'react';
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
  Keyboard,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../store/auth-context';
import { useTheme } from '../../store/theme-context';
import { Spacing } from '../../constants/theme';
import { BrandLogo } from '../../components/ui/BrandLogo';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('screen');

export function isValidEmailFormat(val: string): boolean {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (trimmed.includes('..')) return false;
  const parts = trimmed.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain) return false;
  if (local.startsWith('.') || local.endsWith('.')) return false;
  if (domain.startsWith('.') || domain.endsWith('.') || domain.startsWith('-') || domain.endsWith('-')) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (!label || label.length > 63) return false;
    if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(label)) return false;
  }
  const tld = labels[labels.length - 1];
  if (!tld || !/^[a-zA-Z]{2,}$/.test(tld)) return false;
  return true;
}

export default function RegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { register, loginWithGoogle, isLoading } = useAuth();
  const [googleLoading, setGoogleLoading] = useState(false);

  const scrollViewRef = useRef<any>(null);
  const formContainerYRef = useRef(0);
  const passwordYRef = useRef(0);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => {
        setKeyboardHeight(e.endCoordinates.height);
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setKeyboardHeight(0);
        scrollViewRef.current?.scrollTo({ y: 0, animated: true });
      }
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleRegister = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMessage('Please provide both email and password.');
      return;
    }
    if (!isValidEmailFormat(cleanEmail)) {
      setErrorMessage('Please enter a valid email address with @ and domain (e.g. name@company.com). Consecutive dots or invalid domain labels are not permitted.');
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }
    setErrorMessage(null);
    try {
      await register({
        email: cleanEmail,
        password,
        displayName: displayName.trim() || undefined,
      });
      router.replace('/(tabs)/dashboard');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Registration failed. Email might already exist.');
    }
  };

  const handleGoogleRegister = async () => {
    if (googleLoading || isLoading) return;
    setErrorMessage(null);
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
      router.replace('/(tabs)/dashboard');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Google Sign-In failed. Please try again.');
    } finally {
      setGoogleLoading(false);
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
          ref={scrollViewRef}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top + 4, 16),
              paddingBottom: Math.max(insets.bottom + 20, 56),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          showsVerticalScrollIndicator={false}
        >
          {/* Top Brand Logo - positioned above the globe */}
          <View style={styles.topLogoSection}>
            <View style={styles.logoHalo}>
              <BrandLogo size={44} />
            </View>
          </View>

          {/* Heading - spaced below the globe */}
          <View style={styles.header}>
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.subtitle}>
              Get started with DomainExpert portfolio intelligence
            </Text>
          </View>

          {/* Form Content */}
          <View
            style={styles.formContainer}
            onLayout={(e) => {
              formContainerYRef.current = e.nativeEvent.layout.y;
            }}
          >
            {errorMessage && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>⚠️ {errorMessage}</Text>
              </View>
            )}

            {/* Full Name */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>FULL NAME (OPTIONAL)</Text>
              <View style={styles.inputRow}>
                <Text style={styles.inputPrefixIcon}>👤</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Aditya Kumar"
                  placeholderTextColor="#94a3b8"
                  selectionColor="#0284c7"
                  value={displayName}
                  onChangeText={(text) => {
                    setDisplayName(text);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  autoCapitalize="words"
                  autoCorrect={false}
                  disableFullscreenUI={true}
                />
              </View>
            </View>

            {/* Work Email */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>WORK EMAIL</Text>
              <View style={styles.inputRow}>
                <Text style={styles.inputPrefixIcon}>✉️</Text>
                <TextInput
                  style={styles.input}
                  placeholder="you@company.com"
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
                  disableFullscreenUI={true}
                />
              </View>
            </View>

            {/* Password */}
            <View
              style={styles.inputGroup}
              onLayout={(e) => {
                passwordYRef.current = e.nativeEvent.layout.y;
              }}
            >
              <Text style={styles.label}>PASSWORD (MIN. 8 CHARACTERS)</Text>
              <View style={styles.inputRow}>
                <Text style={styles.inputPrefixIcon}>🔒</Text>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="••••••••••••"
                  placeholderTextColor="#94a3b8"
                  selectionColor="#0284c7"
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  onFocus={() => {
                    setTimeout(() => {
                      const targetY = Math.max(0, formContainerYRef.current + passwordYRef.current - 120);
                      scrollViewRef.current?.scrollTo({ y: targetY, animated: true });
                    }, 180);
                  }}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  disableFullscreenUI={true}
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

            {/* Primary Action Button */}
            <TouchableOpacity
              style={[styles.primaryButton, (isLoading || googleLoading) && styles.buttonDisabled]}
              onPress={handleRegister}
              disabled={isLoading || googleLoading}
              activeOpacity={0.85}
            >
              {isLoading && !googleLoading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.primaryButtonText}>Create Account  →</Text>
              )}
            </TouchableOpacity>

            {/* Temporarily disabled: Google Sign-In
            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <Text style={styles.orText}>OR</Text>
              <View style={styles.orLine} />
            </View>

            <TouchableOpacity
              style={[styles.googleButton, (isLoading || googleLoading) && styles.buttonDisabled]}
              onPress={handleGoogleRegister}
              disabled={isLoading || googleLoading}
              activeOpacity={0.85}
            >
              {googleLoading ? (
                <ActivityIndicator color="#0f172a" />
              ) : (
                <>
                  <Ionicons name="logo-google" size={18} color="#ea4335" />
                  <Text style={styles.googleButtonText}>Continue with Google</Text>
                </>
              )}
            </TouchableOpacity>
            */}
          </View>

          {/* Footer Link */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <TouchableOpacity onPress={() => router.push('/(auth)/login')}>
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
    marginBottom: 0,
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
  passwordInput: {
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
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 4,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(148, 163, 184, 0.35)',
  },
  orText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  googleButton: {
    height: 48,
    borderRadius: 15,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleButtonText: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '700',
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
});
