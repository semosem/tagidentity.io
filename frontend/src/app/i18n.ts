export const locales = ["en", "fr", "am", "ar", "sw"] as const;
export type Locale = (typeof locales)[number];

export const localeNames: Record<Locale, string> = {
  en: "English",
  fr: "Français",
  am: "አማርኛ",
  ar: "العربية",
  sw: "Kiswahili",
};

const en = {
  motto: "Built for Africa, trusted everywhere.",
  privacyByDesign: "Privacy by design · Encrypted · Audit ready",
  createProfile: "Create your account",
  welcomeBack: "Welcome back",
  registerTitle: "Start verifying with confidence.",
  loginTitle: "Sign in to your account.",
  register: "Register",
  login: "Log in",
  fullName: "Full name",
  companyName: "Company name",
  workEmail: "Work email",
  password: "Password",
  createAccount: "Create account",
  pleaseWait: "Please wait…",
  confirmEmail: "Confirm your email",
  confirmationSent: "We sent a verification link to {email}. You can sign in after confirming it.",
  overview: "Overview",
  verifications: "Verifications",
  logout: "Log out",
  identityOperations: "Identity operations",
  welcome: "Welcome, {name}.",
  operationsSubtitle: "Run consent-based identity checks across supported African markets.",
  totalChecks: "Total checks",
  approved: "Approved",
  provider: "Provider",
  newVerification: "New verification",
  selectMarket: "Select a market and check",
  country: "Country",
  nigeria: "Nigeria",
  ethiopia: "Ethiopia",
  bvn: "Bank Verification Number",
  driversLicence: "Driver’s Licence",
  startVerification: "Start secure verification",
  starting: "Starting…",
  secureCapture: "Secure provider capture",
  captureDescription: "The verification flow collects consent, identity information, document images, selfie and liveness evidence directly through the verification service.",
  recentVerifications: "Recent verifications",
  requestFailed: "Request failed",
  verificationFailed: "Verification failed",
  captureLoading: "Identity capture is still loading",
} as const;

export type MessageKey = keyof typeof en;
type Messages = Record<MessageKey, string>;

