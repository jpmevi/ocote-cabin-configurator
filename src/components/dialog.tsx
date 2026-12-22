'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import styles from './dialog.module.css';

/** The browser's own dialog: focus stays inside, Escape closes it and focus returns to the button that opened it. */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className={styles.body}>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
