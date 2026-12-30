import { getCurrentLanguage } from '../../core/i18n/language-config.js?v=18';

const PROFILE_TEXT = {
  en: {
    completion: "Profile completion",
    gender: "Gender",
    profileSectionPersonal: "Personal & contact",
    profileSectionDonation: "Blood & donation",
    profileSectionCampus: "Campus & location",
    profileRecentDesc: "Your last recorded donation",
    profileAccountTitle: "Account Settings",
    profileAccountDesc: "Password and account controls",
    loginEmailTitle: "Login Email",
    changeEmail: "Change Email",
    newEmail: "New email",
    currentPassword: "Current password",
    cancelEmail: "Cancel",
    sendLink: "Send verification link",
    sending: "Sending…",
    emailHint: "Use Gmail or your BAUET student email.",
    emailInstructions: "Verify the new address before using it to sign in.",
    sameEmail: "Enter a different email address.",
    emailSent: "Check your new inbox for a verification link. After verification, sign in again with your new email if prompted.",
    emailUpdated: "Your login email has been updated.",
    emailSyncError: "Could not refresh your login email. Reload the page or sign in again.",
    emailFailed: "Could not send the verification link. Please try again.",
    passwordError: "The current password is incorrect.",
    emailInUse: "That email is already in use.",
    tooManyAttempts: "Too many attempts. Try again later.",
    partialSave: "Verification requested, but your other edits were not saved. Retry Save Changes.",
  },
  bn: {
    completion: "প্রোফাইলের পূর্ণতা",
    gender: "লিঙ্গ",
    profileSectionPersonal: "ব্যক্তিগত ও যোগাযোগ",
    profileSectionDonation: "রক্ত ও রক্তদান",
    profileSectionCampus: "ক্যাম্পাস ও অবস্থান",
    profileRecentDesc: "আপনার সর্বশেষ রক্তদানের তথ্য",
    profileAccountTitle: "অ্যাকাউন্ট সেটিংস",
    profileAccountDesc: "পাসওয়ার্ড ও অ্যাকাউন্ট নিয়ন্ত্রণ",
    loginEmailTitle: "লগইন ইমেইল",
    changeEmail: "ইমেইল পরিবর্তন",
    newEmail: "নতুন ইমেইল",
    currentPassword: "বর্তমান পাসওয়ার্ড",
    cancelEmail: "বাতিল",
    sendLink: "যাচাইয়ের লিংক পাঠান",
    sending: "পাঠানো হচ্ছে…",
    emailHint: "Gmail বা BAUET শিক্ষার্থী ইমেইল ব্যবহার করুন।",
    emailInstructions: "নতুন ইমেইল দিয়ে লগইন করার আগে ঠিকানাটি যাচাই করুন।",
    sameEmail: "অন্য একটি ইমেইল ঠিকানা দিন।",
    emailSent: "নতুন ইমেইলের ইনবক্সে পাঠানো লিংক দিয়ে ঠিকানা যাচাই করুন। প্রয়োজনে নতুন ইমেইল দিয়ে আবার লগইন করুন।",
    emailUpdated: "লগইন ইমেইল পরিবর্তন হয়েছে।",
    emailSyncError: "লগইন ইমেইল হালনাগাদ করা যায়নি। পেজ রিলোড করুন বা আবার লগইন করুন।",
    emailFailed: "যাচাইয়ের লিংক পাঠানো যায়নি। আবার চেষ্টা করুন।",
    passwordError: "বর্তমান পাসওয়ার্ড সঠিক নয়।",
    emailInUse: "এই ইমেইলটি ইতোমধ্যে ব্যবহৃত হচ্ছে।",
    tooManyAttempts: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
    partialSave: "যাচাইয়ের অনুরোধ পাঠানো হয়েছে, তবে অন্য পরিবর্তনগুলো সংরক্ষিত হয়নি। আবার সংরক্ষণ করুন।",
  },
};

function applyProfileText() {
  const text = PROFILE_TEXT[getCurrentLanguage()] || PROFILE_TEXT.en;
  document.querySelectorAll("[data-profile-i18n]").forEach((el) => {
    const value = text[el.dataset.profileI18n] || PROFILE_TEXT.en[el.dataset.profileI18n];
    if (value) el.textContent = value;
  });
}

function profileText(key) {
  return (PROFILE_TEXT[getCurrentLanguage()] || PROFILE_TEXT.en)[key];
}

export { profileText, applyProfileText };
