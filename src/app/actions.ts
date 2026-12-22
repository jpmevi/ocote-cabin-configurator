'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ORDER_STATUSES } from '@/domain/orders';
import { LOCALES } from '@/i18n';
import { env } from '@/server/env';
import { HttpError, limit } from '@/server/http';
import { findOrderByToken, moveOrder, recordDeposit } from '@/server/orders';
import { startCheckout } from '@/server/payments';
import { checkPassword, closeSession, currentRole, openSession } from '@/server/session';

const locales = z.enum(LOCALES);

/** Next.js already refuses actions sent from another origin. This adds a limit per visitor. */
async function throttle(action: string, max: number, seconds: number) {
  await limit(new Request(env().APP_URL, { headers: await headers() }), action, max, seconds);
}

export type SignInState = { error?: 'wrong' | 'locked' };

export async function signIn(_: SignInState, form: FormData): Promise<SignInState> {
  const locale = locales.parse(form.get('locale'));
  try {
    await throttle('sign-in', 6, 900);
  } catch (error) {
    if (error instanceof HttpError) return { error: 'locked' };
    throw error;
  }
  const password = String(form.get('password') ?? '').slice(0, 200);
  if (!(await checkPassword(password))) return { error: 'wrong' };
  await openSession('owner');
  redirect(`/${locale}/panel`);
}

export async function openDemo(form: FormData) {
  const locale = locales.parse(form.get('locale'));
  if (env().DEMO_PANEL) await openSession('viewer');
  redirect(`/${locale}/panel`);
}

export async function signOut(form: FormData) {
  await closeSession();
  redirect(`/${locales.parse(form.get('locale'))}/panel`);
}

const move = z.object({ id: z.uuid(), from: z.enum(ORDER_STATUSES), to: z.enum(ORDER_STATUSES), locale: locales });
export type MoveState = { conflict?: boolean };

export async function changeStatus(_: MoveState, form: FormData): Promise<MoveState> {
  if ((await currentRole()) !== 'owner') throw new Error('Only the owner can change orders.');
  const { id, from, to, locale } = move.parse(Object.fromEntries(form));
  let conflict = false;
  try {
    await moveOrder(id, from, to);
  } catch (error) {
    if (!(error instanceof HttpError) || error.code !== 'conflict') throw error;
    conflict = true;
  }
  revalidatePath(`/${locale}/panel`);
  return { conflict };
}

const byToken = z.object({ token: z.string().length(32), locale: locales });

/** Stands in for Stripe while there is no test key. It cannot touch an order that Stripe handles. */
export async function paySimulated(form: FormData) {
  const { token, locale } = byToken.parse(Object.fromEntries(form));
  const found = await findOrderByToken(token);
  if (!found || found.order.provider !== 'simulated') redirect(`/${locale}`);
  const { order } = found;
  await recordDeposit({ orderId: order.id, paymentId: `simulated_${order.number}`, amount: order.deposit, currency: 'usd' });
  redirect(`/${locale}/order/${token}`);
}

export async function retryPayment(form: FormData) {
  const { token, locale } = byToken.parse(Object.fromEntries(form));
  await throttle('retry', 10, 600);
  const found = await findOrderByToken(token);
  if (!found || found.order.status !== 'awaiting_deposit') redirect(`/${locale}/order/${token}`);
  redirect(await startCheckout(found.order, found.design));
}
