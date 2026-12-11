// src/app/(auth)/register.tsx
// Mobile Number Screen with Country Code Selector (+91 default), Full Name & Demo OTP Dispatch

import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Phone,
  User,
  X,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

import { CountryCode } from 'libphonenumber-js/max';

import { useAuroraTheme } from '@/theme';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { IconButton } from '@/components/ui/IconButton';
import { logAuthError, logUserActivity } from '@/utils/activityLogger';
import {
  MAX_MOBILE_DIGITS,
  sanitizeMobileDigitsInput,
  validateSimMobileNumber,
} from '@/utils/phoneValidation';

interface CountryOption {
  name: string;
  dialCode: string;
  isoCode: CountryCode;
  flag: string;
}

const COUNTRY_CODES: CountryOption[] = [
  { name: 'India', dialCode: '+91', isoCode: 'IN', flag: '🇮🇳' },
  { name: 'United States', dialCode: '+1', isoCode: 'US', flag: '🇺🇸' },
  { name: 'United Kingdom', dialCode: '+44', isoCode: 'GB', flag: '🇬🇧' },
  { name: 'United Arab Emirates', dialCode: '+971', isoCode: 'AE', flag: '🇦🇪' },
  { name: 'Australia', dialCode: '+61', isoCode: 'AU', flag: '🇦🇺' },
  { name: 'Canada', dialCode: '+1', isoCode: 'CA', flag: '🇨🇦' },
  { name: 'Singapore', dialCode: '+65', isoCode: 'SG', flag: '🇸🇬' },
  { name: 'Germany', dialCode: '+49', isoCode: 'DE', flag: '🇩🇪' },
  { name: 'Saudi Arabia', dialCode: '+966', isoCode: 'SA', flag: '🇸🇦' },
];

