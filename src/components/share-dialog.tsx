'use client';

import { useRef, useState } from 'react';
import type { Dictionary } from '@/i18n';
import { Dialog } from './dialog';
import styles from './dialog.module.css';

export function ShareDialog({ t, open, link, onClose }: { t: Dictionary['share']; open: boolean; link: string; onClose: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Older browsers and insecure pages: select the text and use the classic command.
      field.current?.select();
      document.execCommand('copy');
    }
    setCopied(link);
  };
  return (
    <Dialog open={open} onClose={onClose} title={t.title}>
      <p>{t.text}</p>
      <div className={styles.field}>
        <input ref={field} readOnly value={link} aria-label={t.label} onFocus={(event) => event.target.select()} />
      </div>
      <button type="button" className="button" onClick={copy}>{copied === link && link ? t.copied : t.copy}</button>
      <button type="button" className={styles.plain} onClick={onClose}>{t.close}</button>
    </Dialog>
  );
}
