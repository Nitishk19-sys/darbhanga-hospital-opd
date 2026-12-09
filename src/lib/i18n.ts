export type Locale = 'en' | 'hi';

export interface Dictionary {
  hospitalName: string;
  hospitalTagline: string;
  hospitalAddress: string;
  helplineLabel: string;
  navBookOpd: string;
  navTrackQueue: string;
  navTvDisplay: string;
  navStaffPortal: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  ctaBookNow: string;
  ctaTrackToken: string;
  departmentsTitle: string;
  departmentsSubtitle: string;
  doctorsTitle: string;
  doctorsSubtitle: string;
  bookingTitle: string;
  bookingSubtitle: string;
  step1Title: string;
  step2Title: string;
  step3Title: string;
  phoneLabel: string;
  phonePlaceholder: string;
  lookupFamilyBtn: string;
  selectPatientLabel: string;
  addNewMemberBtn: string;
  fullNameLabel: string;
  ageLabel: string;
  genderLabel: string;
  abhaLabel: string;
  selectDeptLabel: string;
  selectDoctorLabel: string;
  complaintLabel: string;
  complaintPlaceholder: string;
  quickSymptomsLabel: string;
  dpdpaConsentText: string;
  payAndBookBtn: string;
  queueTokenLabelBilingual: string;
  currentServingBilingual: string;
  estimatedWaitBilingual: string;
  triageWarningBilingual: string;
  downloadPurjaPdf: string;
  printPurja: string;
  openTracker: string;
  liveStatusConnected: string;
  liveStatusReconnecting: string;
  queuePausedBanner: string;
  consultFee: string;
  roomLabel: string;
}

