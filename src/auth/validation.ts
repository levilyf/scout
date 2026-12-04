export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): string | null {
  const normalized = normalizeEmail(email);
  if (!normalized) return 'Email is required';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return 'Enter a valid email';
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Password is required';
  if (password.length < 8) return 'Password must be at least 8 characters';
  return null;
}

export function validateSignupPassword(password: string): string | null {
  const basicError = validatePassword(password);
  if (basicError) return basicError;
  if (!/[a-z]/.test(password)) return 'Add at least one lowercase letter (a–z)';
  if (!/[A-Z]/.test(password)) return 'Add at least one uppercase letter (A–Z)';
  if (!/[0-9]/.test(password)) return 'Add at least one number (0–9)';
  const allowedSpecialCharacters = "!@#$%^&*()_+-=[]{};':\"|<>?,./`~\\";
  if (!Array.from(password).some((character) => allowedSpecialCharacters.includes(character))) {
    return 'Add at least one special character (for example, ! or @)';
  }
  return null;
}
