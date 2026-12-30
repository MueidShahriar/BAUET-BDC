import { getPageHref, getContactHref, normalizeQuestionForKB } from './helpers.js';

const SITE_LINKS = {
    about: getPageHref('about.html'),
    guide: getPageHref('donationGuide.html'),
    events: getPageHref('events.html'),
    join: getPageHref('join.html'),
    search: getPageHref('search.html'),
    profile: getPageHref('profile.html'),
    contact: getContactHref()
};
const KNOWLEDGE_BASE = [

    { keywords: ['hello', 'hi', 'hey', 'good morning', 'good evening', 'good night', 'howdy', 'sup', 'yo'],
      answer: 'Hello! 👋 I\'m your Blood Donation Assistant. I can help you with blood donation info — eligibility, blood types, preparation tips, health advice, and much more. Ask me anything!',
            answerBn: 'হ্যালো! 👋 আমি আপনার রক্তদান সহকারী। আমি রক্তদান সম্পর্কে সাহায্য করতে পারি — যোগ্যতা, রক্তের গ্রুপ, প্রস্তুতির টিপস, স্বাস্থ্য পরামর্শ এবং আরও অনেক কিছু। যেকোনো প্রশ্ন করুন!',
            answerBl: 'Hi! 👋 Ami Blood Donation Assistant. Blood donation info, eligibility, blood group, preparation tips, health advice—sob niye help korte pari. Je kono question korun!' },
    { keywords: ['assalamu', 'salam', 'আসসালামু', 'সালাম', 'ওয়ালাইকুম'],
      answer: 'Wa Alaikum Assalam! 🙏 I\'m your Blood Donation Assistant. How can I help you today?',
            answerBn: 'ওয়ালাইকুম আসসালাম! 🙏 আমি আপনার রক্তদান সহকারী। আজ কীভাবে সাহায্য করতে পারি?',
            answerBl: 'Walaikum assalam! 🙏 Ami Blood Donation Assistant. Aj kivabe help korte pari?' },
    { keywords: ['হ্যালো', 'হাই', 'হেই', 'শুভ সকাল', 'শুভ সন্ধ্যা', 'কেমন আছ', 'কেমন আছেন', 'কি খবর', 'কি অবস্থা'],
      answer: 'Hello! 👋 I\'m your Blood Donation Assistant. How can I assist you?',
            answerBn: 'হ্যালো! 👋 আমি আপনার রক্তদান সহকারী। কীভাবে সাহায্য করতে পারি?',
            answerBl: 'Hello! 👋 Ami Blood Donation Assistant. Kivabe help korte pari?' },
    { keywords: ['how are you', 'how r u', 'hows it going', 'whats up'],
      answer: 'I\'m doing great, thanks for asking! 😊 I\'m always ready to help with blood donation questions. What would you like to know?',
            answerBn: 'আমি ভালো আছি, ধন্যবাদ! 😊 রক্তদান সম্পর্কে যেকোনো প্রশ্ন করুন।',
            answerBl: 'Bhalo achi, thanks! 😊 Blood donation niye je kono question thakle bolun.' },
    { keywords: ['ভালো আছি', 'ভাল আছি', 'আলহামদুলিল্লাহ'],
      answer: 'Great to hear! How can I help you with blood donation today?',
            answerBn: 'শুনে ভালো লাগলো! আজ রক্তদান নিয়ে কী জানতে চান?',
            answerBl: 'Shune bhalo laglo! Aj blood donation niye ki jante chan?' },


        { keywords: ['who are you', 'who r u', 'who are u', 'আপনি কে', 'তুমি কে', 'কে তুমি'],
            answer: 'I am BAUET Blood Donation Assistant.',
            answerBn: 'আমি BAUET Blood Donation Assistant।',
            answerBl: 'Ami BAUET Blood Donation Assistant.' },
        { keywords: ['what can you do', 'what do you do', 'can you do', 'আপনি কি করতে পারেন', 'তুমি কি করতে পারো'],
            answer: 'I can help with donor search, blood donation information, and website guidance.',
            answerBn: 'আমি ডোনার খোঁজা, রক্তদান সম্পর্কিত তথ্য এবং ওয়েবসাইট নির্দেশনায় সাহায্য করতে পারি।',
            answerBl: 'Ami donor search, blood donation info ebong website guidance e help korte pari.' },


    { keywords: ['thank', 'thanks', 'thx', 'ty', 'appreciate'],
      answer: 'You\'re welcome! 😊 If you have more questions about blood donation, feel free to ask. Remember — every donation can save up to 3 lives! ❤️',
            answerBn: 'স্বাগতম! 😊 রক্তদান নিয়ে আরও প্রশ্ন থাকলে জিজ্ঞাসা করুন। মনে রাখবেন — একটি রক্তদানে ৩টি জীবন বাঁচতে পারে! ❤️',
            answerBl: 'Welcome! 😊 Blood donation niye aro question thakle bolun. Mone rakhben—ekta donation diye 3 ta jibon bachte pare! ❤️' },
    { keywords: ['ধন্যবাদ', 'ধন্যবাদ', 'শুক্রিয়া', 'জাযাকাল্লাহ'],
      answer: 'You\'re welcome! ❤️',
            answerBn: 'আপনাকেও ধন্যবাদ! 😊 রক্তদান নিয়ে আরও কিছু জানতে চাইলে নির্দ্বিধায় জিজ্ঞাসা করুন। ❤️',
            answerBl: 'Apnakeo thanks! 😊 Blood donation niye aro kichu jante chaile nirdidhay bolun. ❤️' },


    { keywords: ['who can donate', 'eligible', 'eligibility', 'can i donate', 'requirements', 'criteria', 'qualify'],
    answer: 'Generally, anyone aged 18–65, weighing at least 50 kg (110 lbs), and in good health can donate blood. You must not have donated within the last 4 months. Conditions like recent surgery, pregnancy, certain medications, or chronic illnesses may temporarily or permanently defer you.',
    answerBn: 'সাধারণত ১৮-৬৫ বছর বয়সী, কমপক্ষে ৫০ কেজি ওজনের এবং সুস্থ যেকোনো ব্যক্তি রক্তদান করতে পারেন। শেষ রক্তদানের পর কমপক্ষে ৪ মাস অপেক্ষা করতে হবে। সাম্প্রতিক অস্ত্রোপচার, গর্ভাবস্থা, কিছু ওষুধ বা দীর্ঘস্থায়ী রোগ সাময়িক বা স্থায়ীভাবে বাধা হতে পারে।',
    answerBl: 'Generally 18-65 age, weight 50kg+, ebong healthy hole blood donate kora jay. Last donation theke 4 months gap lagbe. Surgery/pregnancy/medication/long-term illness thakle temporarily wait korte hoy.' },
    { keywords: ['কে দিতে পারে', 'যোগ্যতা', 'রক্তদান করতে পারব', 'রক্ত দিতে পারবো', 'আমি কি দিতে পারি', 'কি কি লাগে', 'শর্ত'],
    answer: 'Anyone aged 18-65, at least 50 kg, and in good health can donate. Must wait 4 months between whole blood donations.',
    answerBn: '১৮-৬৫ বছর বয়সী, কমপক্ষে ৫০ কেজি ওজনের এবং সুস্থ যেকোনো ব্যক্তি রক্তদান করতে পারেন। দুটি রক্তদানের মধ্যে কমপক্ষে ৪ মাস বিরতি থাকতে হবে।' },


    { keywords: ['blood type', 'blood group', 'types of blood', 'how many blood groups', 'blood groups list'],
      answer: 'There are 8 main blood types: A+, A-, B+, B-, O+, O-, AB+, AB-. These are determined by the ABO system and the Rh factor. O- is the universal donor (can give to all), and AB+ is the universal recipient (can receive from all).',
            answerBn: '৮টি প্রধান রক্তের গ্রুপ আছে: A+, A-, B+, B-, O+, O-, AB+, AB-। এগুলো ABO সিস্টেম এবং Rh ফ্যাক্টর দ্বারা নির্ধারিত হয়। O- হলো সার্বজনীন দাতা (সবাইকে দিতে পারে) এবং AB+ হলো সার্বজনীন গ্রহীতা (সবার থেকে নিতে পারে)।',
            answerBl: '8 ta main blood group: A+, A-, B+, B-, O+, O-, AB+, AB-. O- universal donor, AB+ universal recipient.' },
    { keywords: ['রক্তের গ্রুপ', 'ব্লাড গ্রুপ', 'কত ধরনের রক্ত', 'গ্রুপ কয়টি', 'রক্তের প্রকার'],
      answer: 'There are 8 blood types: A+, A-, B+, B-, O+, O-, AB+, AB-.',
      answerBn: '৮টি প্রধান রক্তের গ্রুপ: A+, A-, B+, B-, O+, O-, AB+, AB-। O- সার্বজনীন দাতা এবং AB+ সার্বজনীন গ্রহীতা।' },


    { keywords: ['how often', 'frequency', 'how many times', 'gap between', 'interval', 'কতদিন পর', 'কতবার', 'বিরতি'],
    answer: 'You can donate whole blood every 4 months. Platelet donations can be made every 7 days, up to 24 times a year. Double red cell donations can be made every 168 days.',
    answerBn: 'প্রতি ৪ মাস পর পর সম্পূর্ণ রক্তদান করা যায়। প্লেটলেট দান প্রতি ৭ দিনে করা যায়, বছরে সর্বোচ্চ ২৪ বার। ডাবল রেড সেল দান প্রতি ১৬৮ দিনে করা যায়।' },


    { keywords: ['benefits', 'why donate', 'advantage', 'good for health', 'healthy', 'কেন দেব', 'উপকারিতা', 'সুবিধা', 'লাভ'],
      answer: 'Blood donation has many benefits: saves up to 3 lives per donation, stimulates new blood cell production, reduces iron overload, provides a free health checkup, may lower heart disease risk, and gives a great sense of fulfillment! 💪',
      answerBn: 'রক্তদানের অনেক উপকারিতা রয়েছে: একটি দানে ৩টি জীবন বাঁচে, নতুন রক্তকোষ তৈরি হয়, অতিরিক্ত আয়রন কমে, বিনামূল্যে স্বাস্থ্য পরীক্ষা হয়, হৃদরোগের ঝুঁকি কমতে পারে এবং মানসিক প্রশান্তি পাওয়া যায়! 💪' },


    { keywords: ['prepare', 'before donat', 'preparation', 'what to do before', 'tips before', 'প্রস্তুতি', 'কি করব আগে', 'দানের আগে'],
      answer: 'Before donating: 1) Eat a healthy meal 2-3 hours before, 2) Drink plenty of water (at least 500ml extra), 3) Avoid fatty foods, 4) Get good sleep, 5) Bring a valid ID, 6) Wear comfortable clothing. Avoid alcohol for 24 hours.',
            answerBn: 'রক্তদানের আগে: ১) ২-৩ ঘণ্টা আগে পুষ্টিকর খাবার খান, ২) প্রচুর পানি পান করুন (কমপক্ষে ৫০০মিলি অতিরিক্ত), ৩) চর্বিযুক্ত খাবার এড়িয়ে চলুন, ৪) ভালো ঘুম নিন, ৫) বৈধ পরিচয়পত্র নিন, ৬) আরামদায়ক পোশাক পরুন। ২৪ ঘণ্টা আগে মদ্যপান এড়িয়ে চলুন।',
            answerBl: 'Donation er age: 2-3 ghonta age bhalo khabar, extra pani, fatty food avoid, bhalo ghum, valid ID, comfortable dress. Alcohol 24 ghonta avoid.' },
    { keywords: ['donation tips', 'blood donation tips', 'donation advice', 'give me tips', 'tips for donation', 'tips', 'রক্তদানের টিপস', 'পরামর্শ'],
      answer: 'Here are some practical donation tips: 1) Sleep well the night before, 2) Eat a balanced meal 2-3 hours before donating, 3) Drink extra water, 4) Avoid oily food and alcohol, 5) Wear a shirt with sleeves that roll up easily, 6) Rest for 10-15 minutes after donating, 7) Drink fluids and avoid heavy exercise for the rest of the day.',
            answerBn: 'রক্তদানের জন্য কিছু দরকারি টিপস: ১) আগের রাতে ভালো ঘুমান, ২) দানের ২-৩ ঘণ্টা আগে হালকা ও পুষ্টিকর খাবার খান, ৩) বেশি পানি পান করুন, ৪) তেলযুক্ত খাবার ও অ্যালকোহল এড়িয়ে চলুন, ৫) সহজে গোটানো যায় এমন জামা পরুন, ৬) দানের পর ১০-১৫ মিনিট বিশ্রাম নিন, ৭) সারা দিন বেশি তরল পান করুন এবং ভারী ব্যায়াম এড়িয়ে চলুন।',
            answerBl: 'Donation er jonno kichu useful tips: 1) Age raat e bhalo ghum, 2) 2-3 ghonta age healthy khabar, 3) Beshi pani, 4) Oily food ar alcohol avoid, 5) Easy sleeve er dress porun, 6) Donation er por 10-15 min rest, 7) Sara din fluid nin ar heavy exercise avoid korun.' },


    { keywords: ['after donat', 'post donation', 'after giving blood', 'side effects', 'what to do after', 'দানের পরে', 'পরে কি করব', 'পার্শ্বপ্রতিক্রিয়া'],
      answer: 'After donating: 1) Rest 10-15 minutes, 2) Drink extra fluids for 24-48 hours, 3) Avoid heavy lifting for 24 hours, 4) Keep bandage on for 4+ hours, 5) Eat iron-rich foods. Minor dizziness is normal and temporary.',
            answerBn: 'রক্তদানের পরে: ১) ১০-১৫ মিনিট বিশ্রাম নিন, ২) ২৪-৪৮ ঘণ্টা বেশি তরল পান করুন, ৩) ২৪ ঘণ্টা ভারী কাজ এড়িয়ে চলুন, ৪) ব্যান্ডেজ ৪+ ঘণ্টা রাখুন, ৫) আয়রন সমৃদ্ধ খাবার খান। হালকা মাথা ঘোরা স্বাভাবিক এবং সাময়িক।',
            answerBl: 'Donation er pore 10-15 min rest, 24-48 ghonta beshi pani, 24 ghonta heavy lifting avoid, bandage 4+ hour, iron-rich food. Halka dizziness normal.' },


    { keywords: ['how long', 'duration', 'time take', 'how much time', 'কতক্ষণ', 'সময় লাগে'],
      answer: 'The actual blood draw takes about 8-10 minutes. Including registration, screening, and rest, the whole process takes about 45-60 minutes.',
      answerBn: 'প্রকৃত রক্ত নেওয়া হয় ৮-১০ মিনিটে। নিবন্ধন, পরীক্ষা এবং বিশ্রামসহ পুরো প্রক্রিয়ায় প্রায় ৪৫-৬০ মিনিট সময় লাগে।' },


    { keywords: ['pain', 'hurt', 'painful', 'needle', 'does it hurt', 'ব্যথা', 'কষ্ট', 'সুই', 'ব্যথা হয়'],
      answer: 'You\'ll feel a brief pinch when the needle is inserted, but it\'s generally not painful. Most donors say it\'s much easier than expected! If you feel discomfort, let the staff know immediately.',
      answerBn: 'সুই ঢোকানোর সময় সামান্য চিমটির মতো লাগবে, কিন্তু সাধারণত ব্যথা হয় না। বেশিরভাগ দাতা বলেন এটি তাদের ধারণার চেয়ে অনেক সহজ! অস্বস্তি হলে কর্মীদের জানান।' },


    { keywords: ['universal donor', 'universal recipient', 'O negative', 'AB positive', 'সার্বজনীন দাতা', 'সার্বজনীন গ্রহীতা'],
      answer: 'O- (O negative) is the universal donor — can give red blood cells to anyone. AB+ (AB positive) is the universal recipient — can receive from any blood type. In emergencies, O- is used when the patient\'s blood type is unknown.',
      answerBn: 'O- (ও নেগেটিভ) হলো সার্বজনীন দাতা — যেকোনো রক্তের গ্রুপকে দিতে পারে। AB+ (এবি পজিটিভ) হলো সার্বজনীন গ্রহীতা — যেকোনো গ্রুপ থেকে নিতে পারে। জরুরি অবস্থায় রোগীর গ্রুপ অজানা থাকলে O- ব্যবহার হয়।' },


    { keywords: ['compatible', 'compatibility', 'who can receive', 'who can give', 'matching', 'সামঞ্জস্য', 'কে কাকে দিতে পারে', 'ম্যাচিং'],
      answer: 'O- can give to all; O+ to A+, B+, AB+, O+; A- to A+, A-, AB+, AB-; A+ to A+, AB+; B- to B+, B-, AB+, AB-; B+ to B+, AB+; AB- to AB+, AB-; AB+ to AB+ only.',
      answerBn: 'O- সবাইকে দিতে পারে; O+ দিতে পারে A+, B+, AB+, O+ কে; A- দিতে পারে A+, A-, AB+, AB- কে; A+ দিতে পারে A+, AB+ কে; B- দিতে পারে B+, B-, AB+, AB- কে; B+ দিতে পারে B+, AB+ কে; AB- দিতে পারে AB+, AB- কে; AB+ শুধু AB+ কে।' },


    { keywords: ['platelet', 'plasma', 'types of donation', 'donation types', 'component', 'প্লেটলেট', 'প্লাজমা', 'দানের ধরন'],
      answer: 'Types: 1) Whole Blood — most common, 8-10 min. 2) Platelets (Apheresis) — for cancer patients, ~2 hours. 3) Plasma — for burn/trauma patients. 4) Double Red Cells — collects twice the red cells.',
      answerBn: 'প্রকারভেদ: ১) সম্পূর্ণ রক্ত — সবচেয়ে সাধারণ, ৮-১০ মিনিট। ২) প্লেটলেট — ক্যান্সার রোগীদের জন্য, ~২ ঘণ্টা। ৩) প্লাজমা — পোড়া/ট্রমা রোগীদের জন্য। ৪) ডাবল রেড সেল — দ্বিগুণ লোহিত কণিকা সংগ্রহ।' },


    { keywords: ['iron', 'hemoglobin', 'anemia', 'low iron', 'আয়রন', 'হিমোগ্লোবিন', 'রক্তস্বল্পতা'],
      answer: 'Hemoglobin is checked before every donation. Men need at least 13 g/dL; women 12.5 g/dL. Eat iron-rich foods (red meat, spinach, beans, fortified cereals) and vitamin C to maintain levels.',
      answerBn: 'প্রতিবার দানের আগে হিমোগ্লোবিন পরীক্ষা করা হয়। পুরুষদের কমপক্ষে ১৩ g/dL এবং মহিলাদের ১২.৫ g/dL প্রয়োজন। আয়রন সমৃদ্ধ খাবার (মাংস, পালং শাক, ডাল) এবং ভিটামিন সি খান।' },


    { keywords: ['tattoo', 'piercing', 'can i donate with tattoo', 'ট্যাটু', 'পিয়ার্সিং'],
      answer: 'You can donate if your tattoo/piercing was done at a regulated facility with sterile equipment. Some banks require a 3-12 month wait. Check with your local blood bank.',
      answerBn: 'জীবাণুমুক্ত সরঞ্জাম দিয়ে নিয়ন্ত্রিত জায়গায় ট্যাটু/পিয়ার্সিং করা হলে রক্তদান করতে পারবেন। কিছু রক্ত ব্যাংক ৩-১২ মাস অপেক্ষা চায়। স্থানীয় রক্ত ব্যাংকে জিজ্ঞাসা করুন।' },


    { keywords: ['medication', 'medicine', 'drugs', 'on medication', 'ওষুধ', 'মেডিসিন', 'ঔষধ খেলে'],
      answer: 'Many medications are fine. Blood thinners (aspirin — wait 48 hrs), antibiotics (wait till course ends), Accutane (1 month wait) may require deferral. Always disclose all medications.',
      answerBn: 'অনেক ওষুধ চলাকালীন দান করা যায়। রক্ত পাতলা করার ওষুধ (অ্যাসপিরিন — ৪৮ ঘণ্টা অপেক্ষা), অ্যান্টিবায়োটিক (কোর্স শেষ হওয়া পর্যন্ত অপেক্ষা) বাধা হতে পারে। সব ওষুধের কথা জানান।' },


        { keywords: ['blood pressure', 'high bp', 'low bp', 'hypertension', 'hypotension', 'pressure', 'bp', 'রক্তচাপ', 'প্রেশার', 'উচ্চ রক্তচাপ', 'লো রক্তচাপ', 'হাই প্রেসার', 'লো প্রেসার'],
            answer: 'If your blood pressure is well controlled and you feel fine, you can usually donate. Very high or very low BP, dizziness, or recent medication changes mean you should wait. Always tell the staff about your BP history and medicines.',
            answerBn: 'রক্তচাপ নিয়ন্ত্রণে থাকলে এবং আপনি ভালো বোধ করলে সাধারণত রক্তদান করা যায়। খুব বেশি বা খুব কম চাপ, মাথা ঘোরা বা নতুন ওষুধ শুরু করলে অপেক্ষা করা ভালো। স্টাফকে অবশ্যই BP ইতিহাস ও ওষুধ জানান।' },


        { keywords: ['period', 'menstruation', 'mens', 'monthly cycle', 'মাসিক', 'পিরিয়ড', 'মাসিক চলছে', 'মেনস্ট্রুয়েশন'],
            answer: 'You can donate during your period if you feel well and your hemoglobin is okay. If you have heavy bleeding, severe pain, or feel weak, wait until you recover.',
            answerBn: 'মাসিক চলাকালীন ভালো লাগলে এবং হিমোগ্লোবিন ঠিক থাকলে রক্তদান করা যায়। বেশি রক্তপাত, তীব্র ব্যথা বা দুর্বলতা থাকলে সেরে ওঠার পরে দিন।' },


        { keywords: ['fever', 'infection', 'flu', 'cold', 'viral', 'dengue', 'typhoid', 'malaria', 'hepatitis', 'jaundice', 'জ্বর', 'ইনফেকশন', 'ডেঙ্গু', 'টাইফয়েড', 'ম্যালেরিয়া', 'হেপাটাইটিস', 'জন্ডিস', 'ভাইরাল'],
            answer: 'Do not donate while you have fever or infection. Donate only after you are fully recovered and off antibiotics. For dengue, typhoid, malaria, or hepatitis, blood banks often require a longer wait — check with your local blood bank.',
            answerBn: 'জ্বর/ইনফেকশন থাকলে রক্তদান করবেন না। সম্পূর্ণ সুস্থ হয়ে এবং অ্যান্টিবায়োটিক শেষ হওয়ার পরে দান করুন। ডেঙ্গু/টাইফয়েড/ম্যালেরিয়া/হেপাটাইটিস হলে অনেক ক্ষেত্রে দীর্ঘ বিরতি লাগে — স্থানীয় ব্লাড ব্যাংকের নিয়ম জেনে নিন।' },


        { keywords: ['surgery', 'operation', 'dental', 'tooth extraction', 'procedure', 'অপারেশন', 'সার্জারি', 'ডেন্টাল', 'দাঁত তোলা', 'প্রসিডিউর'],
            answer: 'After surgery or dental procedures, wait until the wound is fully healed and you are off antibiotics or pain medicines. The waiting period depends on the procedure — ask your doctor or blood bank.',
            answerBn: 'অপারেশন বা ডেন্টাল কাজের পরে ক্ষত সম্পূর্ণ শুকানো এবং অ্যান্টিবায়োটিক/পেইনকিলার শেষ হলে দান করুন। অপেক্ষার সময় অপারেশনের ধরন অনুযায়ী ভিন্ন — ডাক্তার বা ব্লাড ব্যাংকে জেনে নিন।' },


        { keywords: ['how much blood', 'how many ml', 'amount of blood', 'blood volume', 'কত মিলি', 'কত রক্ত', 'পরিমাণ', 'রক্তের পরিমাণ'],
            answer: 'A typical donation is about 350–450 ml depending on your weight and local guidelines. It is safe for healthy donors, and your body replaces the volume quickly.',
            answerBn: 'সাধারণত ৩৫০–৪৫০ মি.লি. রক্ত নেওয়া হয় (ওজন ও নিয়ম অনুযায়ী)। সুস্থ দাতার জন্য এটি নিরাপদ এবং শরীর দ্রুত পূরণ করে।' },


        { keywords: ['safe', 'risk', 'infection risk', 'needle safety', 'sterile', 'নিরাপদ', 'ঝুঁকি', 'ইনফেকশন ঝুঁকি', 'সুই', 'নিডল'],
            answer: 'Blood donation is very safe. Single-use sterile needles are used and cannot be reused. Most people feel fine; minor dizziness can happen and goes away with rest and fluids.',
            answerBn: 'রক্তদান অত্যন্ত নিরাপদ। একবার ব্যবহারযোগ্য জীবাণুমুক্ত সূঁচ ব্যবহার করা হয় এবং পুনঃব্যবহার হয় না। বেশিরভাগ মানুষ ঠিক থাকেন; সামান্য মাথা ঘোরা হলে বিশ্রাম ও পানি পান করলে ঠিক হয়ে যায়।' },


    { keywords: ['diabetes', 'diabetic', 'sugar', 'ডায়াবেটিস', 'সুগার', 'বহুমূত্র'],
      answer: 'Diabetics can usually donate if their condition is well-controlled. Both Type 1 and Type 2 may be eligible. Blood sugar should be normal at donation time. Insulin alone doesn\'t disqualify.',
      answerBn: 'ডায়াবেটিস নিয়ন্ত্রণে থাকলে সাধারণত রক্তদান করা যায়। টাইপ ১ ও টাইপ ২ উভয়ই যোগ্য হতে পারেন। দানের সময় রক্তের সুগার স্বাভাবিক থাকতে হবে। ইনসুলিন নেওয়া বাধা নয়।' },


    { keywords: ['pregnancy', 'pregnant', 'breastfeeding', 'nursing', 'গর্ভবতী', 'গর্ভাবস্থা', 'বুকের দুধ', 'স্তন্যদান'],
      answer: 'Pregnant women cannot donate. Wait at least 6 weeks after giving birth. Breastfeeding mothers are generally eligible, but best to wait until baby is 6 months old.',
      answerBn: 'গর্ভবতী মহিলারা রক্তদান করতে পারবেন না। প্রসবের পর কমপক্ষে ৬ সপ্তাহ অপেক্ষা করুন। স্তন্যদানকারী মায়েরা সাধারণত যোগ্য, তবে শিশুর ৬ মাস বয়স পর্যন্ত অপেক্ষা করা ভালো।' },


    { keywords: ['storage', 'shelf life', 'how long blood stored', 'expiry', 'সংরক্ষণ', 'কতদিন রাখা যায়', 'মেয়াদ'],
      answer: 'Whole blood: 42 days refrigerated. Platelets: 5 days (room temp). Plasma: up to 1 year frozen. Red blood cells: up to 10 years frozen.',
      answerBn: 'সম্পূর্ণ রক্ত: ফ্রিজে ৪২ দিন। প্লেটলেট: ৫ দিন (ঘরের তাপমাত্রায়)। প্লাজমা: হিমায়িত অবস্থায় ১ বছর পর্যন্ত। লোহিত কণিকা: হিমায়িত অবস্থায় ১০ বছর পর্যন্ত।' },


    { keywords: ['covid', 'coronavirus', 'vaccination', 'vaccine', 'কোভিড', 'করোনা', 'টিকা', 'ভ্যাকসিন'],
      answer: 'You can donate after most COVID-19 vaccines with no waiting period (Pfizer, Moderna, AstraZeneca). After COVID infection, wait 14 days after symptoms fully resolve.',
      answerBn: 'বেশিরভাগ কোভিড-১৯ টিকা নেওয়ার পর অপেক্ষা ছাড়াই রক্তদান করা যায়। কোভিড সংক্রমণের পর লক্ষণ সম্পূর্ণ সেরে যাওয়ার ১৪ দিন পর দান করতে পারবেন।' },


    { keywords: ['weight', 'minimum weight', 'how heavy', 'ওজন', 'কত কেজি', 'ন্যূনতম ওজন'],
      answer: 'Minimum weight is typically 50 kg (110 lbs). This ensures enough blood volume to safely donate ~450-500 ml.',
            answerBn: 'ন্যূনতম ওজন সাধারণত ৫০ কেজি (১১০ পাউন্ড)। এটি নিরাপদে ~৪৫০-৫০০ মিলি রক্তদানের জন্য পর্যাপ্ত রক্তের পরিমাণ নিশ্চিত করে।',
            answerBl: 'Minimum weight typically 50kg. Eta safe bhabe ~450-500ml blood donate korar jonno enough volume ensure kore.' },


    { keywords: ['age', 'minimum age', 'maximum age', 'how old', 'age limit', 'বয়স', 'কত বছর', 'বয়সসীমা'],
      answer: 'Minimum age: 18 years (16-17 with parental consent in some places). Upper limit: usually 65, some places have no upper limit if healthy.',
            answerBn: 'ন্যূনতম বয়স: ১৮ বছর (কিছু জায়গায় ১৬-১৭ অভিভাবকের সম্মতিতে)। সর্বোচ্চ বয়স: সাধারণত ৬৫, কিছু জায়গায় সুস্থ থাকলে সীমা নেই।',
            answerBl: 'Minimum age 18 (kichu jaygay 16-17 parental consent). Upper limit usually 65, healthy hole kichu place e limit nai.' },


    { keywords: ['emergency', 'urgent', 'need blood', 'blood needed', 'জরুরি', 'রক্ত দরকার', 'রক্ত লাগবে', 'রক্ত প্রয়োজন'],
      answer: 'In emergencies: 1) Contact nearest hospital blood bank, 2) Use our "Search Donors" page to find donors by blood group, 3) Share on social media, 4) Contact local blood donation organizations.',
            answerBn: 'জরুরি অবস্থায়: ১) নিকটস্থ হাসপাতালের ব্লাড ব্যাংকে যোগাযোগ করুন, ২) আমাদের "ডোনার খুঁজুন" পেজে রক্তের গ্রুপ অনুযায়ী দাতা খুঁজুন, ৩) সোশ্যাল মিডিয়ায় শেয়ার করুন, ৪) স্থানীয় রক্তদান সংগঠনে যোগাযোগ করুন।',
            answerBl: 'Emergency hole: 1) Nearest hospital blood bank e contact, 2) "Search Donors" page diye donor khujen, 3) Social media te share, 4) Local blood donation org e contact.' },


    { keywords: ['motivation', 'inspire', 'why should i', 'scared', 'nervous', 'fear', 'ভয়', 'উৎসাহ', 'অনুপ্রেরণা', 'কেন করব', 'ভয় লাগে'],
      answer: 'Every 2 seconds, someone needs blood. One donation saves up to 3 lives! 🩸 There\'s no substitute for human blood. By donating, you become a hero to a patient waiting for a chance to live. Your small act of courage creates a huge impact. Be brave, be a donor! 💪❤️',
      answerBn: 'প্রতি ২ সেকেন্ডে কারো রক্তের প্রয়োজন হয়। একটি দানে ৩টি জীবন বাঁচে! 🩸 মানুষের রক্তের কোনো বিকল্প নেই। রক্তদান করে আপনি একজন রোগীর জন্য আশার আলো হয়ে উঠবেন। আপনার ছোট সাহসী পদক্ষেপ বিশাল প্রভাব ফেলে। সাহসী হোন, রক্তদাতা হোন! 💪❤️' },


    { keywords: ['smoke', 'smoking', 'cigarette', 'ধূমপান', 'সিগারেট'],
      answer: 'Smokers can donate blood! Just avoid smoking for at least 1 hour before and after donation. This helps your body recover better.',
      answerBn: 'ধূমপায়ীরা রক্তদান করতে পারেন! শুধু দানের কমপক্ষে ১ ঘণ্টা আগে ও পরে ধূমপান এড়িয়ে চলুন। এটি শরীরের পুনরুদ্ধারে সাহায্য করে।' },


    { keywords: ['food', 'diet', 'eat', 'nutrition', 'what to eat', 'খাবার', 'কি খাব', 'খাদ্য', 'পুষ্টি'],
      answer: 'Before donation: eat iron-rich foods (red meat, spinach, lentils, beans). After: drink juice, eat snacks, have iron-rich meals. Avoid fatty foods before donating. Stay hydrated! 🥤',
      answerBn: 'দানের আগে: আয়রন সমৃদ্ধ খাবার খান (মাংস, পালং শাক, ডাল, শিম)। পরে: জুস পান করুন, স্ন্যাকস খান, আয়রন সমৃদ্ধ খাবার খান। দানের আগে চর্বিযুক্ত খাবার এড়িয়ে চলুন। পানি বেশি পান করুন! 🥤' },


    { keywords: ['what is blood donation', 'blood donation meaning', 'define', 'রক্তদান কি', 'রক্তদান কী', 'রক্তদান মানে'],
      answer: 'Blood donation is the voluntary act of giving your blood to help save others\' lives. The donated blood is used for transfusions, surgeries, accident victims, cancer patients, and people with blood disorders. It\'s one of the greatest gifts you can give! 🩸',
      answerBn: 'রক্তদান হলো অন্যের জীবন বাঁচাতে স্বেচ্ছায় নিজের রক্ত দেওয়ার মহৎ কাজ। দান করা রক্ত রক্ত সংযোজন, অস্ত্রোপচার, দুর্ঘটনার শিকার, ক্যান্সার রোগী এবং রক্তের রোগে আক্রান্তদের জন্য ব্যবহার হয়। এটি সবচেয়ে মূল্যবান উপহারগুলোর একটি! 🩸' },


        { keywords: ['this website', 'this site', 'blood donation community', 'your community', 'এই ওয়েবসাইট', 'এই সাইট', 'তোমাদের কমিউনিটি'],
            answer: 'BAUET BDC is a volunteer-driven platform that connects blood donors with patients in need. You can join as a donor, search for donors by blood group, view events, and get your donor card! Visit our Search page to find donors near you.',
      answerBn: 'ব্লাড ডোনেশন কমিউনিটি একটি স্বেচ্ছাসেবী প্ল্যাটফর্ম যা রক্তদাতা ও রোগীদের সংযুক্ত করে। আপনি দাতা হিসেবে যোগ দিতে পারেন, রক্তের গ্রুপ অনুযায়ী দাতা খুঁজতে পারেন, ইভেন্ট দেখতে পারেন এবং ডোনার কার্ড পেতে পারেন! আমাদের সার্চ পেজে দাতা খুঁজুন।' },

        { keywords: ['contact', 'email', 'phone', 'whatsapp', 'contact info', 'যোগাযোগ', 'ইমেইল', 'ফোন', 'হোয়াটসঅ্যাপ'],
            answer: `You can contact us via email: <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a> or phone: <a href="tel:+8801712460423">01712460423</a>. WhatsApp: <a href="https://wa.me/8801712460423" target="_blank" rel="noopener">Chat now</a>. You can also use the Contact section: <a href="${SITE_LINKS.contact}" style="color:#dc2626;font-weight:600">Contact</a>.`,
            answerBn: `আপনি ইমেইল করতে পারেন: <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a> অথবা ফোন করুন: <a href="tel:+8801712460423">01712460423</a>। WhatsApp: <a href="https://wa.me/8801712460423" target="_blank" rel="noopener">Chat now</a>। চাইলে Contact সেকশনও দেখতে পারেন: <a href="${SITE_LINKS.contact}" style="color:#dc2626;font-weight:600">Contact</a>।`,
            answerBl: `Email: <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a>, phone: <a href="tel:+8801712460423">01712460423</a>. WhatsApp: <a href="https://wa.me/8801712460423" target="_blank" rel="noopener">Chat now</a>. Contact section: <a href="${SITE_LINKS.contact}" style="color:#dc2626;font-weight:600">Contact</a>.` },

        { keywords: ['join', 'register', 'sign up', 'become donor', 'join donor', 'register donor', 'নিবন্ধন', 'রেজিস্টার', 'ডোনার হব', 'যোগ দিতে', 'দাতা হব'],
            answer: `To join as a donor, fill out the registration form here: <a href="${SITE_LINKS.join}" style="color:#dc2626;font-weight:600">Join as Donor</a>. After signup, you can manage your profile anytime.`,
            answerBn: `ডোনার হিসেবে যোগ দিতে এই ফর্মটি পূরণ করুন: <a href="${SITE_LINKS.join}" style="color:#dc2626;font-weight:600">Join as Donor</a>। রেজিস্ট্রেশনের পর প্রোফাইল সহজেই ম্যানেজ করতে পারবেন।`,
            answerBl: `Donor hote form fill korun: <a href="${SITE_LINKS.join}" style="color:#dc2626;font-weight:600">Join as Donor</a>. Signup er por profile manage korte parben.` },

        { keywords: ['search donor', 'find donor', 'donor search', 'donor list', 'ডোনার খুঁজ', 'রক্ত খুঁজ', 'সার্চ ডোনার'],
            answer: `You can search donors by blood group here: <a href="${SITE_LINKS.search}" style="color:#dc2626;font-weight:600">Search Donors</a>.`,
            answerBn: `রক্তের গ্রুপ অনুযায়ী ডোনার খুঁজতে এখানে যান: <a href="${SITE_LINKS.search}" style="color:#dc2626;font-weight:600">Search Donors</a>।`,
            answerBl: `Blood group diye donor search korte: <a href="${SITE_LINKS.search}" style="color:#dc2626;font-weight:600">Search Donors</a>.` },

        { keywords: ['events', 'blood camp', 'campaign', 'program', 'ইভেন্ট', 'ক্যাম্প', 'অনুষ্ঠান'],
            answer: `Upcoming donation events are listed here: <a href="${SITE_LINKS.events}" style="color:#dc2626;font-weight:600">Events</a>.`,
            answerBn: `আসন্ন রক্তদান ইভেন্টগুলো এখানে পাওয়া যাবে: <a href="${SITE_LINKS.events}" style="color:#dc2626;font-weight:600">Events</a>।` },

        { keywords: ['donation guide', 'how to donate', 'guideline', 'guide', 'নির্দেশনা', 'গাইড', 'কিভাবে রক্ত দিব'],
            answer: `See the full donation guide here: <a href="${SITE_LINKS.guide}" style="color:#dc2626;font-weight:600">Donation Guide</a>.`,
            answerBn: `রক্তদান সম্পর্কিত নির্দেশনা এখানে: <a href="${SITE_LINKS.guide}" style="color:#dc2626;font-weight:600">Donation Guide</a>।`,
            answerBl: `Donation guide er jonno: <a href="${SITE_LINKS.guide}" style="color:#dc2626;font-weight:600">Donation Guide</a>.` },

        { keywords: ['profile', 'update profile', 'edit profile', 'change info', 'প্রোফাইল', 'প্রোফাইল আপডেট', 'তথ্য পরিবর্তন'],
            answer: `You can update your donor profile after login here: <a href="${SITE_LINKS.profile}" style="color:#dc2626;font-weight:600">My Profile</a>.`,
            answerBn: `লগইন করার পরে আপনার প্রোফাইল আপডেট করুন এখানে: <a href="${SITE_LINKS.profile}" style="color:#dc2626;font-weight:600">My Profile</a>।` },

        { keywords: ['certificate', 'donor card', 'id card', 'সার্টিফিকেট', 'ডোনার কার্ড', 'আইডি কার্ড'],
            answer: `After login, you can generate your certificate or donor card from your profile: <a href="${SITE_LINKS.profile}" style="color:#dc2626;font-weight:600">My Profile</a>.`,
            answerBn: `লগইন করার পরে আপনার সার্টিফিকেট বা ডোনার কার্ড প্রোফাইল থেকে জেনারেট করতে পারবেন: <a href="${SITE_LINKS.profile}" style="color:#dc2626;font-weight:600">My Profile</a>।` },

        { keywords: ['feedback', 'suggestion', 'complain', 'message', 'মতামত', 'ফিডব্যাক', 'পরামর্শ', 'অভিযোগ'],
            answer: 'You can share feedback from the footer button “Share Feedback” on any page, or email us at <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a>.',
            answerBn: 'যেকোনো পেজের ফুটারে থাকা “Share Feedback” বাটন থেকে মতামত দিতে পারেন, অথবা ইমেইল করুন <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a>।' },

        { keywords: ['login', 'sign in', 'forgot password', 'reset password', 'পাসওয়ার্ড ভুলে', 'লগইন', 'সাইন ইন', 'পাসওয়ার্ড রিসেট'],
            answer: 'Click the Login button in the header and use “Forgot Password?” if needed. A reset link will be sent to your email.',
            answerBn: 'হেডারের Login বাটনে ক্লিক করুন এবং দরকার হলে “Forgot Password?” ব্যবহার করুন। আপনার ইমেইলে রিসেট লিংক পাঠানো হবে।' },


    { keywords: ['bye', 'goodbye', 'see you', 'বিদায়', 'আবার দেখা হবে', 'যাই'],
      answer: 'Goodbye! Take care and remember — donating blood saves lives! See you soon! 👋❤️',
      answerBn: 'বিদায়! ভালো থাকবেন এবং মনে রাখবেন — রক্তদান জীবন বাঁচায়! আবার দেখা হবে! 👋❤️' },
];

