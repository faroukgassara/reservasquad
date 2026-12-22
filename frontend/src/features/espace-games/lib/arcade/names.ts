import type { Locale } from '../i18n';

/** Names that come in lists, in the order of the rules. */
type Names = Record<Locale, readonly string[]>;

export const RANK_NAMES: Names = {
    fr: ['Bronze', 'Argent', 'Or', 'Diamant', 'Légende'],
    en: ['Bronze', 'Silver', 'Gold', 'Diamond', 'Legend'],
    ar: ['البرونز', 'الفضة', 'الذهب', 'الماس', 'الأسطورة'],
};

/** La tour de livres: the scenery of each level. The last one stays. */
export const SCENE_NAMES: Names = {
    fr: ['La médina', 'Les nuages', 'Le coucher du soleil', 'Le crépuscule', 'La nuit', 'Les étoiles', 'L’espace'],
    en: ['The medina', 'The clouds', 'Sunset', 'Dusk', 'The night', 'The stars', 'Space'],
    ar: ['المدينة العتيقة', 'السحاب', 'غروب الشمس', 'الشفق', 'الليل', 'النجوم', 'الفضاء'],
};

/** Written on the books; each one shows only where it fits. */
export const BOOK_TITLES: Names = {
    fr: [
        'Thermodynamique',
        'Chimie organique',
        'Microéconomie',
        'Électronique',
        'Comptabilité',
        'Architecture',
        'Philosophie',
        'Statistiques',
        'Biochimie',
        'Physiologie',
        'Marketing',
        'Mécanique',
        'Droit civil',
        'Analyse I',
        'Anatomie',
        'Algèbre',
        'Histoire',
        'Gestion',
        'Python',
        'Maths',
        'Droit',
        'Bio',
        'C++',
    ],
    en: [
        'Thermodynamics',
        'Organic chemistry',
        'Microeconomics',
        'Electronics',
        'Accounting',
        'Architecture',
        'Philosophy',
        'Statistics',
        'Biochemistry',
        'Physiology',
        'Marketing',
        'Mechanics',
        'Civil law',
        'Calculus I',
        'Anatomy',
        'Algebra',
        'History',
        'Management',
        'Python',
        'Maths',
        'Law',
        'Bio',
        'C++',
    ],
    ar: [
        'الديناميكا الحرارية',
        'الكيمياء العضوية',
        'الاقتصاد الجزئي',
        'الإلكترونيك',
        'المحاسبة',
        'الهندسة المعمارية',
        'الفلسفة',
        'الإحصاء',
        'الكيمياء الحيوية',
        'علم وظائف الأعضاء',
        'التسويق',
        'الميكانيك',
        'القانون المدني',
        'التحليل 1',
        'علم التشريح',
        'الجبر',
        'التاريخ',
        'التصرف',
        'Python',
        'رياضيات',
        'قانون',
        'أحياء',
        'C++',
    ],
};

/** Le grand oral: what each member of the jury asks about. */
export const JURY_SIGNS: Names = {
    fr: ['Sciences', 'Culture', 'Maths'],
    en: ['Science', 'Culture', 'Maths'],
    ar: ['علوم', 'ثقافة', 'رياضيات'],
};
