// =============================================================================
// DiJüzdan v1.6.1 — Yapılandırma ve Sabitler (config.js)
// Bu dosyaya Supabase Publishable/Anon anahtarını BİR KERE yapıştırman yeterli.
// İleride diğer dosyaları güncellediğinde bu dosyaya tekrar dokunman gerekmez.
// =============================================================================

const APP_VERSION = 'v1.6.1';

// Supabase Proje Bağlantı Bilgileri
const SUPABASE_URL = 'https://lmsaycconusszdnyhrkz.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_4ZqUJD1kWW1PxcukZoYhPA_AgGFyrQN';
const SUPABASE_TABLE = 'dijuzdan_data';
const SUPABASE_FEEDBACK_TABLE = 'dijuzdan_feedback';

// Türkçe Tarih Sabitleri
const MONTHS_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
];

const DAYS_SHORT_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

// Varsayılan Gelir, Gider ve Yatırım Kategorileri
const EXPENSE_CATEGORIES = [
  'Dışarıda Yemek',
  'Market',
  'Ulaşım',
  'Barınma / Yurt',
  'Faturalar & Abonelik',
  'Eğitim & Kitap',
  'Sosyal & Keyfi',
  'Giyim & Kişisel',
  'Sağlık',
  'Teknoloji',
  'Kart Ödemesi',
  'Diğer'
];

const INCOME_CATEGORIES = [
  'Maaş / Burs',
  'Part-Time / Freelance',
  'Aile Desteği',
  'Alacak Tahsilatı',
  'Satış / İkinci El',
  'Diğer Gelir'
];

const INVESTMENT_TYPES = ['Altın', 'Döviz', 'Hisse', 'Fon', 'Kripto', 'Diğer'];

// Grafik Renk Paleti (DiJüzdan Teal & Doğal Tonlar)
const CHART_COLORS = [
  '#0f766e', '#10b981', '#b87a28', '#c0564b', '#6366f1',
  '#0284c7', '#8b5cf6', '#d97706', '#ec4899', '#64748b'
];

// 18 Premium Kredi Kartı Gradient Teması
const CARD_THEMES = [
  { id: 'obsidian', name: 'Obsidyen Siyah', c1: '#18181b', c2: '#3f3f46' },
  { id: 'midnight', name: 'Gece Laciverti', c1: '#0f172a', c2: '#1e3a8a' },
  { id: 'emerald', name: 'Zümrüt Orman', c1: '#064e3b', c2: '#10b981' },
  { id: 'indigo', name: 'Kraliyet İndigo', c1: '#312e81', c2: '#6366f1' },
  { id: 'burgundy', name: 'Bordo Kadife', c1: '#7f1d1d', c2: '#dc2626' },
  { id: 'rosegold', name: 'Gül Altın', c1: '#9d174d', c2: '#f472b6' },
  { id: 'champagne', name: 'Şampanya Altın', c1: '#78350f', c2: '#d97706' },
  { id: 'titanium', name: 'Titanyum Gri', c1: '#334155', c2: '#64748b' },
  { id: 'teal', name: 'Okyanus Petrol', c1: '#134e4a', c2: '#14b8a6' },
  { id: 'coral', name: 'Gün Batımı Mercan', c1: '#9a3412', c2: '#fb7185' },
  { id: 'amethyst', name: 'Ametist Mor', c1: '#4c1d95', c2: '#a855f7' },
  { id: 'copper', name: 'Bakır Bronz', c1: '#7c2d12', c2: '#ea580c' },
  { id: 'glacier', name: 'Buzul Gümüş', c1: '#475569', c2: '#94a3b8' },
  { id: 'sage', name: 'Adaçayı Yeşili', c1: '#14532d', c2: '#4ade80' },
  { id: 'sapphire', name: 'Derin Safir', c1: '#172554', c2: '#0284c7' },
  { id: 'espresso', name: 'Mat Espresso', c1: '#292524', c2: '#78716c' },
  { id: 'cyber', name: 'Siber Menekşe', c1: '#581c87', c2: '#ec4899' },
  { id: 'ruby', name: 'Yakut Şarap', c1: '#4c0519', c2: '#be123c' }
];

// Uygulama Navigasyon Sekmeleri
const NAV_ITEMS = [
  { id: 'dashboard', label: 'Durum', icon: 'layout-dashboard' },
  { id: 'flow', label: 'Günlük Akış', icon: 'calendar-days' },
  { id: 'cards', label: 'Kredi Kartları', icon: 'credit-card' },
  { id: 'upcoming_in', label: 'Gelecek', icon: 'arrow-down-left' },
  { id: 'upcoming_out', label: 'Gidecek', icon: 'arrow-up-right' },
  { id: 'investments', label: 'Yatırım', icon: 'trending-up' },
  { id: 'settings', label: 'Ayarlar', icon: 'settings' },
  { id: 'feedback', label: 'Geri Bildirim', icon: 'message-square' },
  { id: 'help', label: 'Rehber & S.S.S.', icon: 'help-circle' }
];