function scoreKBEntry(entry, phrase) {
    const text = ` ${phrase} `;
    let score = 0;
    for (const keyword of entry.keywords) {
        const normalized = normalizeQuestionForKB(keyword);
        if (normalized === phrase) score += normalized.length * 2;
        else if (text.includes(` ${normalized} `)) score += normalized.length;
    }
    return score;
}

function getKBAnswer(entry, lang) {
    if (lang === 'bangla') return entry.answerBn || entry.answer;
    if (lang === 'banglish') {
        if (entry.answerBl) return entry.answerBl;
        return `Choto kore bolchi: ${entry.answer} (jodi specific kichu janar thake, bole din)`;
    }
    return entry.answer;
}

function searchKnowledgeBase(question, lang) {
    const phrase = normalizeQuestionForKB(question);
    let bestMatch = null;
    let bestScore = 0;
    for (const entry of KNOWLEDGE_BASE) {
        const score = scoreKBEntry(entry, phrase);
        if (score > bestScore) {
            bestScore = score;
            bestMatch = entry;
        }
    }
    return bestScore >= 3 ? getKBAnswer(bestMatch, lang) : null;
}

function getGenericBloodDonationFallback(question, lang) {
    const q = normalizeQuestionForKB(question);
    const donationLike = ['blood', 'donation', 'donate', 'donor', 'rokto', 'রক্ত', 'ডোনার', 'দাতা'].some((word) => q.includes(word));
    if (!donationLike) return null;

    if (q.includes('tip') || q.includes('advice') || q.includes('prepare')) {
        return getKBAnswer(KNOWLEDGE_BASE.find((entry) => entry.keywords.includes('donation tips')), lang);
    }
    if (q.includes('after') || q.includes('post') || q.includes('pore') || q.includes('পরে')) {
        return getKBAnswer(KNOWLEDGE_BASE.find((entry) => entry.keywords.includes('after donat')), lang);
    }
    if (q.includes('before') || q.includes('age') || q.includes('আগে')) {
        return getKBAnswer(KNOWLEDGE_BASE.find((entry) => entry.keywords.includes('prepare')), lang);
    }
    if (q.includes('eligib') || q.includes('can i') || q.includes('পারব') || q.includes('যোগ্য')) {
        return getKBAnswer(KNOWLEDGE_BASE.find((entry) => entry.keywords.includes('who can donate')), lang);
    }

    if (lang === 'bangla') {
        return 'রক্তদান বিষয়ে আমি সাহায্য করতে পারি। আপনি চাইলে যোগ্যতা, প্রস্তুতি, দানের পরে কী করবেন, খাবার, রক্তের গ্রুপ, বা ডোনার খোঁজা নিয়ে নির্দিষ্টভাবে জিজ্ঞাসা করতে পারেন।';
    }
    if (lang === 'banglish') {
        return 'Blood donation niye ami help korte pari. Chaile eligibility, preparation, donation er por ki korben, food, blood group, ba donor search niye specific vabe jiggesh korte paren.';
    }
    return 'I can help with blood donation topics. You can ask specifically about eligibility, preparation, after-donation care, food, blood groups, or donor search.';
}

