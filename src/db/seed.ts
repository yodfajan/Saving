import type { Account, AccountKind, Category } from './db'

export const KIND_ICON: Record<AccountKind, string> = { bank: '🏦', ewallet: '📱', cash: '💵', other: '💳' }

export const defaultAccount: Omit<Account, 'id' | 'createdAt'> = {
  name: 'เงินสด / Cash',
  kind: 'cash',
  openingBalance: 0,
  color: '#1baf7a',
}

/** Name suggestions when creating an account (plain names, no logos). */
export const ACCOUNT_PRESETS: Record<'bank' | 'ewallet', string[]> = {
  bank: ['กสิกรไทย', 'ไทยพาณิชย์', 'กรุงเทพ', 'กรุงไทย', 'กรุงศรี', 'ทีทีบี', 'ออมสิน', 'ธ.ก.ส.', 'ยูโอบี', 'ซีไอเอ็มบี', 'เกียรตินาคินภัทร', 'แลนด์ แอนด์ เฮ้าส์'],
  ewallet: ['TrueMoney Wallet', 'ShopeePay', 'Rabbit LINE Pay', 'เป๋าตัง'],
}

/** Categorical palette in fixed order (validated for CVD on adjacent pairs). */
export const PALETTE = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']

export const OTHER_COLOR = '#898781'

/** Built-in expense category for transfer fees. */
export const FEE_CATEGORY = { nameTh: 'ค่าธรรมเนียม', nameEn: 'Fees', icon: '🏧', color: '#6250d6' }

/** Paying the credit card bill. */
export const CREDIT_CARD_CATEGORY = { nameTh: 'บัตรเครดิต', nameEn: 'Credit card', icon: '💳', color: PALETTE[6] }

/**
 * Money put aside is not spending: investments, the emergency fund and savings
 * are their own type, so they never count as expenses.
 */
export const SAVING_CATEGORIES: Omit<Category, 'id'>[] = [
  { type: 'saving', key: 'invest', nameTh: 'ลงทุน', nameEn: 'Investment', icon: '📊', color: PALETTE[0] },
  { type: 'saving', key: 'emergency', nameTh: 'เงินฉุกเฉิน', nameEn: 'Emergency fund', icon: '🛟', color: PALETTE[1] },
  { type: 'saving', key: 'savings', nameTh: 'เงินออม', nameEn: 'Savings', icon: '🐷', color: PALETTE[2] },
]

export const defaultCategories: Omit<Category, 'id'>[] = [
  { type: 'income', nameTh: 'เงินเดือน', nameEn: 'Salary', icon: '💼', color: PALETTE[0] },
  { type: 'income', nameTh: 'รายได้ธุรกิจ', nameEn: 'Business revenue', icon: '🏪', color: PALETTE[1] },
  { type: 'income', nameTh: 'งานฟรีแลนซ์', nameEn: 'Freelance', icon: '💻', color: PALETTE[2] },
  { type: 'income', nameTh: 'ดอกเบี้ย/ปันผล', nameEn: 'Interest/Dividend', icon: '📈', color: PALETTE[3] },
  { type: 'income', nameTh: 'อื่นๆ', nameEn: 'Other', icon: '💰', color: OTHER_COLOR },
  { type: 'expense', nameTh: 'อาหาร', nameEn: 'Food', icon: '🍜', color: PALETTE[0] },
  { type: 'expense', nameTh: 'เดินทาง', nameEn: 'Transport', icon: '🚗', color: PALETTE[1] },
  { type: 'expense', nameTh: 'ช้อปปิ้ง', nameEn: 'Shopping', icon: '🛍️', color: PALETTE[2] },
  { type: 'expense', nameTh: 'บิล/ค่าน้ำไฟ', nameEn: 'Bills', icon: '🧾', color: PALETTE[3] },
  { type: 'expense', nameTh: 'สุขภาพ', nameEn: 'Health', icon: '💊', color: PALETTE[4] },
  { type: 'expense', nameTh: 'บันเทิง', nameEn: 'Entertainment', icon: '🎬', color: PALETTE[5] },
  { type: 'expense', key: 'creditCard', ...CREDIT_CARD_CATEGORY },
  { type: 'expense', key: 'fee', ...FEE_CATEGORY },
  { type: 'expense', nameTh: 'อื่นๆ', nameEn: 'Other', icon: '📦', color: OTHER_COLOR },
  ...SAVING_CATEGORIES,
]
