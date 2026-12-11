// backend/utils/phoneValidation.js
// Validates that a mobile number is an authentic SIM-assignable mobile number (<= 10 local digits).

const { parsePhoneNumberFromString } = require("libphonenumber-js/max");

const MAX_MOBILE_DIGITS = 10;

const SEQUENTIAL_ASC = "01234567890123456789";
const SEQUENTIAL_DESC = "98765432109876543210";

const hasSequentialRun = (digits, minRunLength = 8) => {
  if (!digits || digits.length < minRunLength) return false;
  for (let i = 0; i <= digits.length - minRunLength; i += 1) {
    const slice = digits.slice(i, i + minRunLength);
    if (SEQUENTIAL_ASC.includes(slice) || SEQUENTIAL_DESC.includes(slice)) {
      return true;
    }
  }
  return false;
};

const isFakeOrDummyDigits = (digits) => {
  if (!digits) return true;
  if (/^(\d)\1+$/.test(digits)) return true;
  if (/(\d)\1{7,}/.test(digits)) return true;
  if (hasSequentialRun(digits, 8)) return true;
  if (digits.length === 10 && /^\d{3}55501\d{2}$/.test(digits)) return true;
  return false;
};

const VALID_SIM_NUMBER_TYPES = new Set(["MOBILE", "FIXED_LINE_OR_MOBILE"]);

const normalizeMobileNumber = (value) => {
  if (value === undefined || value === null) return "";
  return value.toString().trim().replace(/[\s\-().]/g, "");
};

/**
 * Validates that the mobile number is a real, SIM-valid mobile number
 * with at most 10 national/local digits.
 */
const validateSimMobileNumber = (rawInput, defaultCountry = "IN") => {
  const cleaned = normalizeMobileNumber(rawInput);
  if (!cleaned) {
    return {
      valid: false,
      message: "Please provide a valid mobile number.",
    };
  }

  const digitsOnly = cleaned.replace(/\D/g, "");
  if (!cleaned.startsWith("+") && digitsOnly.length > MAX_MOBILE_DIGITS) {
    return {
      valid: false,
      message: "Mobile number cannot be more than 10 digits.",
    };
  }

  const parsed = parsePhoneNumberFromString(cleaned, defaultCountry);
  if (!parsed || !parsed.isValid()) {
    return {
      valid: false,
      message:
        "Please enter an original, valid SIM mobile number (10 digits, e.g. starting with 6-9 for India).",
    };
  }

  const nationalDigits = parsed.nationalNumber || "";
  if (nationalDigits.length > MAX_MOBILE_DIGITS) {
    return {
      valid: false,
      message: "Mobile number cannot be more than 10 digits.",
    };
  }

  if (parsed.country === "IN" && !/^[6-9]\d{9}$/.test(nationalDigits)) {
    return {
      valid: false,
      message:
        "Please enter an original, valid 10-digit Indian SIM mobile number (starting with 6, 7, 8, or 9).",
    };
  }

  const numberType = parsed.getType();
  if (!numberType || !VALID_SIM_NUMBER_TYPES.has(numberType)) {
    return {
      valid: false,
      message:
        "Only valid SIM mobile numbers are allowed (landline, toll-free, or VoIP numbers are not supported).",
    };
  }

  if (isFakeOrDummyDigits(nationalDigits)) {
    return {
      valid: false,
      message:
        "Please enter your real SIM card mobile number. Dummy or sequential numbers are not allowed.",
    };
  }

  return {
    valid: true,
    e164: parsed.number,
    nationalNumber: nationalDigits,
    country: parsed.country,
  };
};

const isValidMobileNumber = (mobile) => {
  return validateSimMobileNumber(mobile).valid;
};

module.exports = {
  MAX_MOBILE_DIGITS,
  normalizeMobileNumber,
  validateSimMobileNumber,
  isValidMobileNumber,
};