function isDonationPreparationQuestion(question) {
    const q = normalizeQuestionForKB(question);
    const hasDonationContext = ['blood', 'donation', 'donate', 'rokto', 'রক্ত', 'দানে', 'রক্তদান'].some(word => q.includes(word));
    const asksBefore = ['before', 'prepar', 'আগে', 'পূর্বে', 'প্রস্তুতি'].some(word => q.includes(word));
    return hasDonationContext && asksBefore;
}

function getDonationPreparationAnswer(question, lang) {
    if (!isDonationPreparationQuestion(question)) return null;
    return getKBAnswer(KNOWLEDGE_BASE.find((entry) => entry.keywords.includes('prepare')), lang);
}

function isDeveloperQuestion(question) {
    const q = normalizeQuestionForKB(question);
    const directPatterns = [
        /who\s+(?:develop(?:ed|er)?|creat(?:ed|or)?|built|made)\s+(?:you|this|the\s+(?:website|site|chatbot|bot|app))/i,
        /(?:who|which person)\s+(?:is|was)\s+(?:your|the)\s+(?:developer|creator|maker)/i,
        /(?:tomake|tomay|tumar|tomar|apnake|apnar|ei)\s+(?:ke|kara)\s+(?:develop|create|ban|toiri|made|build)/i,
        /(?:ke|kara)\s+(?:tomake|tomay|apnake|ei website|ei site|chatbot|bot)\s+(?:develop|create|ban|toiri|made|build)/i,
        /(?:তোমাকে|তোমায়|আপনাকে|এই ওয়েবসাইট|এই ওয়েবসাইট|এই সাইট|চ্যাটবট|বট).*(?:কে|কারা).*(?:তৈরি|বানিয়েছে|বানিয়েছে|ডেভেলপ|উন্নয়ন)/i,
        /(?:কে|কারা).*(?:তোমাকে|তোমায়|আপনাকে|এই ওয়েবসাইট|এই ওয়েবসাইট|এই সাইট|চ্যাটবট|বট).*(?:তৈরি|বানিয়েছে|বানিয়েছে|ডেভেলপ|উন্নয়ন)/i,
        /(?:তোমার|আপনার|এই ওয়েবসাইটের|এই ওয়েবসাইটের|চ্যাটবটের).*(?:ডেভেলপার|নির্মাতা|স্রষ্টা|তৈরি করেছে|কে)/i
    ];
    if (directPatterns.some((pattern) => pattern.test(question))) return true;

    const developerTerms = [
        'developer', 'developed by', 'develop korse', 'develop korche', 'develop koreche',
        'creator', 'created by', 'maker', 'made by', 'built by', 'banayse', 'banayche',
        'banিয়েছে', 'banaiছে', 'toiri korse', 'toiri koreche', 'ডেভেলপার', 'ডেভেলপ', 'নির্মাতা',
        'স্রষ্টা', 'তৈরি করেছে', 'বানিয়েছে', 'বানিয়েছে', 'কে বানিয়েছে', 'কে তৈরি করেছে'
    ];
    return developerTerms.some((term) => q.includes(term));
}