export const messages: Record<Locale, Messages> = {
  en,
  fr: {
    motto: "Conçu pour l’Afrique, reconnu partout.", privacyByDesign: "Confidentialité intégrée · Chiffré · Prêt pour l’audit", createProfile: "Créez votre compte", welcomeBack: "Bon retour", registerTitle: "Vérifiez en toute confiance.", loginTitle: "Connectez-vous à votre compte.", register: "S’inscrire", login: "Connexion", fullName: "Nom complet", companyName: "Entreprise", workEmail: "E-mail professionnel", password: "Mot de passe", createAccount: "Créer un compte", pleaseWait: "Veuillez patienter…", confirmEmail: "Confirmez votre e-mail", confirmationSent: "Un lien de vérification a été envoyé à {email}. Vous pourrez vous connecter après confirmation.", overview: "Vue d’ensemble", verifications: "Vérifications", logout: "Déconnexion", identityOperations: "Opérations d’identité", welcome: "Bienvenue, {name}.", operationsSubtitle: "Effectuez des contrôles d’identité consentis sur les marchés africains pris en charge.", totalChecks: "Contrôles totaux", approved: "Approuvés", provider: "Fournisseur", newVerification: "Nouvelle vérification", selectMarket: "Choisissez un marché et un contrôle", country: "Pays", nigeria: "Nigéria", ethiopia: "Éthiopie", bvn: "Numéro de vérification bancaire", driversLicence: "Permis de conduire", startVerification: "Démarrer la vérification", starting: "Démarrage…", secureCapture: "Capture sécurisée", captureDescription: "Le parcours recueille le consentement, les données d’identité, les documents, le selfie et la preuve de vie directement via le service de vérification.", recentVerifications: "Vérifications récentes", requestFailed: "Échec de la demande", verificationFailed: "Échec de la vérification", captureLoading: "La capture d’identité est en cours de chargement",
  },
  am: {
    motto: "ለአፍሪካ የተገነባ፣ በሁሉም ቦታ የታመነ።", privacyByDesign: "ግላዊነት በንድፍ · የተመሰጠረ · ለኦዲት ዝግጁ", createProfile: "መለያዎን ይፍጠሩ", welcomeBack: "እንኳን ደህና መጡ", registerTitle: "በእምነት ማረጋገጥ ይጀምሩ።", loginTitle: "ወደ መለያዎ ይግቡ።", register: "ይመዝገቡ", login: "ይግቡ", fullName: "ሙሉ ስም", companyName: "የድርጅት ስም", workEmail: "የስራ ኢሜይል", password: "የይለፍ ቃል", createAccount: "መለያ ይፍጠሩ", pleaseWait: "እባክዎ ይጠብቁ…", confirmEmail: "ኢሜይልዎን ያረጋግጡ", confirmationSent: "የማረጋገጫ አገናኝ ወደ {email} ልከናል። ካረጋገጡ በኋላ መግባት ይችላሉ።", overview: "አጠቃላይ እይታ", verifications: "ማረጋገጫዎች", logout: "ውጣ", identityOperations: "የማንነት ስራዎች", welcome: "እንኳን ደህና መጡ፣ {name}።", operationsSubtitle: "በሚደገፉ የአፍሪካ ገበያዎች ውስጥ በፈቃድ የማንነት ማረጋገጫዎችን ያካሂዱ።", totalChecks: "ጠቅላላ ማረጋገጫዎች", approved: "የጸደቁ", provider: "አቅራቢ", newVerification: "አዲስ ማረጋገጫ", selectMarket: "ገበያ እና ማረጋገጫ ይምረጡ", country: "አገር", nigeria: "ናይጄሪያ", ethiopia: "ኢትዮጵያ", bvn: "የባንክ ማረጋገጫ ቁጥር", driversLicence: "መንጃ ፈቃድ", startVerification: "ደህንነቱ የተጠበቀ ማረጋገጫ ይጀምሩ", starting: "በመጀመር ላይ…", secureCapture: "ደህንነቱ የተጠበቀ መረጃ መሰብሰብ", captureDescription: "የማረጋገጫ ሂደቱ ፈቃድ፣ የማንነት መረጃ፣ ሰነዶች፣ የፊት ምስል እና የሕይወት ማረጋገጫን በማረጋገጫ አገልግሎቱ በቀጥታ ይሰበስባል።", recentVerifications: "የቅርብ ጊዜ ማረጋገጫዎች", requestFailed: "ጥያቄው አልተሳካም", verificationFailed: "ማረጋገጫው አልተሳካም", captureLoading: "የማንነት መሰብሰቢያው በመጫን ላይ ነው",
  },
  ar: {
    motto: "صُمم لأفريقيا، موثوق به في كل مكان.", privacyByDesign: "الخصوصية حسب التصميم · مشفّر · جاهز للتدقيق", createProfile: "أنشئ حسابك", welcomeBack: "مرحباً بعودتك", registerTitle: "ابدأ التحقق بثقة.", loginTitle: "سجّل الدخول إلى حسابك.", register: "التسجيل", login: "تسجيل الدخول", fullName: "الاسم الكامل", companyName: "اسم الشركة", workEmail: "بريد العمل", password: "كلمة المرور", createAccount: "إنشاء حساب", pleaseWait: "يرجى الانتظار…", confirmEmail: "أكد بريدك الإلكتروني", confirmationSent: "أرسلنا رابط تحقق إلى {email}. يمكنك تسجيل الدخول بعد التأكيد.", overview: "نظرة عامة", verifications: "عمليات التحقق", logout: "تسجيل الخروج", identityOperations: "عمليات الهوية", welcome: "مرحباً، {name}.", operationsSubtitle: "نفّذ عمليات تحقق بموافقة المستخدم في الأسواق الأفريقية المدعومة.", totalChecks: "إجمالي الفحوصات", approved: "المعتمدة", provider: "المزوّد", newVerification: "تحقق جديد", selectMarket: "اختر السوق ونوع التحقق", country: "الدولة", nigeria: "نيجيريا", ethiopia: "إثيوبيا", bvn: "رقم التحقق المصرفي", driversLicence: "رخصة القيادة", startVerification: "بدء التحقق الآمن", starting: "جارٍ البدء…", secureCapture: "التقاط آمن", captureDescription: "تجمع العملية الموافقة وبيانات الهوية وصور الوثائق والصورة الشخصية وإثبات الحياة مباشرة عبر خدمة التحقق.", recentVerifications: "عمليات التحقق الأخيرة", requestFailed: "فشل الطلب", verificationFailed: "فشل التحقق", captureLoading: "نظام التقاط الهوية قيد التحميل",
  },
  sw: {
    motto: "Imejengwa kwa Afrika, inaaminika kila mahali.", privacyByDesign: "Faragha kwa muundo · Imesimbwa · Tayari kwa ukaguzi", createProfile: "Fungua akaunti yako", welcomeBack: "Karibu tena", registerTitle: "Anza kuthibitisha kwa uhakika.", loginTitle: "Ingia kwenye akaunti yako.", register: "Jisajili", login: "Ingia", fullName: "Jina kamili", companyName: "Jina la kampuni", workEmail: "Barua pepe ya kazi", password: "Nenosiri", createAccount: "Fungua akaunti", pleaseWait: "Tafadhali subiri…", confirmEmail: "Thibitisha barua pepe", confirmationSent: "Tumetuma kiungo cha uthibitisho kwa {email}. Unaweza kuingia baada ya kuthibitisha.", overview: "Muhtasari", verifications: "Uthibitishaji", logout: "Toka", identityOperations: "Shughuli za utambulisho", welcome: "Karibu, {name}.", operationsSubtitle: "Fanya ukaguzi wa utambulisho wenye ridhaa katika masoko ya Afrika yanayotumika.", totalChecks: "Ukaguzi wote", approved: "Zilizoidhinishwa", provider: "Mtoa huduma", newVerification: "Uthibitishaji mpya", selectMarket: "Chagua soko na ukaguzi", country: "Nchi", nigeria: "Nigeria", ethiopia: "Ethiopia", bvn: "Nambari ya Uthibitishaji wa Benki", driversLicence: "Leseni ya udereva", startVerification: "Anza uthibitishaji salama", starting: "Inaanza…", secureCapture: "Ukusanyaji salama", captureDescription: "Mchakato hukusanya ridhaa, taarifa za utambulisho, picha za hati, selfie na uthibitisho wa uhai moja kwa moja kupitia huduma ya uthibitishaji.", recentVerifications: "Uthibitishaji wa hivi karibuni", requestFailed: "Ombi halikufaulu", verificationFailed: "Uthibitishaji haukufaulu", captureLoading: "Mfumo wa kunasa utambulisho unapakia",
  },
};

export function translate(locale: Locale, key: MessageKey, variables: Record<string, string> = {}) {
  return Object.entries(variables).reduce((text, [name, value]) => text.replace(`{${name}}`, value), messages[locale][key]);
}
