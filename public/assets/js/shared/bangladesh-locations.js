// District and upazila names are adapted from Open Admin Data's Bangladesh administrative divisions dataset (CC BY 4.0).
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

const BD_UPAZILAS_BY_DISTRICT = {
  "Barguna": [
    "Amtali",
    "Bamna",
    "Barguna Sadar",
    "Betagi",
    "Patharghata",
    "Taltali"
  ],
  "Barishal": [
    "Agailjhara",
    "Babuganj",
    "Bakerganj",
    "Banaripara",
    "Barishal Sadar (Kotwali)",
    "Gaurnadi",
    "Hijla",
    "Mehendiganj",
    "Muladi",
    "Ujirpur"
  ],
  "Bhola": [
    "Bhola Sadar",
    "Borhanuddin",
    "Charfasson",
    "Daulatkhan",
    "Lalmohan",
    "Monpura",
    "Tazumuddin"
  ],
  "Jhalokati": [
    "Jhalokathi Sadar",
    "Kanthalia",
    "Nalchhity",
    "Rajapur"
  ],
  "Patuakhali": [
    "Bauphal",
    "Dashmina",
    "Dumki",
    "Galachipa",
    "Kalapara",
    "Mirzaganj",
    "Patuakhali Sadar",
    "Rangabali"
  ],
  "Pirojpur": [
    "Bhandaria",
    "Indurkani",
    "Kawkhali",
    "Mathbaria",
    "Nazirpur",
    "Nesarabad (Swarupkathi)",
    "Pirojpur Sadar"
  ],
  "Bandarban": [
    "Alikadam",
    "Bandarban Sadar",
    "Lama",
    "Naikkhongchhari",
    "Rowangchhari",
    "Ruma",
    "Thanchi"
  ],
  "Brahmanbaria": [
    "Akhaura",
    "Ashuganj",
    "Banchharampur",
    "Bijoynagar",
    "Brahmanbaria Sadar",
    "Kasba",
    "Nabinagar",
    "Nasirnagar",
    "Sarail"
  ],
  "Chandpur": [
    "Chandpur Sadar",
    "Faridganj",
    "Haimchar",
    "Hajiganj",
    "Kachua",
    "Matlab Dakkhin",
    "Matlab Uttar",
    "Shahrasti"
  ],
  "Chattogram": [
    "Anwara",
    "Banshkhali",
    "Boalkhali",
    "Chandanaish",
    "Fatikchhari",
    "Hathazari",
    "Karnaphuli",
    "Lohagara",
    "Mirsarai",
    "Patiya",
    "Rangunia",
    "Raozan",
    "Sandwip",
    "Satkania",
    "Sitakunda"
  ],
  "Cumilla": [
    "Adarsha Sadar",
    "Barura",
    "Brahmanpara",
    "Burichang",
    "Chandina",
    "Chauddagram",
    "Daudkandi",
    "Debidwar",
    "Homna",
    "Laksam",
    "Lalmai",
    "Manoharganj",
    "Meghna",
    "Muradnagar",
    "Nangalkot",
    "Sadar Dakkhin",
    "Titas"
  ],
  "Cox's Bazar": [
    "Chakaria",
    "Coxs Bazar Sadar",
    "Eidgaon",
    "Kutubdia",
    "Maheshkhali",
    "Pekua",
    "Ramu",
    "Teknaf",
    "Ukhia"
  ],
  "Feni": [
    "Chhagalnaiya",
    "Daganbhuiyan",
    "Feni Sadar",
    "Fulgazi",
    "Parashuram",
    "Sonagazi"
  ],
  "Khagrachhari": [
    "Dighinala",
    "Guimara",
    "Khagrachhari Sadar",
    "Lakkhichhari",
    "Mahalchhari",
    "Manikchhari",
    "Matiranga",
    "Panchhari",
    "Ramgarh"
  ],
  "Lakshmipur": [
    "Kamalnagar",
    "Lakshmipur Sadar",
    "Raipur",
    "Ramganj",
    "Ramgati"
  ],
  "Noakhali": [
    "Begumganj",
    "Chatkhil",
    "Companiganj",
    "Hatiya",
    "Kabirhat",
    "Noakhali Sadar",
    "Senbag",
    "Sonaimuri",
    "Subarnachar"
  ],
  "Rangamati": [
    "Baghaichhari",
    "Barkal",
    "Belaichhari",
    "Jurachhari",
    "Kaptai",
    "Kawkhali",
    "Langadu",
    "Naniarchar",
    "Rajasthali",
    "Rangamati Sadar"
  ],
  "Dhaka": [
    "Dhamrai",
    "Dohar",
    "Keraniganj",
    "Nawabganj",
    "Savar"
  ],
  "Faridpur": [
    "Alfadanga",
    "Bhanga",
    "Boalmari",
    "Char Bhadrasan",
    "Faridpur Sadar",
    "Madhukhali",
    "Nagarkanda",
    "Sadarpur",
    "Saltha"
  ],
  "Gazipur": [
    "Gazipur Sadar",
    "Kaliakair",
    "Kaliganj",
    "Kapasia",
    "Sreepur"
  ],
  "Gopalganj": [
    "Gopalganj Sadar",
    "Kashiani",
    "Kotalipara",
    "Muksudpur",
    "Tungipara"
  ],
  "Kishoreganj": [
    "Austagram",
    "Bajitpur",
    "Bhairab",
    "Hossainpur",
    "Itna",
    "Karimganj",
    "Katiadi",
    "Kishoreganj Sadar",
    "Kuliarchar",
    "Mithamain",
    "Nikli",
    "Pakundia",
    "Tarail"
  ],
  "Madaripur": [
    "Dasar",
    "Kalkini",
    "Madaripur Sadar",
    "Rajoir",
    "Shibchar"
  ],
  "Manikganj": [
    "Daulatpur",
    "Ghior",
    "Harirampur",
    "Manikganj Sadar",
    "Saturia",
    "Shibalay",
    "Singair"
  ],
  "Munshiganj": [
    "Gazaria",
    "Louhajang",
    "Munshiganj Sadar",
    "Sirajdikhan",
    "Sreenagar",
    "Tongibari"
  ],
  "Narayanganj": [
    "Araihazar",
    "Bandar",
    "Narayanganj Sadar",
    "Rupganj",
    "Sonargaon"
  ],
  "Narsingdi": [
    "Belabo",
    "Manohardi",
    "Narsingdi Sadar",
    "Palash",
    "Raipura",
    "Shibpur"
  ],
  "Rajbari": [
    "Baliakandi",
    "Goalanda",
    "Kalukhali",
    "Pangsha",
    "Rajbari Sadar"
  ],
  "Shariatpur": [
    "Bhedarganj",
    "Damudya",
    "Gosairhat",
    "Naria",
    "Shariatpur Sadar",
    "Zajira"
  ],
  "Tangail": [
    "Basail",
    "Bhuanpur",
    "Delduar",
    "Dhanbari",
    "Ghatail",
    "Gopalpur",
    "Kalihati",
    "Madhupur",
    "Mirzapur",
    "Nagarpur",
    "Sakhipur",
    "Tangail Sadar"
  ],
  "Bagerhat": [
    "Bagerhat Sadar",
    "Chitalmari",
    "Fakirhat",
    "Kachua",
    "Mollahat",
    "Mongla",
    "Morelganj",
    "Rampal",
    "Sharankhola"
  ],
  "Chuadanga": [
    "Alamdanga",
    "Chuadanga Sadar",
    "Damurhuda",
    "Jibannagar"
  ],
  "Jashore": [
    "Abhaynagar",
    "Bagharpara",
    "Chaugachha",
    "Jashore Sadar",
    "Jhikargachha",
    "Keshabpur",
    "Manirampur",
    "Sharsha"
  ],
  "Jhenaidah": [
    "Harinakundu",
    "Jhenaidah Sadar",
    "Kaliganj",
    "Kotchandpur",
    "Maheshpur",
    "Shailkupa"
  ],
  "Khulna": [
    "Batiaghata",
    "Dacope",
    "Dighalia",
    "Dumuria",
    "Koyra",
    "Paikgachha",
    "Phultala",
    "Rupsa",
    "Terokhada"
  ],
  "Kushtia": [
    "Bheramara",
    "Daulatpur",
    "Khoksa",
    "Kumarkhali",
    "Kushtia Sadar",
    "Mirpur"
  ],
  "Magura": [
    "Magura Sadar",
    "Mohammadpur",
    "Shalikha",
    "Sreepur"
  ],
  "Meherpur": [
    "Gangni",
    "Meherpur Sadar",
    "Mujibnagar"
  ],
  "Narail": [
    "Kalia",
    "Lohagara",
    "Narail Sadar"
  ],
  "Satkhira": [
    "Ashashuni",
    "Debhata",
    "Kalaroa",
    "Kaliganj",
    "Satkhira Sadar",
    "Shyamnagar",
    "Tala"
  ],
  "Jamalpur": [
    "Bakshiganj",
    "Dewanganj",
    "Islampur",
    "Jamalpur Sadar",
    "Madarganj",
    "Melandaha",
    "Sarishabari"
  ],
  "Mymensingh": [
    "Bhaluka",
    "Dhobaura",
    "Fulbaria",
    "Fulpur",
    "Gafargaon",
    "Gouripur",
    "Haluaghat",
    "Ishwarganj",
    "Muktagachha",
    "Mymensingh Sadar",
    "Nandail",
    "Tarakanda",
    "Trishal"
  ],
  "Netrokona": [
    "Atpara",
    "Barhatta",
    "Durgapur",
    "Kalmakanda",
    "Kendua",
    "Khaliajuri",
    "Madan",
    "Mohanganj",
    "Netrakona Sadar",
    "Purbadhala"
  ],
  "Sherpur": [
    "Jhenaigati",
    "Nakla",
    "Nalitabari",
    "Sherpur Sadar",
    "Sreebardi"
  ],
  "Bogura": [
    "Adamdighi",
    "Bogura Sadar",
    "Dhunat",
    "Dupchachia",
    "Gabtali",
    "Kahaloo",
    "Nandigram",
    "Sariakandi",
    "Shajahanpur",
    "Sherpur",
    "Shibganj",
    "Sonatala"
  ],
  "Joypurhat": [
    "Akkelpur",
    "Joypurhat Sadar",
    "Kalai",
    "Khetlal",
    "Panchbibi"
  ],
  "Naogaon": [
    "Atrai",
    "Badalgachhi",
    "Dhamoirhat",
    "Mahadebpur",
    "Manda",
    "Naogaon Sadar",
    "Niamatpur",
    "Patnitala",
    "Porsha",
    "Raninagar",
    "Sapahar"
  ],
  "Natore": [
    "Bagatipara",
    "Baraigram",
    "Gurudaspur",
    "Lalpur",
    "Naldanga",
    "Natore Sadar",
    "Singra"
  ],
  "Chapai Nawabganj": [
    "Bholahat",
    "Chapainawabganj Sadar",
    "Gomastapur",
    "Nachole",
    "Shibganj"
  ],
  "Pabna": [
    "Atgharia",
    "Bera",
    "Bhangura",
    "Chatmohar",
    "Faridpur",
    "Ishwardi",
    "Pabna Sadar",
    "Santhia",
    "Sujanagar"
  ],
  "Rajshahi": [
    "Bagha",
    "Bagmara",
    "Charghat",
    "Durgapur",
    "Godagari",
    "Mohanpur",
    "Paba",
    "Puthia",
    "Tanore"
  ],
  "Sirajganj": [
    "Belkuchi",
    "Chouhali",
    "Kamarkhanda",
    "Kazipur",
    "Rayganj",
    "Shahjadpur",
    "Sirajganj Sadar",
    "Tarash",
    "Ullapara"
  ],
  "Dinajpur": [
    "Birampur",
    "Birganj",
    "Birol",
    "Bochaganj",
    "Chirirbandar",
    "Dinajpur Sadar",
    "Fulbari",
    "Ghoraghat",
    "Hakimpur",
    "Kaharole",
    "Khansama",
    "Nababganj",
    "Parbatipur"
  ],
  "Gaibandha": [
    "Fulchhari",
    "Gaibandha Sadar",
    "Gobindaganj",
    "Palashbari",
    "Sadullapur",
    "Saghata",
    "Sundarganj"
  ],
  "Kurigram": [
    "Bhurungamari",
    "Chilmari",
    "Kurigram Sadar",
    "Nageshwari",
    "Phulbari",
    "Rajarhat",
    "Rajibpur",
    "Roumari",
    "Ulipur"
  ],
  "Lalmonirhat": [
    "Aditmari",
    "Hatibandha",
    "Kaliganj",
    "Lalmonirhat Sadar",
    "Patgram"
  ],
  "Nilphamari": [
    "Dimla",
    "Domar",
    "Jaldhaka",
    "Kishoreganj",
    "Nilphamari Sadar",
    "Saidpur"
  ],
  "Panchagarh": [
    "Atowari",
    "Boda",
    "Debiganj",
    "Panchagarh Sadar",
    "Tetulia"
  ],
  "Rangpur": [
    "Badarganj",
    "Gangachara",
    "Kaunia",
    "Mithapukur",
    "Pirgachha",
    "Pirganj",
    "Rangpur Sadar",
    "Taraganj"
  ],
  "Thakurgaon": [
    "Baliadangi",
    "Haripur",
    "Pirganj",
    "Ranishankail",
    "Thakurgaon Sadar"
  ],
  "Habiganj": [
    "Ajmiriganj",
    "Bahubal",
    "Baniachong",
    "Chunarughat",
    "Habiganj Sadar",
    "Lakhai",
    "Madhabpur",
    "Nabiganj",
    "Shayestaganj"
  ],
  "Moulvibazar": [
    "Baralekha",
    "Juri",
    "Kamalganj",
    "Kulaura",
    "Moulvibazar Sadar",
    "Rajnagar",
    "Sreemangal"
  ],
  "Sunamganj": [
    "Bishwambharpur",
    "Chhatak",
    "Derai",
    "Dharmapasha",
    "Dowarabazar",
    "Jagannathpur",
    "Jamalganj",
    "Madhyanagar",
    "Shalla",
    "Shantiganj",
    "Sunamganj Sadar",
    "Tahirpur"
  ],
  "Sylhet": [
    "Balaganj",
    "Beanibazar",
    "Bishwanath",
    "Companiganj",
    "Dakkhin Surma",
    "Fenchuganj",
    "Golapganj",
    "Gowainghat",
    "Jaintapur",
    "Kanaighat",
    "Osmaninagar",
    "Sylhet Sadar",
    "Zakiganj"
  ]
};