function getDeveloperAnswer() {
    return `Developed by Md. Mueid Shahriar CSE-16th, BAUET<br>
        <a href="https://www.linkedin.com/in/mueid16/" target="_blank" rel="noopener noreferrer" aria-label="Md. Mueid Shahriar on LinkedIn"><i class="fab fa-linkedin-in"></i></a>
        <a href="https://wa.me/8801712460423" target="_blank" rel="noopener noreferrer" aria-label="Contact Md. Mueid Shahriar on WhatsApp"><i class="fab fa-whatsapp"></i></a>`;
}

function buildKBContext(question) {
    const normalizedQuestion = normalizeQuestionForKB(question);
    const scored = KNOWLEDGE_BASE.map(entry => ({
        entry,
        score: scoreKBEntry(entry, normalizedQuestion)
    })).filter(s => s.score > 2).sort((a, b) => b.score - a.score);

    if (scored.length === 0) return '';

    const topEntries = scored.slice(0, 3);
    return '\n\n--- RELEVANT KNOWLEDGE BASE CONTEXT ---\n' +
        topEntries.map(s => `Q: ${s.entry.keywords.slice(0, 4).join(', ')}\nA: ${s.entry.answer}`).join('\n\n') +
        '\n--- END CONTEXT ---\n\nUse the above context to inform your answer if relevant. You may expand on it with your own knowledge.';
}

export { buildKBContext, searchKnowledgeBase, getGenericBloodDonationFallback, isDeveloperQuestion, getDeveloperAnswer, getDonationPreparationAnswer };
