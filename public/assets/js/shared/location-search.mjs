// Shared location matching for browser filters and the public directory API.
const DISTRICT_ALIASES = {
    Barishal: ['Barishal', 'Barisal'],
    Bogura: ['Bogura', 'Bogra'],
    'Chapai Nawabganj': ['Chapai Nawabganj', 'Chapainawabganj', 'Nawabganj'],
    Chattogram: ['Chattogram', 'Chittagong'],
    Cumilla: ['Cumilla', 'Comilla'],
    Jashore: ['Jashore', 'Jessore'],
    Moulvibazar: ['Moulvibazar', 'Maulvibazar']
};

export function getDistrictSearchAliases(district) {
    const name = String(district || '').trim();
    return DISTRICT_ALIASES[name] || [name];
}

export function normalizeLocationText(value) {
    return String(value || '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase()
        .replace(/[’']/g, '')
        .replace(/[^a-z0-9\u0980-\u09ff]+/g, ' ')
        .trim();
}