export const DICTIONARY: Record<Locale, Dictionary> = {
  en: {
    hospitalName: 'Darbhanga Multi-Speciality Hospital',
    hospitalTagline: 'Smart Paperless OPD & Digital Health Center',
    hospitalAddress: 'Laheriasarai - Tower Chowk Road, Near DMCH Chowk, Darbhanga, Bihar - 846004',
    helplineLabel: 'OPD Helpline',
    navBookOpd: 'Book OPD Purja',
    navTrackQueue: 'Track Live Token',
    navTvDisplay: 'Lounge TV',
    navStaffPortal: 'Staff Portal',
    heroBadge: 'ABDM Ready • Zero Queue Waiting • Darbhanga, Bihar',
    heroTitle: 'Skip the 6 AM OPD Line. Book Your Digital Purja Online.',
    heroSubtitle:
      'Get an instant unified queue token, live WhatsApp-style countdown ETA, and paperless digital prescription from Darbhanga’s senior specialists.',
    ctaBookNow: 'Book OPD Token Now',
    ctaTrackToken: 'Track Existing Token',
    departmentsTitle: 'OPD Speciality Departments',
    departmentsSubtitle: 'Unified online + counter queue across 5 core specialities',
    doctorsTitle: 'Senior OPD Specialists',
    doctorsSubtitle: 'Real-time token status and transparent consultation timings',
    bookingTitle: 'Online OPD Purja Registration',
    bookingSubtitle: 'Same unified queue sequence as hospital reception counter',
    step1Title: '1. Family & Patient',
    step2Title: '2. Doctor & Symptoms',
    step3Title: '3. Payment & Purja',
    phoneLabel: 'Mobile Number (10 Digits)',
    phonePlaceholder: 'e.g., 9835011223',
    lookupFamilyBtn: 'Verify & Fetch Family',
    selectPatientLabel: 'Select Family Member',
    addNewMemberBtn: '+ Add New Family Member',
    fullNameLabel: 'Patient Full Name',
    ageLabel: 'Age (Years)',
    genderLabel: 'Gender',
    abhaLabel: '14-Digit ABHA ID (Optional - ABDM Ready)',
    selectDeptLabel: 'Choose Department',
    selectDoctorLabel: 'Choose Specialist Doctor',
    complaintLabel: 'Chief Complaint / Symptoms',
    complaintPlaceholder: 'Describe fever, pain, duration or select quick tags below...',
    quickSymptomsLabel: 'Quick Select Symptoms (Hindi / English)',
    dpdpaConsentText:
      'I explicitly consent under the Digital Personal Data Protection Act (DPDPA) 2023 for Darbhanga Multi-Speciality Hospital to securely store my demographic, vitals, and electronic medical records (EMR) for treatment and continuity of care.',
    payAndBookBtn: 'Pay Consultation Fee & Generate Purja',
    queueTokenLabelBilingual: 'लाइन में आपका नंबर / Your Queue Token',
    currentServingBilingual: 'अभी चल रहा टोकन / Currently Serving',
    estimatedWaitBilingual: 'अनुमानित प्रतीक्षा समय / Estimated Wait',
    triageWarningBilingual:
      'Please reach Triage Room 30 minutes before your scheduled ETA / कृपया अपने अनुमानित समय से 30 मिनट पहले ट्राइएज कक्ष में पहुँचें।',
    downloadPurjaPdf: 'Download Digital Purja (PDF)',
    printPurja: 'Print Slip',
    openTracker: 'Open Live Queue Tracker',
    liveStatusConnected: 'Live Queue Connected',
    liveStatusReconnecting: 'Reconnecting Hospital Wi-Fi...',
    queuePausedBanner: 'Doctor Queue Temporarily Paused — ETAs Adjusted',
    consultFee: 'OPD Fee',
    roomLabel: 'Room',
  },
  hi: {
    hospitalName: 'दरभंगा मल्टी-स्पेशलिटी हॉस्पिटल',
    hospitalTagline: 'स्मार्ट पेपरलेस ओपीडी एवं डिजिटल स्वास्थ्य केंद्र',
    hospitalAddress: 'लहेरियासराय - टावर चौक रोड, डीएमसीएच चौक के पास, दरभंगा, बिहार - 846004',
    helplineLabel: 'ओपीडी हेल्पलाइन',
    navBookOpd: 'ओपीडी पुर्जा बुक करें',
    navTrackQueue: 'लाइव नंबर देखें',
    navTvDisplay: 'लाउंज टीवी',
    navStaffPortal: 'स्टाफ पोर्टल',
    heroBadge: 'ABDM तैयार • बिना कतार प्रतीक्षा • दरभंगा, बिहार',
    heroTitle: 'सुबह 6 बजे की लाइन से बचें। ऑनलाइन डिजिटल ओपीडी पुर्जा प्राप्त करें।',
    heroSubtitle:
      'तुरंत एकीकृत टोकन नंबर, लाइव प्रतीक्षा समय (ETA) और डॉक्टर का डिजिटल प्रिस्क्रिप्शन प्राप्त करें।',
    ctaBookNow: 'ओपीडी पुर्जा बुक करें',
    ctaTrackToken: 'टोकन ट्रैक करें',
    departmentsTitle: 'ओपीडी विशेषज्ञ विभाग',
    departmentsSubtitle: 'ऑनलाइन और काउंटर बुकिंग के लिए एक ही लाइव कतार प्रणाली',
    doctorsTitle: 'हमारे वरिष्ठ विशेषज्ञ चिकित्सक',
    doctorsSubtitle: 'लाइव टोकन स्थिति और पारदर्शी परामर्श शुल्क',
    bookingTitle: 'ऑनलाइन ओपीडी पुर्जा पंजीकरण',
    bookingSubtitle: 'अस्पताल काउंटर और ऑनलाइन बुकिंग का टोकन क्रम एक समान है',
    step1Title: '1. परिवार एवं मरीज',
    step2Title: '2. डॉक्टर एवं लक्षण',
    step3Title: '3. भुगतान एवं पुर्जा',
    phoneLabel: 'मोबाइल नंबर (10 अंक)',
    phonePlaceholder: 'जैसे: 9835011223',
    lookupFamilyBtn: 'मोबाइल सत्यापित करें',
    selectPatientLabel: 'परिवार के सदस्य चुनें',
    addNewMemberBtn: '+ नया सदस्य जोड़ें',
    fullNameLabel: 'मरीज का पूरा नाम',
    ageLabel: 'उम्र (वर्ष)',
    genderLabel: 'लिंग',
    abhaLabel: '14-अंकीय ABHA आईडी (वैकल्पिक)',
    selectDeptLabel: 'विभाग चुनें',
    selectDoctorLabel: 'विशेषज्ञ डॉक्टर चुनें',
    complaintLabel: 'मुख्य समस्या / लक्षण',
    complaintPlaceholder: 'बुखार, पेट दर्द आदि लिखें या नीचे से लक्षण चुनें...',
    quickSymptomsLabel: 'त्वरित लक्षण चुनें (हिंदी / English)',
    dpdpaConsentText:
      'मैं डिजिटल पर्सनल डेटा प्रोटेक्शन एक्ट (DPDPA) 2023 के तहत दरभंगा मल्टी-स्पेशलिटी हॉस्पिटल को अपने उपचार एवं मेडिकल रिकॉर्ड (EMR) को सुरक्षित रखने की स्पष्ट सहमति देता/देती हूँ।',
    payAndBookBtn: 'शुल्क भुगतान करें और पुर्जा प्राप्त करें',
    queueTokenLabelBilingual: 'लाइन में आपका नंबर / Your Queue Token',
    currentServingBilingual: 'अभी चल रहा टोकन / Currently Serving',
    estimatedWaitBilingual: 'अनुमानित प्रतीक्षा समय / Estimated Wait',
    triageWarningBilingual:
      'कृपया अपने अनुमानित समय से 30 मिनट पहले ट्राइएज कक्ष में पहुँचें। / Please reach Triage Room 30 minutes before your scheduled ETA.',
    downloadPurjaPdf: 'डिजिटल पुर्जा डाउनलोड करें (PDF)',
    printPurja: 'प्रिंट पुर्जा',
    openTracker: 'लाइव कतार ट्रैकर खोलें',
    liveStatusConnected: 'लाइव कतार जुड़ा हुआ है',
    liveStatusReconnecting: 'पुनः जुड़ रहा है...',
    queuePausedBanner: 'डॉक्टर कतार अस्थायी रूप से रुकी है — समय अपडेट किया गया',
    consultFee: 'ओपीडी शुल्क',
    roomLabel: 'कक्ष',
  },
};

export const STATUS_LABELS: Record<string, { en: string; hi: string; badgeClass: string }> = {
  WAITING: {
    en: 'Waiting (Pre-Triage)',
    hi: 'प्रतीक्षारत (ट्राइएज बाकी)',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
  },
  VITALS_DONE: {
    en: 'Ready (Vitals Recorded)',
    hi: 'तैयार (जांच पूर्ण)',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  IN_CONSULT: {
    en: 'In Consultation',
    hi: 'डॉक्टर के पास',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
  },
  HOLD: {
    en: 'On Hold / Lab Test',
    hi: 'होल्ड / जांच हेतु',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-300',
  },
  SKIPPED: {
    en: 'Skipped / Buffer',
    hi: 'बफर में (अनुपस्थित)',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
  },
  COMPLETED: {
    en: 'Completed',
    hi: 'परामर्श पूर्ण',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  CANCELLED: {
    en: 'Cancelled',
    hi: 'रद्द',
    badgeClass: 'bg-red-100 text-red-800 border-red-300',
  },
};
