// Same validation rules as the website's contact step.
export const isValidName = v => String(v || '').trim().length >= 2;
export const isValidPhone = v => /^[\d()+\-\s]{7,}$/.test(String(v || '').trim());
export const isValidEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
