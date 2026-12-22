import { hashPassword } from '@/server/session';

const password = process.argv[2];
if (!password || password.length < 12) {
  console.error('Usage: npm run panel:password -- "a password with 12 characters or more"');
  process.exit(1);
}
console.log(`ADMIN_PASSWORD_HASH=${await hashPassword(password)}`);
