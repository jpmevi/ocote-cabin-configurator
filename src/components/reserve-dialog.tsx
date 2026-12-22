'use client';

import { useState, type FormEvent } from 'react';
import type { Cabin } from '@/domain/cabin';
import type { Quote } from '@/domain/pricing';
import type { Locale } from '@/i18n';
import { fill, formatMoney } from '@/i18n/format';
import { post } from './api';
import type { DesignerWords } from './designer';
import { Dialog } from './dialog';
import styles from './dialog.module.css';

interface Props {
  t: DesignerWords;
  locale: Locale;
  open: boolean;
  design: { slug: string } | { cabin: Cabin };
  quote: Quote;
  onClose: () => void;
}

export function ReserveDialog({ t, locale, open, design, quote, onClose }: Props) {
  const [errors, setErrors] = useState<{ name?: string; email?: string; form?: string }>({});
  const [sending, setSending] = useState(false);
  const money = (cents: number) => formatMoney(cents, locale);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name')).trim();
    const email = String(data.get('email')).trim();
    const found = {
      name: name.length < 2 ? t.reserve.nameError : undefined,
      email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? undefined : t.reserve.emailError,
    };
    setErrors(found);
    if (found.name || found.email) {
      form.querySelector<HTMLInputElement>(`[name='${found.name ? 'name' : 'email'}']`)?.focus();
      return;
    }
    setSending(true);
    const result = await post<{ url: string }>('/api/orders', { design, name, email, locale });
    if ('error' in result) {
      setErrors({ form: t.errors[result.error] });
      setSending(false);
      return;
    }
    window.location.assign(result.data.url);
  };

  const field = (name: 'name' | 'email', type: string, autoComplete: string, maxLength: number) => (
    <div className={styles.field}>
      <label htmlFor={`reserve-${name}`}>{t.reserve[name]}</label>
      <input id={`reserve-${name}`} name={name} type={type} autoComplete={autoComplete} maxLength={maxLength} aria-invalid={Boolean(errors[name])} aria-describedby={`reserve-${name}-error`} />
      <p className={styles.error} id={`reserve-${name}-error`}>{errors[name]}</p>
    </div>
  );

  return (
    <Dialog open={open} onClose={onClose} title={t.reserve.title}>
      <p>{fill(t.reserve.text, { deposit: money(quote.deposit), balance: money(quote.balance) })}</p>
      <form onSubmit={submit} noValidate style={{ display: 'grid', gap: '1rem' }}>
        {field('name', 'text', 'name', 80)}
        {field('email', 'email', 'email', 160)}
        <p className={styles.note}>{t.reserve.test}</p>
        <button className="button" disabled={sending}>{sending ? t.reserve.sending : t.reserve.submit}</button>
        <p className={styles.error} role="alert">{errors.form}</p>
      </form>
      <button type="button" className={styles.plain} onClick={onClose}>{t.reserve.close}</button>
    </Dialog>
  );
}
