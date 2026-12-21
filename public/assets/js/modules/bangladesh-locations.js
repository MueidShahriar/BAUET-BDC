// District names are adapted from Open Admin Data's Bangladesh administrative divisions dataset (CC BY 4.0).
// https://github.com/open-admin-data/bangladesh-administrative-divisions
export const BD_DISTRICT_GROUPS = [
    { division: 'Barishal', districts: ['Barguna', 'Barishal', 'Bhola', 'Jhalokati', 'Patuakhali', 'Pirojpur'] },
    { division: 'Chattogram', districts: ['Bandarban', 'Brahmanbaria', 'Chandpur', 'Chattogram', 'Cumilla', "Cox's Bazar", 'Feni', 'Khagrachhari', 'Lakshmipur', 'Noakhali', 'Rangamati'] },
    { division: 'Dhaka', districts: ['Dhaka', 'Faridpur', 'Gazipur', 'Gopalganj', 'Kishoreganj', 'Madaripur', 'Manikganj', 'Munshiganj', 'Narayanganj', 'Narsingdi', 'Rajbari', 'Shariatpur', 'Tangail'] },
    { division: 'Khulna', districts: ['Bagerhat', 'Chuadanga', 'Jashore', 'Jhenaidah', 'Khulna', 'Kushtia', 'Magura', 'Meherpur', 'Narail', 'Satkhira'] },
    { division: 'Mymensingh', districts: ['Jamalpur', 'Mymensingh', 'Netrokona', 'Sherpur'] },
    { division: 'Rajshahi', districts: ['Bogura', 'Joypurhat', 'Naogaon', 'Natore', 'Chapai Nawabganj', 'Pabna', 'Rajshahi', 'Sirajganj'] },
    { division: 'Rangpur', districts: ['Dinajpur', 'Gaibandha', 'Kurigram', 'Lalmonirhat', 'Nilphamari', 'Panchagarh', 'Rangpur', 'Thakurgaon'] },
    { division: 'Sylhet', districts: ['Habiganj', 'Moulvibazar', 'Sunamganj', 'Sylhet'] }
];

const DISTRICT_ALIASES = {
    Barishal: ['Barishal', 'Barisal'],
    Bogura: ['Bogura', 'Bogra'],
    'Chapai Nawabganj': ['Chapai Nawabganj', 'Chapainawabganj', 'Nawabganj'],
    Chattogram: ['Chattogram', 'Chittagong'],
    Cumilla: ['Cumilla', 'Comilla'],
    Jashore: ['Jashore', 'Jessore'],
    Moulvibazar: ['Moulvibazar', 'Maulvibazar']
};

export function populateDistrictSelect(select) {
    if (!select) return;
    const placeholder = select.querySelector('option[value=""]') || document.createElement('option');
    placeholder.value = '';
    if (!placeholder.textContent.trim()) placeholder.textContent = 'Select district';
    select.replaceChildren(placeholder);

    BD_DISTRICT_GROUPS.forEach(({ division, districts }) => {
        const group = document.createElement('optgroup');
        group.label = division;
        districts.forEach((district) => {
            const option = document.createElement('option');
            option.value = district;
            option.textContent = district;
            group.append(option);
        });
        select.append(group);
    });
}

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

export function formatCurrentLocation(upazila, district) {
    const cleanUpazila = String(upazila || '').replace(/[\r\n,]+/g, ' ').replace(/\s+/g, ' ').trim();
    const cleanDistrict = String(district || '').trim();
    return cleanUpazila ? `${cleanUpazila}, ${cleanDistrict}` : cleanDistrict;
}
