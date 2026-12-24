export const PASSWORD_REQUIREMENTS =
  "Password must be at least 8 characters with uppercase, lowercase, number and special character";

export const isStrongPassword = (password: string): boolean =>
  password.length >= 8 &&
  /[A-Z]/.test(password) &&
  /[a-z]/.test(password) &&
  /[0-9]/.test(password) &&
  /[!@#$%^&*()\-_=+]/.test(password);
