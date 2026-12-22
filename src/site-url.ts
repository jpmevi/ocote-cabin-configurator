/** The public address. Vercel provides its own, so APP_URL is only needed elsewhere or with a custom domain. */
export function siteUrl() {
  const { APP_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  return APP_URL || (VERCEL_PROJECT_PRODUCTION_URL ? `https://${VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');
}
