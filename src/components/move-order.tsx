'use client';

import { useActionState } from 'react';
import { changeStatus } from '@/app/actions';
import type { OrderStatus } from '@/domain/orders';
import styles from './move-order.module.css';

interface Props {
  id: string;
  from: OrderStatus;
  options: { to: OrderStatus; label: string }[];
  locale: string;
  disabled: boolean;
  conflictText: string;
}

export function MoveOrder({ id, from, options, locale, disabled, conflictText }: Props) {
  const [state, action, pending] = useActionState(changeStatus, {});
  return (
    <form action={action} className={styles.move}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="from" value={from} />
      <input type="hidden" name="locale" value={locale} />
      {options.map((o) => (
        <button key={o.to} name="to" value={o.to} className="button" data-tone={o.to === 'cancelled' ? 'quiet' : undefined} disabled={disabled || pending}>{o.label}</button>
      ))}
      <p role="status">{state.conflict ? conflictText : ''}</p>
    </form>
  );
}
