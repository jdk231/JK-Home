export function readAuthConfig(env = process.env) {
  const password = env.APP_PASSWORD;
  if (typeof password !== 'string' || password.trim().length < 12 || password.length > 1024) {
    throw new Error('Set APP_PASSWORD to a unique password of 12–1024 characters before starting Calendar App.');
  }
  if (![undefined, '', 'true', 'false', true, false].includes(env.COOKIE_SECURE)) {
    throw new Error('COOKIE_SECURE must be true or false. Use true only when accessing the app through HTTPS.');
  }
  return { password, cookieSecure: env.COOKIE_SECURE === 'true' || env.COOKIE_SECURE === true };
}
