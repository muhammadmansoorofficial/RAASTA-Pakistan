import type {
  AuditLogEntry,
  ContactMessage,
  DocumentGuide,
  MonitoredSource,
  NationalUpdate,
  NotificationSubscription,
  Opportunity,
  ProblemReport,
  SyncEngineState,
} from '../src/types.ts';
import {
  ENGINE_SEED_AUDIT_LOGS,
  ENGINE_SEED_SOURCES,
  ENGINE_SEED_STATE,
  ENGINE_SEED_UPDATES,
} from './engineSeed.ts';

export interface AdminCredential {
  salt: string;
  hash: string;
  createdAt: string;
}

export interface DatabaseSchema {
  opportunities: Opportunity[];
  guides: DocumentGuide[];
  problems: ProblemReport[];
  contactMessages: ContactMessage[];
  adminCredential: AdminCredential | null;
  monitoredSources: MonitoredSource[];
  nationalUpdates: NationalUpdate[];
  notificationSubscriptions: NotificationSubscription[];
  syncAuditLogs: AuditLogEntry[];
  syncEngineState: SyncEngineState;
}

export const SEED_DATA: DatabaseSchema = {
  adminCredential: null,
  monitoredSources: ENGINE_SEED_SOURCES,
  nationalUpdates: ENGINE_SEED_UPDATES,
  notificationSubscriptions: [],
  syncAuditLogs: ENGINE_SEED_AUDIT_LOGS,
  syncEngineState: ENGINE_SEED_STATE,
  opportunities: [],
  guides: [
    {
      id: 'guide-cnic',
      slug: 'nadra-cnic',
      titleEn: 'How to Apply or Renew CNIC (NADRA)',
      titleUr: 'قومی شناختی کارڈ (CNIC) بنوانے یا تجدید کا آسان طریقہ',
      authorityEn: 'NADRA (National Database & Registration Authority)',
      authorityUr: 'نادرا (نیشنل ڈیٹا بیس اینڈ رجسٹریشن اتھارٹی)',
      province: 'Federal',
      summaryEn:
        'Step-by-step plain guide for first-time 18+ CNIC, renewal, or Pak-Identity online tracking.',
      summaryUr:
        '18 سال کی عمر میں پہلی بار شناختی کارڈ بنوانے، تجدید کروانے یا آن لائن ٹریکنگ کا آسان طریقہ۔',
      requiredDocsEn: [
        'Original Birth Certificate or NADRA Child Registration Certificate (B-Form)',
        'Original CNIC of Mother or Father (or blood relative for verification)',
        'Matric Certificate (if educated, for exact date of birth & name spelling)',
        'Expired CNIC (in case of renewal only)',
      ],
      requiredDocsUr: [
        'اصل پیدائشی سرٹیفکیٹ یا نادرا ب فارم (CRC)',
        'والد یا والدہ کا اصل شناختی کارڈ (بائیومیٹرک تصدیق کے لیے)',
        'میٹرک کی سند (اگر تعلیم یافتہ ہوں تو نام اور تاریخ پیدائش کے لیے)',
        'پرانا شناختی کارڈ (صرف تجدید کی صورت میں)',
      ],
      stepsEn: [
        'Collect your original B-Form / Birth Certificate and bring one parent (or blood relative) with their original CNIC.',
        'Visit your nearest NADRA Registration Center (or use the official Pak-Identity portal/app for renewal).',
        'Take a queue token at the entrance desk and wait for biometric fingerprint & photograph capture.',
        'Carefully check your Urdu and English name spelling on the printed review slip before signing.',
        'Pay the official fee at the NADRA counter or via e-Sahulat/JazzCash/Easypaisa and keep your tracking receipt safely.',
      ],
      stepsUr: [
        'اپنا اصل ب فارم / پیدائشی سرٹیفکیٹ لیں اور والد یا والدہ (یا قریبی خونی رشتہ دار) کو ان کے اصل شناختی کارڈ کے ساتھ لے جائیں۔',
        'قریبی نادرا رجسٹریشن سینٹر تشریف لے جائیں (تجدید کے لیے Pak-Identity ایپ بھی استعمال ہو سکتی ہے)۔',
        'کاؤنٹر سے ٹوکن لیں اور تصویر و فنگر پرنٹس کی باری کا انتظار کریں۔',
        'پرنٹ شدہ فارم پر اپنا نام اردو اور انگریزی میں اچھی طرح چیک کر کے دستخط کریں۔',
        'مقررہ سرکاری فیس کاؤنٹر پر جمع کرائیں اور ٹریکنگ رسید سنبھال کر رکھیں۔',
      ],
      feeNoteEn:
        'Official Normal, Urgent, and Executive fees change periodically. Always confirm current rates directly on id.nadra.gov.pk before paying.',
      feeNoteUr:
        'نارمل، ارجنٹ اور ایگزیکٹو فیس وقتاً فوقتاً تبدیل ہوتی ہے۔ ادائیگی سے پہلے ہمیشہ id.nadra.gov.pk پر تازہ فیس چیک کریں۔',
      officialUrl: 'https://www.nadra.gov.pk/',
      verifiedSource: true,
      lastVerifiedDate: '2026-11-22',
      isDemo: false,
    },
    {
      id: 'guide-domicile',
      slug: 'sindh-domicile-prc',
      titleEn: 'Sindh Domicile & PRC (Form-D / Form-C)',
      titleUr: 'سندھ ڈومیسائل اور پی آر سی (PRC) بنوانے کا طریقہ',
      authorityEn: 'Deputy Commissioner Office / e-Services Sindh',
      authorityUr: 'ڈپٹی کمشنر آفس / ای سروسز سندھ',
      province: 'Sindh',
      summaryEn:
        'Essential document for Sindh university admissions, scholarships, and provincial government jobs.',
      summaryUr:
        'سندھ کی یونیورسٹیوں میں داخلے، اسکالرشپ اور سرکاری ملازمتوں کے لیے نہایت ضروری دستاویز۔',
      requiredDocsEn: [
        'Applicant CNIC or B-Form (copy + original)',
        'Father / Guardian CNIC and Father Domicile (if available)',
        'Birth Certificate (Union Council / NADRA)',
        'Educational Certificates (Matric / Inter Marksheets)',
        'Utility Bill or Rental Agreement / Residence Proof in the District',
        '2–4 Passport-size Photographs (blue/white background)',
      ],
      requiredDocsUr: [
        'درخواست گزار کا شناختی کارڈ یا ب فارم (اصل اور کاپی)',
        'والد کا شناختی کارڈ اور والد کا ڈومیسائل (اگر موجود ہو)',
        'پیدائشی سرٹیفکیٹ (یونین کونسل / نادرا)',
        'تعلیمی اسناد (میٹرک / انٹر مارک شیٹ)',
        'بجلی یا گیس کا بل / رہائش کا ثبوت',
        '2 سے 4 پاسپورٹ سائز تصاویر',
      ],
      stepsEn: [
        'Check whether your district Deputy Commissioner office uses Sindh e-Services online portal or physical Domicile Branch counter.',
        'Fill out Form-P (for Domicile) and Form-D / Form-C (for Permanent Residence Certificate).',
        'Get the application form and photographs attested by a Grade-17 or above Government Officer if required by your DC office.',
        'Deposit the official government treasury challan (National Bank of Pakistan) — never pay unreceipted cash to middlemen.',
        'Submit the file at the DC Domicile counter and collect your receipt with verification date.',
      ],
      stepsUr: [
        'اپنے ضلع کے ڈپٹی کمشنر دفتر یا سندھ ای سروسز پورٹل سے معلوم کریں کہ آن لائن یا کاؤنٹر پر درخواست جمع ہوگی۔',
        'ڈومیسائل (Form-P) اور پی آر سی (Form-D / C) کا فارم مکمل پُر کریں۔',
        'ضرورت کے مطابق گریڈ 17 کے سرکاری افسر سے فارم اور تصاویر تصدیق کروائیں۔',
        'نیشنل بینک میں سرکاری چالان جمع کرائیں — کسی ایجنٹ کو اضافی پیسے نہ دیں۔',
        'فائل ڈپٹی کمشنر آفس کے کاؤنٹر پر جمع کرا کر وصولی کی رسید لیں۔',
      ],
      feeNoteEn:
        'Official challan fees are nominal government treasury charges. Verify exact challan code at your district DC office or sindh.gov.pk.',
      feeNoteUr:
        'سرکاری چالان فیس بہت کم ہوتی ہے۔ درست چالان کوڈ ہمیشہ اپنے ضلع کے ڈی سی آفس یا sindh.gov.pk سے تصدیق کریں۔',
      officialUrl: 'https://sindh.gov.pk/',
      verifiedSource: true,
      lastVerifiedDate: '2026-11-20',
      isDemo: false,
    },
    {
      id: 'guide-passport',
      slug: 'pakistani-passport',
      titleEn: 'Pakistani Machine-Readable / e-Passport Guide',
      titleUr: 'پاکستانی پاسپورٹ (نیا یا تجدید) بنوانے کا طریقہ',
      authorityEn: 'Directorate General of Immigration & Passports (DGIP)',
      authorityUr: 'ڈائریکٹوریٹ جنرل آف امیگریشن اینڈ پاسپورٹس',
      province: 'Federal',
      summaryEn:
        'Clear checklist for visiting Regional Passport Offices (Karachi, Hyderabad, Sukkur, etc.) or renewing online.',
      summaryUr:
        'علاقائی پاسپورٹ آفس جانے یا آن لائن پاسپورٹ تجدید کروانے کے لیے مکمل اور آسان رہنمائی۔',
      requiredDocsEn: [
        'Original valid CNIC / NICOP (or B-Form + parents CNIC for minors under 18)',
        'Original Passport Fee Deposit Receipt (NBP or Passport Fee Asaan App)',
        'Previous Passport (if applying for renewal)',
        'NOC (No Objection Certificate) if employed in a government department',
      ],
      requiredDocsUr: [
        'اصل اور کارآمد شناختی کارڈ (18 سال سے کم بچوں کے لیے ب فارم اور والدین کا شناختی کارڈ)',
        'فیس جمع کرانے کی اصل رسید (NBP یا Passport Fee Asaan ایپ)',
        'پرانا پاسپورٹ (اگر تجدید کروا رہے ہوں)',
        'این او سی (صرف سرکاری ملازمین کے لیے)',
      ],
      stepsEn: [
        'Pay the official passport fee first using the official "Passport Fee Asaan" app or National Bank of Pakistan branch.',
        'Visit your Regional Passport Office early with original CNIC and fee receipt (no photocopies needed at counter in most e-offices, carry copies as backup).',
        'Complete token issuance, photograph, biometric fingerprints, and data entry verification.',
        'Verify your spelling, passport validity (5 or 10 years), and pages before final submission.',
        'Track passport readiness via official SMS service or onlinemrp.dgip.gov.pk.',
      ],
      stepsUr: [
        'سب سے پہلے سرکاری Passport Fee Asaan ایپ یا نیشنل بینک کے ذریعے پاسپورٹ فیس جمع کرائیں۔',
        'اصل شناختی کارڈ اور فیس رسید لے کر قریبی پاسپورٹ آفس تشریف لے جائیں۔',
        'ٹوکن، تصویر، فنگر پرنٹس اور ڈیٹا انٹری کا مرحلہ مکمل کریں۔',
        'جمع کرنے سے پہلے اپنے نام کے ہجے، مدت (5 یا 10 سال) اور صفحات ضرور چیک کریں۔',
        'سرکاری ایس ایم ایس یا onlinemrp.dgip.gov.pk سے اپنا اسٹیٹس چیک کریں۔',
      ],
      feeNoteEn:
        'Fees vary by 36/72/100 pages, 5 vs 10 years, Normal vs Urgent, and e-Passport. Verify current official fee schedule at dgip.gov.pk.',
      feeNoteUr:
        'فیس کا دارومدار صفحات، مدت (5 یا 10 سال) اور نارمل/ارجنٹ کیٹیگری پر ہے۔ درست فیس dgip.gov.pk پر دیکھیں۔',
      officialUrl: 'https://dgip.gov.pk/',
      verifiedSource: true,
      lastVerifiedDate: '2026-11-21',
      isDemo: false,
    },
    {
      id: 'guide-license',
      slug: 'sindh-driving-license',
      titleEn: 'Sindh Driving License (Learner & Permanent)',
      titleUr: 'سندھ ڈرائیونگ لائسنس (لرنر اور مستقل) بنوانے کا طریقہ',
      authorityEn: 'Driving License Sindh (DLS — Sindh Police)',
      authorityUr: 'ڈرائیونگ لائسنس سندھ (سندھ پولیس)',
      province: 'Sindh',
      summaryEn:
        'How to get a Learner Permit online or at DLS branches (Clifton, Korangi, Nazimabad, Hyderabad, Sukkur) and pass the permanent test.',
      summaryUr:
        'آن لائن یا DLS برانچ سے لرنر پرمٹ بنوانے اور مستقل ڈرائیونگ ٹیسٹ پاس کرنے کا طریقہ۔',
      requiredDocsEn: [
        'Original valid CNIC + 2 copies',
        'Medical Fitness Certificate (available at DLS center medical counter)',
        'Original Learner Permit (held for at least 42 days before permanent test)',
      ],
      requiredDocsUr: [
        'اصل شناختی کارڈ اور 2 فوٹو کاپیاں',
        'میڈیکل فٹنس سرٹیفکیٹ (سینٹر کے اندر میڈیکل کاؤنٹر سے ملتا ہے)',
        'اصل لرنر پرمٹ (مستقل ٹیسٹ سے کم از کم 42 دن پرانا ہو)',
      ],
      stepsEn: [
        'Apply for a Learner License online at dls.gos.pk or visit a Sindh Police DLS branch with your original CNIC.',
        'Hold the Learner Permit for the mandatory waiting period (typically 42 days for car/bike).',
        'Book/visit your DLS branch for medical check, computerized road-sign theory test, and practical driving track test.',
        'Upon passing, pay the official card fee at the bank counter inside DLS and receive your receipt.',
      ],
      stepsUr: [
        'dls.gos.pk پر آن لائن یا قریبی ڈرائیونگ لائسنس برانچ سے لرنر پرمٹ حاصل کریں۔',
        'مستقل ٹیسٹ سے پہلے لرنر پرمٹ کی مقررہ مدت (عموماً 42 دن) مکمل کریں۔',
        'برانچ میں جا کر میڈیکل چیک، کمپیوٹرائزڈ ٹریفک سائن ٹیسٹ اور عملی ڈرائیونگ ٹیسٹ دیں۔',
        'پاس ہونے کے بعد سینٹر کے بینک کاؤنٹر پر سرکاری فیس جمع کرا کے رسید لیں۔',
      ],
      feeNoteEn:
        'Check exact motorcycle, LTV, HTV, and learner fee schedules directly on dls.gos.pk.',
      feeNoteUr:
        'موٹر سائیکل، کار (LTV) اور بڑی گاڑی (HTV) کی درست فیس dls.gos.pk پر چیک کریں۔',
      officialUrl: 'https://dls.gos.pk/',
      verifiedSource: true,
      lastVerifiedDate: '2026-11-19',
      isDemo: false,
    },
    {
      id: 'guide-hec',
      slug: 'hec-degree-attestation',
      titleEn: 'HEC Degree & Transcript Attestation',
      titleUr: 'ایچ ای سی (HEC) سے ڈگری تصدیق کرانے کا طریقہ',
      authorityEn: 'Higher Education Commission (HEC)',
      authorityUr: 'ہائر ایجوکیشن کمیشن (HEC)',
      province: 'Federal',
      summaryEn:
        'Required before MOFA attestation, foreign university applications, and many senior jobs.',
      summaryUr:
        'بیرون ملک تعلیم، ملازمت اور وزارت خارجہ (MOFA) سے تصدیق کے لیے ضروری مرحلہ۔',
      requiredDocsEn: [
        'Original Degrees & Transcripts (from Matric up to highest degree)',
        'CNIC / Passport copy',
        'HEC E-Portal Online Application & Printed Receipt',
      ],
      requiredDocsUr: [
        'اصل ڈگریاں اور ٹرانسکرپٹس (میٹرک سے آخری ڈگری تک)',
        'شناختی کارڈ یا پاسپورٹ کی کاپی',
        'ایچ ای سی ای پورٹل کی آن لائن درخواست اور پرنٹ رسید',
      ],
      stepsEn: [
        'Create an account on eservices.hec.gov.pk and upload clear scans of your degrees and transcripts.',
        'Submit your application for initial online scrutiny by HEC.',
        'Once approved for slot booking, choose Urgent (in-person at Karachi/Islamabad/Lahore/Peshawar/Quetta HEC center) or Courier mode (TCS).',
        'Pay the official per-document attestation fee shown on the HEC portal and keep your tracking slip.',
      ],
      stepsUr: [
        'eservices.hec.gov.pk پر اکاؤنٹ بنائیں اور اپنی تمام ڈگریوں کے صاف اسکین اپ لوڈ کریں۔',
        'ابتدائی آن لائن جانچ پڑتال کے لیے درخواست جمع کرائیں۔',
        'منظوری کے بعد کراچی یا دیگر علاقائی ایچ ای سی سینٹر کی تاریخ منتخب کریں یا کوریئر سروس چنیں۔',
        'پورٹل پر ظاہر ہونے والی سرکاری فیس جمع کرا کے ٹریکنگ سلپ سنبھالیں۔',
      ],
      feeNoteEn:
        'Confirm exact per-page original vs photocopy attestation fees on eservices.hec.gov.pk.',
      feeNoteUr:
        'اصل ڈگری اور کاپی کی تصدیق کی درست فیس eservices.hec.gov.pk پر دیکھیں۔',
      officialUrl: 'https://eservices.hec.gov.pk/',
      verifiedSource: true,
      lastVerifiedDate: '2026-11-16',
      isDemo: false,
    },
  ],
  problems: [],
  contactMessages: [],
};
