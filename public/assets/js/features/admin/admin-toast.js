let toast;
let showFrame;
let dismissTimer;

export function showAdminSuccessToast(message) {
    if (!toast) {
        toast = document.createElement('div');
        toast.className = 'admin-success-toast';
        toast.setAttribute('role', 'status');
        document.body.append(toast);
    }

    cancelAnimationFrame(showFrame);
    clearTimeout(dismissTimer);
    toast.textContent = '';
    showFrame = requestAnimationFrame(() => {
        toast.textContent = message;
        dismissTimer = setTimeout(() => {
            toast.textContent = '';
        }, 4500);
    });
}