const DISTRICT_ALIASES = {
    Barishal: ['Barishal', 'Barisal'],
    Bogura: ['Bogura', 'Bogra'],
    'Chapai Nawabganj': ['Chapai Nawabganj', 'Chapainawabganj', 'Nawabganj'],
    Chattogram: ['Chattogram', 'Chittagong'],
    Cumilla: ['Cumilla', 'Comilla'],
    Jashore: ['Jashore', 'Jessore'],
    Moulvibazar: ['Moulvibazar', 'Maulvibazar']
};

export function populateDistrictSuggestions(datalist) {
    if (!datalist) return;
    datalist.replaceChildren();
    const districts = BD_DISTRICT_GROUPS.flatMap(({ districts: names }) => names)
        .sort((left, right) => left.localeCompare(right, 'en', { sensitivity: 'base' }));
    districts.forEach((district) => {
        const option = document.createElement('option');
        option.value = district;
        datalist.append(option);
    });
}

export function getCanonicalDistrict(value) {
    const normalizedValue = normalizeLocationText(value);
    if (!normalizedValue) return '';
    const canonicalDistrict = BD_DISTRICT_GROUPS.flatMap(({ districts }) => districts)
        .find((district) => normalizeLocationText(district) === normalizedValue);
    if (canonicalDistrict) return canonicalDistrict;
    return Object.entries(DISTRICT_ALIASES)
        .find(([, aliases]) => aliases.some((alias) => normalizeLocationText(alias) === normalizedValue))?.[0] || '';
}

export function getCanonicalUpazila(value, district = '') {
    const normalizedValue = normalizeLocationText(value);
    if (!normalizedValue) return '';
    const canonicalDistrict = getCanonicalDistrict(district);
    const upazilas = canonicalDistrict
        ? (BD_UPAZILAS_BY_DISTRICT[canonicalDistrict] || [])
        : Object.values(BD_UPAZILAS_BY_DISTRICT).flat();
    return upazilas.find((upazila) => normalizeLocationText(upazila) === normalizedValue) || '';
}

export function populateUpazilaSuggestions(datalist, district = '') {
    if (!datalist) return;
    datalist.replaceChildren();
    const canonicalDistrict = getCanonicalDistrict(district);
    const upazilas = canonicalDistrict
        ? [...(BD_UPAZILAS_BY_DISTRICT[canonicalDistrict] || [])]
        : [...new Set(Object.values(BD_UPAZILAS_BY_DISTRICT).flat())];
    upazilas.sort((left, right) => left.localeCompare(right, 'en', { sensitivity: 'base' }));
    upazilas.forEach((upazila) => {
        const option = document.createElement('option');
        option.value = upazila;
        datalist.append(option);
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
