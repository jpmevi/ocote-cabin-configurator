'use client';

import { useActionState } from 'react';
import { signIn } from '@/app/actions';
import type { Dictionary, Locale } from '@/i18n';
import styles from './dialog.module.css';

export function SignIn({ t, locale }: { t: Dictionary['panel']; locale: Locale }) {
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <form action={action} style={{ display: 'grid', gap: '1rem' }}>
      <input type="hidden" name="locale" value={locale} />
      <div className={styles.field}>
        <label htmlFor="password">{t.password}</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={200} aria-invalid={Boolean(state.error)} aria-describedby="password-error" />
        <p className={styles.error} id="password-error" role="alert">{state.error && t[state.error]}</p>
      </div>
      <button className="button" disabled={pending}>{t.enter}</button>
    </form>
  );
}
