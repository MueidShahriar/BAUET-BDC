import state from '../../core/state.js';
import { showModalMessage } from '../../shared/modals.js';
import { normalizeDonorId, getDonorIdNumber, getMaxDonorIdNumber, DONOR_ID_COUNTER_SEED } from '../../shared/utils.js?v=1';
import { t } from '../../core/i18n/language-ui.js?v=10';
import { getFriendlyAuthError } from './auth-errors.js?v=2';
import {
    formatCurrentLocation,
    getCanonicalDistrict,
    getCanonicalUpazila,
    populateDistrictSuggestions,
    populateUpazilaSuggestions
} from '../../shared/bangladesh-locations.js?v=4';

function getLocalDateInputValue(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function initJoinForm({ auth, database, ref, set, runTransaction, createUserWithEmailAndPassword }) {
    state.joinFeedbackEl = document.getElementById('join-feedback');

    function clearJoinFeedback() {
        if (!state.joinFeedbackEl) return;
        state.joinFeedbackEl.textContent = '';
        state.joinFeedbackEl.classList.add('hidden');
        state.joinFeedbackEl.classList.remove('join-feedback--success', 'join-feedback--error');
    }

    function setJoinFeedback(message, type = 'success') {
        if (!state.joinFeedbackEl || !message) return;
        state.joinFeedbackEl.textContent = message;
        state.joinFeedbackEl.classList.remove('hidden', 'join-feedback--success', 'join-feedback--error');
        state.joinFeedbackEl.classList.add(type === 'error' ? 'join-feedback--error' : 'join-feedback--success');
    }

    const joinForm = document.getElementById('join-form');
    const submitButton = document.getElementById('join-submit');
    const phoneInput = document.getElementById('phone');
    const emailInput = document.getElementById('email');
    const emailOtpInput = document.getElementById('email-otp');
    const emailOtpModal = document.getElementById('email-otp-modal');
    const emailOtpRecipient = document.getElementById('email-otp-recipient');
    const emailOtpFeedback = document.getElementById('email-otp-feedback');
    const verifyEmailOtpButton = document.getElementById('verify-email-otp');
    const resendEmailOtpButton = document.getElementById('resend-email-otp');
    const locationInput = document.getElementById('location');
    const locationDistrictInput = document.getElementById('location-district');
    const locationDistrictSuggestions = document.getElementById('location-district-suggestions');
    const locationUpazilaField = document.getElementById('location-upazila-field');
    const locationUpazilaInput = document.getElementById('location-upazila');
    const locationUpazilaSuggestions = document.getElementById('location-upazila-suggestions');
    const locationSummaryField = document.getElementById('location-summary-field');
    const phoneToast = document.getElementById('join-phone-toast');
    const phoneToastMessage = document.getElementById('join-phone-toast-message');
    let phoneToastTimeout;
    let isSubmitting = false;
    let otpPending = false;
    let pendingProfile = null;
    let verifiedOtpEmail = '';
    let otpSentEmail = '';
    let otpExpiryAt = 0;
    let otpResendAt = 0;
    let otpTimerInterval = 0;

    async function requestOtp(path, payload) {
        const localPreview = ['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname);
        const origins = localPreview
            ? [...new Set([window.location.origin, 'http://127.0.0.1:3010', 'http://localhost:3000'])]
            : [window.location.origin];
        let lastError;
        for (let index = 0; index < origins.length; index += 1) {
            const origin = origins[index];
            let response;
            try {
                response = await fetch(`${origin}${path}`, {
                    method: 'POST',
                    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    cache: 'no-store',
                    signal: AbortSignal.timeout(12000)
                });
            } catch (error) {
                lastError = error;
                continue;
            }
            const isJson = response.headers.get('content-type')?.includes('application/json');
            if (([404, 405].includes(response.status) || (response.ok && !isJson)) && index < origins.length - 1) {
                lastError = new Error(`OTP API is not available at ${origin}.`);
                continue;
            }
            const result = isJson ? await response.json().catch(() => null) : null;
            if (!response.ok) throw new Error(result?.error || `Email verification service returned HTTP ${response.status}. Please try again.`);
            if (result?.ok !== true) throw new Error('Email verification could not be confirmed. Please try again.');
            return result;
        }
        if (localPreview) {
            throw new Error('OTP API is unavailable in this preview. Start npm run dev:preview (port 3010) or npm start (port 3000), then try again.');
        }
        throw new Error(lastError?.message || 'Could not reach the email verification service. Check your connection and try again.');
    }

    function openOtpDialog(email) {
        if (emailOtpRecipient) emailOtpRecipient.textContent = email;
        if (emailOtpFeedback) emailOtpFeedback.textContent = '';
        emailOtpModal?.classList.remove('hidden');
        emailOtpModal?.classList.add('flex');
        window.setTimeout(() => emailOtpInput?.focus(), 0);
    }

    function formatOtpTime(seconds) {
        const safeSeconds = Math.max(0, seconds);
        return `${Math.floor(safeSeconds / 60).toString().padStart(2, '0')}:${(safeSeconds % 60).toString().padStart(2, '0')}`;
    }

    function updateOtpCountdown() {
        const remaining = Math.max(0, Math.ceil((otpExpiryAt - Date.now()) / 1000));
        const resendWait = Math.max(0, Math.ceil((otpResendAt - Date.now()) / 1000));
        if (resendEmailOtpButton) {
            resendEmailOtpButton.disabled = resendWait > 0 || otpPending;
            resendEmailOtpButton.textContent = resendWait > 0 ? `Resend code in ${formatOtpTime(resendWait)}` : 'Resend code';
        }
        if (otpExpiryAt && remaining === 0 && !otpPending) {
            otpExpiryAt = 0;
            if (emailOtpFeedback) emailOtpFeedback.textContent = 'This code expired. Request a new one to continue.';
        }
        if (!otpExpiryAt && resendWait === 0) {
            window.clearInterval(otpTimerInterval);
            otpTimerInterval = 0;
        }
    }

    function startOtpCountdown(email, expiresIn = 120) {
        window.clearInterval(otpTimerInterval);
        otpSentEmail = email;
        if (emailOtpInput) emailOtpInput.value = '';
        otpExpiryAt = Date.now() + Math.max(1, Number(expiresIn) || 120) * 1000;
        otpResendAt = Date.now() + 2 * 60 * 1000;
        updateOtpCountdown();
        otpTimerInterval = window.setInterval(updateOtpCountdown, 1000);
    }

    function stopOtpCountdown() {
        window.clearInterval(otpTimerInterval);
        otpTimerInterval = 0;
        otpExpiryAt = 0;
        otpResendAt = 0;
    }

    function closeOtpDialog() {
        emailOtpModal?.classList.add('hidden');
        emailOtpModal?.classList.remove('flex');
    }

    document.getElementById('email-otp-close')?.addEventListener('click', closeOtpDialog);
    document.getElementById('email-otp-backdrop')?.addEventListener('click', closeOtpDialog);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !emailOtpModal?.classList.contains('hidden')) closeOtpDialog();
    });

    emailInput?.addEventListener('input', () => {
        verifiedOtpEmail = '';
        otpSentEmail = '';
        if (emailOtpInput) emailOtpInput.value = '';
        stopOtpCountdown();
        closeOtpDialog();
    });

    populateDistrictSuggestions(locationDistrictSuggestions);
    let activeDistrict = getCanonicalDistrict(locationDistrictInput?.value);
    populateUpazilaSuggestions(locationUpazilaSuggestions, activeDistrict);
    function syncLocationFields() {
        const district = getCanonicalDistrict(locationDistrictInput?.value);
        const hasDistrict = Boolean(district);
        if (district !== activeDistrict) {
            if (locationUpazilaInput) {
                locationUpazilaInput.value = '';
                locationUpazilaInput.setCustomValidity('');
            }
            activeDistrict = district;
            populateUpazilaSuggestions(locationUpazilaSuggestions, district);
        }
        if (locationDistrictInput) {
            const districtValue = locationDistrictInput.value.trim();
            locationDistrictInput.setCustomValidity(districtValue && !district
                ? t('joinDistrictSuggestionRequired')
                : '');
        }
        if (locationUpazilaField) {
            locationUpazilaField.hidden = !hasDistrict;
            locationUpazilaField.classList.toggle('hidden', !hasDistrict);
            locationUpazilaField.setAttribute('aria-hidden', String(!hasDistrict));
        }
        if (locationSummaryField) {
            locationSummaryField.hidden = !hasDistrict;
            locationSummaryField.classList.toggle('hidden', !hasDistrict);
            locationSummaryField.setAttribute('aria-hidden', String(!hasDistrict));
        }
        if (locationInput) locationInput.disabled = !hasDistrict;
        if (locationUpazilaInput) {
            locationUpazilaInput.disabled = !hasDistrict;
            locationUpazilaInput.required = hasDistrict;
            const upazilaValue = locationUpazilaInput.value.trim();
            const upazila = getCanonicalUpazila(upazilaValue, district);
            locationUpazilaInput.setCustomValidity(upazilaValue && hasDistrict && !upazila
                ? t('joinUpazilaSuggestionRequired')
                : '');
            if (!hasDistrict) {
                locationUpazilaInput.value = '';
                locationUpazilaInput.setCustomValidity('');
            }
        }
        if (locationInput) {
            const upazila = getCanonicalUpazila(locationUpazilaInput?.value, district);
            locationInput.value = formatCurrentLocation(upazila || locationUpazilaInput?.value, district || locationDistrictInput?.value);
        }
    }
    locationDistrictInput?.addEventListener('input', syncLocationFields);
    locationDistrictInput?.addEventListener('change', syncLocationFields);
    locationUpazilaInput?.addEventListener('input', syncLocationFields);
    locationUpazilaInput?.addEventListener('change', syncLocationFields);
    locationDistrictInput?.addEventListener('invalid', () => {
        locationDistrictInput.setCustomValidity(locationDistrictInput.value.trim()
            ? t('joinDistrictSuggestionRequired')
            : t('joinDistrictRequired'));
    });
    locationUpazilaInput?.addEventListener('invalid', () => {
        locationUpazilaInput.setCustomValidity(locationUpazilaInput.value.trim()
            ? t('joinUpazilaSuggestionRequired')
            : t('joinUpazilaRequired'));
    });
    syncLocationFields();

    function hidePhoneToast() {
        window.clearTimeout(phoneToastTimeout);
        phoneToast?.classList.remove('show');
        phoneToast?.setAttribute('aria-hidden', 'true');
    }

    function showPhoneToast(message) {
        if (!phoneToast || !phoneToastMessage) {
            setJoinFeedback(message, 'error');
            return;
        }
        window.clearTimeout(phoneToastTimeout);
        phoneToastMessage.textContent = message;
        phoneToast.setAttribute('aria-hidden', 'false');
        phoneToast.classList.add('show');
        phoneToastTimeout = window.setTimeout(hidePhoneToast, 3500);
    }

    phoneInput?.addEventListener('input', () => {
        const digitCount = phoneInput.value.replace(/\D/g, '').length;
        const previousDigitCount = Number(phoneInput.dataset.previousDigitCount || 0);
        if (digitCount > 11 && previousDigitCount <= 11) {
            showPhoneToast('Phone number cannot exceed 11 digits.');
        } else if (digitCount <= 11) {
            hidePhoneToast();
        }
        phoneInput.dataset.previousDigitCount = String(digitCount);
    });

    phoneInput?.addEventListener('invalid', (event) => {
        event.preventDefault();
        showPhoneToast('Phone number must contain exactly 11 digits.');
    });

    const passwordToggles = Array.from(joinForm?.querySelectorAll('[data-password-target]') || []);
    function syncPasswordToggle(toggle) {
        const passwordInput = document.getElementById(toggle.dataset.passwordTarget);
        if (!passwordInput) return;

        const isVisible = passwordInput.type === 'text';
        const labelKey = isVisible ? 'loginHidePassword' : 'loginShowPassword';
        const label = t(labelKey);
        toggle.dataset.i18n = labelKey;
        toggle.title = label;
        toggle.setAttribute('aria-label', label);
        toggle.setAttribute('aria-pressed', isVisible ? 'true' : 'false');
        toggle.querySelector('i')?.classList.toggle('fa-eye', !isVisible);
        toggle.querySelector('i')?.classList.toggle('fa-eye-slash', isVisible);
    }

    passwordToggles.forEach((toggle) => {
        const passwordInput = document.getElementById(toggle.dataset.passwordTarget);
        if (!passwordInput) return;

        syncPasswordToggle(toggle);

        toggle.addEventListener('click', () => {
            const isHidden = passwordInput.type === 'password';
            passwordInput.type = isHidden ? 'text' : 'password';
            syncPasswordToggle(toggle);
        });
    });
    window.addEventListener('languageChanged', () => passwordToggles.forEach(syncPasswordToggle));

    const lastDonateDateInput = document.getElementById('lastDonateDate');
    if (lastDonateDateInput) {
        lastDonateDateInput.max = getLocalDateInputValue();
    }

    joinForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isSubmitting || otpPending) return;
        clearJoinFeedback();
        const fd = new FormData(joinForm);
        const email = fd.get('email')?.toString().trim();
        const password = fd.get('password')?.toString();
        const confirm = fd.get('confirmPassword')?.toString();
        const gender = fd.get('gender')?.toString();
        const districtValue = fd.get('locationDistrict')?.toString().trim();
        const district = getCanonicalDistrict(districtValue);
        const upazilaValue = fd.get('locationUpazila')?.toString().trim();
        const upazila = getCanonicalUpazila(upazilaValue, district);
        const isPhoneHidden = gender === 'Female';
        const donorData = {
            fullName: fd.get('fullName')?.toString().trim(),
            phone: fd.get('phone')?.toString().trim(),
            bloodGroup: fd.get('bloodGroup')?.toString().trim(),
            location: formatCurrentLocation(upazila, district),
            lastDonateDate: fd.get('lastDonateDate')?.toString() || '',
            role: 'member',
            gender: gender || 'Other',
            isPhoneHidden: isPhoneHidden
        };
        if (!donorData.fullName || donorData.fullName.length < 3) { setJoinFeedback('Please enter your full name (minimum 3 characters).', 'error'); return; }
        if (!email) { setJoinFeedback('Please provide a valid email address.', 'error'); return; }
        const allowedEmailRegex = /^[a-zA-Z0-9._%+-]+@(gmail\.com|std\.bauet\.ac\.bd)$/i;
        if (!allowedEmailRegex.test(email)) { setJoinFeedback('Only @gmail.com or @std.bauet.ac.bd email addresses are accepted.', 'error'); return; }
        if (!donorData.bloodGroup) { setJoinFeedback('Please select your blood group to help matches find you.', 'error'); return; }
        const digitsOnly = donorData.phone.replace(/\D/g, '');
        if (digitsOnly.length !== 11) {
            showPhoneToast(digitsOnly.length > 11
                ? 'Phone number cannot exceed 11 digits.'
                : 'Phone number must contain exactly 11 digits.');
            phoneInput?.focus();
            return;
        }
        hidePhoneToast();
        donorData.phone = digitsOnly;
        if (!district) {
            setJoinFeedback(districtValue ? t('joinDistrictSuggestionRequired') : t('joinDistrictRequired'), 'error');
            locationDistrictInput?.focus();
            return;
        }
        if (!upazila) {
            setJoinFeedback(upazilaValue ? t('joinUpazilaSuggestionRequired') : t('joinUpazilaRequired'), 'error');
            locationUpazilaInput?.focus();
            return;
        }
        if (!donorData.location || donorData.location.length < 3) {
            setJoinFeedback(t('joinDistrictRequired'), 'error');
            locationDistrictInput?.focus();
            return;
        }
        if (donorData.lastDonateDate) {
            const selectedDate = donorData.lastDonateDate.trim();
            const dateParts = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(selectedDate);
            const lastDonation = dateParts ? new Date(`${selectedDate}T00:00:00`) : null;
            const isValidDate = Boolean(lastDonation && !Number.isNaN(lastDonation.getTime())
                && lastDonation.getFullYear() === Number(dateParts[1])
                && lastDonation.getMonth() + 1 === Number(dateParts[2])
                && lastDonation.getDate() === Number(dateParts[3]));
            if (!isValidDate || selectedDate > getLocalDateInputValue()) {
                setJoinFeedback('Last donation date cannot be in the future.', 'error');
                return;
            }
        }
        if (!password || !confirm) { setJoinFeedback('Please set and confirm your password.', 'error'); return; }
        if (password !== confirm) { setJoinFeedback('Passwords do not match. Please re-enter them.', 'error'); return; }
        if (password.length < 6) { setJoinFeedback('Password must be at least 6 characters.', 'error'); return; }

        const normalizedEmail = email.toLowerCase();
        if (verifiedOtpEmail !== normalizedEmail) {
            const shouldSendOtp = otpSentEmail !== normalizedEmail || Date.now() >= otpResendAt;
            otpPending = true;
            if (submitButton) submitButton.disabled = true;
            openOtpDialog(normalizedEmail);
            if (emailOtpFeedback) emailOtpFeedback.textContent = shouldSendOtp
                ? 'Sending verification code...'
                : 'Enter the code sent to your email.';
            if (shouldSendOtp && resendEmailOtpButton) resendEmailOtpButton.disabled = true;
            if (shouldSendOtp && verifyEmailOtpButton) verifyEmailOtpButton.disabled = true;
            try {
                if (shouldSendOtp) {
                    const result = await requestOtp('/api/signup-otp/send', { email: normalizedEmail, name: donorData.fullName });
                    if (emailInput.value.trim().toLowerCase() !== normalizedEmail) return;
                    startOtpCountdown(normalizedEmail, result.expiresIn);
                    if (emailOtpFeedback) emailOtpFeedback.textContent = 'A verification code was sent.';
                }
            } catch (error) {
                if (emailOtpFeedback) emailOtpFeedback.textContent = error.message;
            } finally {
                otpPending = false;
                if (submitButton) submitButton.disabled = false;
                if (shouldSendOtp && verifyEmailOtpButton) verifyEmailOtpButton.disabled = false;
                updateOtpCountdown();
            }
            return;
        }

        isSubmitting = true;
        if (submitButton) submitButton.disabled = true;
        let accountCreated = false;
        try {
            // Retry an unfinished profile save only for the account created by this form.
            if (pendingProfile?.uid !== auth.currentUser?.uid || pendingProfile?.email !== normalizedEmail) {
                const { user } = await createUserWithEmailAndPassword(auth, email, password);
                pendingProfile = { uid: user.uid, email: normalizedEmail, createdAt: new Date().toISOString() };
            }
            accountCreated = true;
            const { uid, createdAt } = pendingProfile;
            if (!pendingProfile.donorId) {
                const counterRef = ref(database, 'stats/donorIdCounter');
                const result = await runTransaction(counterRef, (current) => {
                    const currentNum = getDonorIdNumber(current);
                    const counterCurrent = Number.isFinite(currentNum) ? currentNum : DONOR_ID_COUNTER_SEED;
                    const existingMax = getMaxDonorIdNumber(state.donorsList);
                    return Math.max(counterCurrent, existingMax, DONOR_ID_COUNTER_SEED) + 1;
                });
                if (!result.committed) throw new Error('Failed to allocate donor ID');
                pendingProfile.donorId = normalizeDonorId(result.snapshot.val());
            }
            await set(ref(database, 'donors/' + uid), {
                ...donorData,
                donorId: pendingProfile.donorId,
                totalDonations: 0,
                email,
                createdAt
            });
            pendingProfile = null;
            joinForm.reset();
            verifiedOtpEmail = '';
            otpSentEmail = '';
            if (emailOtpInput) emailOtpInput.value = '';
            closeOtpDialog();
            syncLocationFields();
            if (auth.currentUser?.uid === uid) {
                window.location.replace(new URL('../../../../pages/profile.html', import.meta.url));
            } else {
                setJoinFeedback('Your donor profile was created. Sign in with your new account to open it.');
            }
        } catch (error) {
            console.error('Join form submission failed:', error);
            if (accountCreated) {
                setJoinFeedback('An error occurred while saving your profile data. Please try again.', 'error');
                showModalMessage('success-modal', 'An error occurred while saving your profile data.', 'Error');
            } else {
                const message = getFriendlyAuthError(error, 'signup');
                setJoinFeedback(message, 'error');
                showModalMessage('success-modal', message, t('authRegistrationFailedTitle'));
            }
        } finally {
            isSubmitting = false;
            if (submitButton) submitButton.disabled = false;
        }
    });

    verifyEmailOtpButton?.addEventListener('click', async () => {
        if (otpPending) return;
        const email = emailInput?.value.trim().toLowerCase();
        const otp = emailOtpInput?.value.trim();
        if (!/^\d{6}$/.test(otp || '')) {
            if (emailOtpFeedback) emailOtpFeedback.textContent = 'Enter the six-digit code from your email.';
            emailOtpInput?.focus();
            return;
        }
        otpPending = true;
        verifyEmailOtpButton.disabled = true;
        try {
            await requestOtp('/api/signup-otp/verify', { email, otp });
            verifiedOtpEmail = email;
            stopOtpCountdown();
            closeOtpDialog();
            otpPending = false;
            joinForm?.requestSubmit();
        } catch (error) {
            if (emailOtpFeedback) emailOtpFeedback.textContent = error.message;
            emailOtpInput?.focus();
        } finally {
            otpPending = false;
            verifyEmailOtpButton.disabled = false;
        }
    });

    resendEmailOtpButton?.addEventListener('click', async () => {
        if (otpPending) return;
        const email = emailInput?.value.trim().toLowerCase();
        if (!email) return;
        otpPending = true;
        resendEmailOtpButton.disabled = true;
        try {
            const result = await requestOtp('/api/signup-otp/send', { email, name: document.getElementById('fullName')?.value.trim() });
            if (emailInput.value.trim().toLowerCase() !== email) return;
            if (emailOtpFeedback) emailOtpFeedback.textContent = 'A new verification code was sent.';
            startOtpCountdown(email, result.expiresIn);
            emailOtpInput?.focus();
        } catch (error) {
            if (emailOtpFeedback) emailOtpFeedback.textContent = error.message;
        } finally {
            otpPending = false;
            updateOtpCountdown();
        }
    });

}
