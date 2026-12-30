// Older registrations stored translated option labels instead of their values.
export function normalizeDonorGender(value) {
    switch (String(value ?? '').trim().toLowerCase()) {
        case 'মহিলা':
        case 'female': return 'Female';
        case 'পুরুষ':
        case 'male': return 'Male';
        case 'অন্যান্য':
        case 'other': return 'Other';
        default: return value;
    }
}
