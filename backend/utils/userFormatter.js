/**
 * Shared user profile formatter for auth & user endpoints.
 */
const formatAuthUser = (user) => {
  const idStr = user._id ? user._id.toString() : user.id || "";
  const fullName = user.fullName || user.name || "";
  return {
    id: idStr,
    _id: idStr,
    fullName,
    name: fullName,
    userId: user.userId,
    email: user.email || null,
    mobileNumber: user.mobileNumber || null,
    isEmailVerified: Boolean(user.isEmailVerified),
    isMobileVerified: Boolean(user.isMobileVerified),
    avatarUrl: user.avatarUrl || null,
    about: user.about || "Hey there! I am using TAVRA.",
    showLastSeen: user.showLastSeen !== false,
    showReadReceipts: user.showReadReceipts !== false,
    notificationsEnabled: user.notificationsEnabled !== false,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

module.exports = {
  formatAuthUser,
};
