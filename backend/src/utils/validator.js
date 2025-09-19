const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const hasUpperCase = (value) => /[A-Z]/.test(value);
const hasLowerCase = (value) => /[a-z]/.test(value);
const hasNumber = (value) => /\d/.test(value);
const hasSymbol = (value) => /[^A-Za-z0-9]/.test(value);

const sanitizeEmail = (email) => String(email || '').trim().toLowerCase();

const validateEmail = (email) => EMAIL_REGEX.test(sanitizeEmail(email));

const validatePassword = (password) => {
  const value = String(password || '');
  const errors = [];
  if (value.length < 12) errors.push('No mínimo 12 caracteres');
  if (!hasUpperCase(value)) errors.push('Inclua pelo menos uma letra maiúscula');
  if (!hasLowerCase(value)) errors.push('Inclua pelo menos uma letra minúscula');
  if (!hasNumber(value)) errors.push('Inclua pelo menos um número');
  if (!hasSymbol(value)) errors.push('Inclua pelo menos um símbolo');
  return {
    valid: errors.length === 0,
    errors,
  };
};

const validateName = (name) => {
  const value = String(name || '').trim();
  return value.length >= 2 && value.length <= 60;
};

module.exports = {
  sanitizeEmail,
  validateEmail,
  validatePassword,
  validateName,
};
