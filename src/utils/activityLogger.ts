// src/utils/activityLogger.ts
// Comprehensive User Activity Logger for TAVRA
// Clearly prints all user interactions, inputs, auth attempts, errors, and system events.

export type ActivityCategory =
  | 'NAV'
  | 'AUTH'
  | 'CHAT'
  | 'CALL'
  | 'INTERACTION'
  | 'SOCKET'
  | 'API'
  | 'SYSTEM'
  | 'ERROR';

const CATEGORY_TAGS: Record<ActivityCategory, string> = {
  NAV: '🧭 [NAVIGATION]',
  AUTH: '🔐 [AUTH]',
  CHAT: '💬 [CHAT]',
  CALL: '📞 [CALL]',
  INTERACTION: '👆 [INTERACTION]',
  SOCKET: '⚡ [SOCKET]',
  API: '🌐 [API]',
  SYSTEM: '⚙️ [SYSTEM]',
  ERROR: '❌ [ERROR]',
};

/**
 * Standard user activity log with timestamp and structured details.
 */
export function logUserActivity(
  category: ActivityCategory,
  action: string,
  details?: Record<string, any> | string | number | boolean | null
): void {
  const timestamp = new Date().toLocaleTimeString();
  const tag = CATEGORY_TAGS[category] || '📌 [ACTIVITY]';
  const header = `[USER ACTIVITY] ${tag} [${timestamp}] ${action}`;

  if (details !== undefined && details !== null) {
    console.log(header, details);
  } else {
    console.log(header);
  }
}

/**
 * Highlighted auth error logger - formats errors prominently so they are immediately visible.
 */
export function logAuthError(
  action:
    | 'LOGIN'
    | 'SIGNUP'
    | 'AUTH_CHECK'
    | 'VERIFY_EMAIL'
    | 'MOBILE_OTP_SEND'
    | 'MOBILE_OTP_VERIFY'
    | 'VERIFY_MOBILE',
  errorMessage: string,
  extraDetails?: Record<string, any>
): void {
  const timestamp = new Date().toLocaleTimeString();
  console.error(`🚨 [USER ACTIVITY] ❌ [${action} ERROR] [${timestamp}] ${errorMessage}`);
  if (extraDetails) {
    console.error(`[USER ACTIVITY] 📋 [${action} ERROR DETAILS]:`, extraDetails);
  }
}

/**
 * Highlighted auth success logger.
 */
export function logAuthSuccess(
  action:
    | 'LOGIN'
    | 'SIGNUP'
    | 'VERIFY_EMAIL'
    | 'MOBILE_OTP_SEND'
    | 'MOBILE_OTP_VERIFY'
    | 'VERIFY_MOBILE',
  message: string,
  extraDetails?: Record<string, any>
): void {
  const timestamp = new Date().toLocaleTimeString();
  console.log(`[USER ACTIVITY] ✅ [${action} SUCCESS] [${timestamp}] ${message}`, extraDetails || '');
}
