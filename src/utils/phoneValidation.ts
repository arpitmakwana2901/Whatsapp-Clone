// src/utils/phoneValidation.ts
// Validates that a mobile number is an authentic SIM-assignable mobile number (<= 10 local digits).

import { CountryCode, parsePhoneNumberFromString } from 'libphonenumber-js/max';

export const MAX_MOBILE_DIGITS = 10;

export interface PhoneValidationResult {
  valid: boolean;
  e164?: string;
  nationalNumber?: string;
  country?: CountryCode;
  message?: string;
}

const SEQUENTIAL_ASC = '01234567890123456789';
const SEQUENTIAL_DESC = '98765432109876543210';

const hasSequentialRun = (digits: string, minRunLength = 8): boolean => {
  if (digits.length < minRunLength) return false;
  for (let i = 0; i <= digits.length - minRunLength; i += 1) {
    const slice = digits.slice(i, i + minRunLength);
    if (SEQUENTIAL_ASC.includes(slice) || SEQUENTIAL_DESC.includes(slice)) {
      return true;
    }
  }
  return false;
};

const isFakeOrDummyDigits = (digits: string): boolean => {
  if (!digits) return true;
  // All identical digits (e.g. 9999999999, 0000000000)
  if (/^(\d)\1+$/.test(digits)) return true;
  // 8 or more identical consecutive digits (e.g. 9000000000, 6000000000)
  if (/(\d)\1{7,}/.test(digits)) return true;
  // Long sequential runs (e.g. 9876543210, 6789012345, 1234567890)
  if (hasSequentialRun(digits, 8)) return true;
  // NANP fictional 555-01xx test numbers
  if (digits.length === 10 && /^\d{3}55501\d{2}$/.test(digits)) return true;
  return false;
};

const VALID_SIM_NUMBER_TYPES = new Set(['MOBILE', 'FIXED_LINE_OR_MOBILE']);

/**
 * Sanitizes raw phone input to digits only and caps it at MAX_MOBILE_DIGITS (10).
 */
export const sanitizeMobileDigitsInput = (value: string): string => {
  return value.replace(/[^0-9]/g, '').slice(0, MAX_MOBILE_DIGITS);
};

/**
 * Validates that the provided phone number is an authentic, SIM-valid mobile number
 * and has at most 10 local digits.
 */
export const validateSimMobileNumber = (
  rawInput: string,
  defaultCountry: CountryCode = 'IN',
): PhoneValidationResult => {
  const cleaned = (rawInput || '').trim().replace(/[\s\-().]/g, '');
  if (!cleaned) {
    return {
      valid: false,
      message: 'Please enter your Mobile Number.',
    };
  }

  const digitsOnly = cleaned.replace(/\D/g, '');
  if (!cleaned.startsWith('+') && digitsOnly.length > MAX_MOBILE_DIGITS) {
    return {
      valid: false,
      message: 'Mobile number cannot be more than 10 digits.',
    };
  }

  const parsed = parsePhoneNumberFromString(cleaned, defaultCountry);
  if (!parsed || !parsed.isValid()) {
    return {
      valid: false,
      message:
        defaultCountry === 'IN'
          ? 'Please enter an original, valid 10-digit SIM mobile number (starting with 6, 7, 8, or 9).'
          : 'Please enter an original, valid SIM mobile number.',
    };
  }

  const nationalDigits = parsed.nationalNumber || '';
  if (nationalDigits.length > MAX_MOBILE_DIGITS) {
    return {
      valid: false,
      message: 'Mobile number cannot be more than 10 digits.',
    };
  }

  if (parsed.country === 'IN' && !/^[6-9]\d{9}$/.test(nationalDigits)) {
    return {
      valid: false,
      message:
        'Please enter an original, valid 10-digit Indian SIM mobile number (starting with 6, 7, 8, or 9).',
    };
  }

  const numberType = parsed.getType();
  if (!numberType || !VALID_SIM_NUMBER_TYPES.has(numberType)) {
    return {
      valid: false,
      message:
        'Only valid SIM mobile numbers are allowed (landline, toll-free, or VoIP numbers are not supported).',
    };
  }

  if (isFakeOrDummyDigits(nationalDigits)) {
    return {
      valid: false,
      message:
        'Please enter your real SIM card mobile number. Dummy or sequential numbers are not allowed.',
    };
  }

  return {
    valid: true,
    e164: parsed.number,
    nationalNumber: nationalDigits,
    country: parsed.country,
  };
};