export default function RegisterScreen() {
  const router = useRouter();
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();

  const [fullName, setFullName] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<CountryOption>(
    COUNTRY_CODES[0],
  );
  const [mobileDigits, setMobileDigits] = useState('');
  const [isCountryModalVisible, setIsCountryModalVisible] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    logUserActivity('NAV', 'User opened Mobile Registration screen');
  }, []);

  const validateForm = (): string | null => {
    const trimmedFullName = fullName.trim();
    const digitsOnly = sanitizeMobileDigitsInput(mobileDigits);

    if (!trimmedFullName) {
      return 'Please enter your Full Name.';
    }
    if (trimmedFullName.length < 2) {
      return 'Full Name must be at least 2 characters long.';
    }
    if (!digitsOnly) {
      return 'Please enter your Mobile Number.';
    }
    if (selectedCountry.dialCode === '+91' && digitsOnly.length !== MAX_MOBILE_DIGITS) {
      return 'Please enter a valid 10-digit Indian SIM mobile number.';
    }

    const fullNumber = `${selectedCountry.dialCode}${digitsOnly}`;
    const phoneCheck = validateSimMobileNumber(fullNumber, selectedCountry.isoCode);
    if (!phoneCheck.valid) {
      return phoneCheck.message || 'Please enter an original, valid SIM mobile number.';
    }

    return null;
  };

  const handleContinue = () => {
    logUserActivity('INTERACTION', 'User tapped Continue (Next: Email Verification)', {
      hasFullName: Boolean(fullName.trim()),
      countryCode: selectedCountry.dialCode,
      digitsLength: mobileDigits.replace(/\D/g, '').length,
    });
    Keyboard.dismiss();

    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      logAuthError('SIGNUP', validationError);
      return;
    }

    const trimmedFullName = fullName.trim();
    const digitsOnly = mobileDigits.replace(/\D/g, '');
    const fullMobileNumber = `${selectedCountry.dialCode}${digitsOnly}`;

    setErrorMessage('');
    logUserActivity('NAV', `Navigating to Email OTP Verification for "${fullMobileNumber}"`);
    router.push({
      pathname: '/verify-otp' as any,
      params: {
        fullName: trimmedFullName,
        mobileNumber: fullMobileNumber,
      },
    });
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
    >
      <AuroraBackground />
      <KeyboardAwareScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.xl,
            paddingBottom: spacing.huge,
          },
        ]}
        enableOnAndroid={true}
        enableAutomaticScroll={true}
        extraScrollHeight={Platform.OS === 'ios' ? 40 : 100}
        extraHeight={130}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { marginBottom: spacing.xl }]}>
          <Text
            style={[
              typography.h1,
              { color: colors.text.primary, marginBottom: spacing.xs },
            ]}
          >
            Welcome to TAVRA
          </Text>
          <Text
            style={[
              typography.body,
              {
                color: colors.text.secondary,
                textAlign: 'center',
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            Enter your name and mobile number to continue
          </Text>
        </View>

        <GlassCard elevated padding={spacing.xl} style={styles.formCard}>
          {errorMessage ? (
            <View
              style={[
                styles.errorBox,
                {
                  backgroundColor: colors.status.errorSoft,
                  borderLeftColor: colors.status.error,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  marginBottom: spacing.md,
                  gap: spacing.sm,
                },
              ]}
            >
              <AlertCircle size={19} color={colors.status.error} />
              <Text
                style={[
                  typography.caption,
                  { color: colors.status.error, flex: 1, lineHeight: 18 },
                ]}
              >
                {errorMessage}
              </Text>
            </View>
          ) : null}

          <Text
            style={[
              typography.caption,
              {
                color: colors.text.primary,
                fontWeight: '600',
                marginBottom: spacing.xs + 2,
              },
            ]}
          >
            Full Name
          </Text>
          <View
            style={[
              styles.inputContainer,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.subtle,
                borderRadius: radius.md,
                paddingHorizontal: spacing.md,
                marginBottom: spacing.lg,
                gap: spacing.sm,
              },
            ]}
          >
            <User size={18} color={colors.icon.muted} />
            <TextInput
              style={[
                typography.body,
                styles.input,
                { color: colors.text.primary },
              ]}
              placeholder="e.g. Arpit Patel"
              placeholderTextColor={colors.text.muted}
              autoCapitalize="words"
              returnKeyType="next"
              value={fullName}
              onChangeText={(text) => {
                setFullName(text);
                if (errorMessage) setErrorMessage('');
              }}
            />
          </View>

          <Text
            style={[
              typography.caption,
              {
                color: colors.text.primary,
                fontWeight: '600',
                marginBottom: spacing.xs + 2,
              },
            ]}
          >
            Mobile Number
          </Text>
          <View style={[styles.phoneRow, { gap: spacing.sm }]}>
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                setIsCountryModalVisible(true);
              }}
              style={({ pressed }) => [
                styles.countryCodeBtn,
                {
                  backgroundColor: colors.bg.secondary,
                  borderColor: colors.border.subtle,
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.md,
                  gap: 6,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
              accessibilityLabel="Select country code"
            >
              <Text style={{ fontSize: 16 }}>{selectedCountry.flag}</Text>
              <Text
                style={[
                  typography.bodySemiBold,
                  { color: colors.text.primary },
                ]}
              >
                {selectedCountry.dialCode}
              </Text>
              <ChevronDown size={15} color={colors.icon.secondary} />
            </Pressable>

            <View
              style={[
                styles.inputContainer,
                styles.phoneInputBox,
                {
                  backgroundColor: colors.bg.secondary,
                  borderColor: colors.border.subtle,
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.md,
                  gap: spacing.sm,
                },
              ]}
            >
              <Phone size={18} color={colors.icon.muted} />
              <TextInput
                style={[
                  typography.body,
                  styles.input,
                  { color: colors.text.primary },
                ]}
                placeholder={
                  selectedCountry.dialCode === '+91'
                    ? '10-digit SIM number'
                    : 'Mobile number (max 10 digits)'
                }
                placeholderTextColor={colors.text.muted}
                keyboardType="phone-pad"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={MAX_MOBILE_DIGITS}
                returnKeyType="done"
                onSubmitEditing={handleContinue}
                value={mobileDigits}
                onChangeText={(text) => {
                  setMobileDigits(sanitizeMobileDigitsInput(text));
                  if (errorMessage) setErrorMessage('');
                }}
              />
            </View>
          </View>
          <Text
            style={[
              typography.micro,
              {
                color: colors.text.muted,
                marginTop: spacing.xs + 2,
              },
            ]}
          >
            Next, verify your email address to open TAVRA
          </Text>

          <GradientButton
            label="Continue"
            icon={<ArrowRight size={17} color={colors.text.onAccent} />}
            onPress={handleContinue}
            style={{ marginTop: spacing.xxl }}
          />
        </GlassCard>
      </KeyboardAwareScrollView>

      {/* Country Code Selector Modal */}
      <Modal
        visible={isCountryModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsCountryModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setIsCountryModalVisible(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.modalCard,
              shadows.soft,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.medium,
                borderRadius: radius.xl,
                padding: spacing.lg,
              },
            ]}
          >
            <View style={[styles.modalHeader, { marginBottom: spacing.md }]}>
              <Text style={[typography.h2, { color: colors.text.primary }]}>
                Select Country Code
              </Text>
              <IconButton
                icon={<X size={18} color={colors.icon.primary} />}
                size={34}
                onPress={() => setIsCountryModalVisible(false)}
                accessibilityLabel="Close country picker"
              />
            </View>

            <FlatList
              data={COUNTRY_CODES}
              keyExtractor={(item) => `${item.name}-${item.dialCode}`}
              style={{ maxHeight: 340 }}
              renderItem={({ item }) => {
                const isActive =
                  item.name === selectedCountry.name &&
                  item.dialCode === selectedCountry.dialCode;
                return (
                  <Pressable
                    onPress={() => {
                      setSelectedCountry(item);
                      setIsCountryModalVisible(false);
                      if (errorMessage) setErrorMessage('');
                    }}
                    style={({ pressed }) => [
                      styles.countryOptionRow,
                      {
                        backgroundColor: isActive
                          ? colors.accent.primarySoft
                          : pressed
                            ? colors.bg.tertiary
                            : 'transparent',
                        borderRadius: radius.md,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.md,
                        gap: spacing.md,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 20 }}>{item.flag}</Text>
                    <Text
                      style={[
                        typography.body,
                        { color: colors.text.primary, flex: 1 },
                      ]}
                    >
                      {item.name}
                    </Text>
                    <Text
                      style={[
                        typography.bodySemiBold,
                        { color: colors.text.secondary },
                      ]}
                    >
                      {item.dialCode}
                    </Text>
                    {isActive ? (
                      <Check size={16} color={colors.icon.accent} />
                    ) : null}
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
  },
  formCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  countryCodeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    minHeight: 48,
  },
  phoneInputBox: {
    flex: 1,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 3,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 7, 15, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderWidth: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countryOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
