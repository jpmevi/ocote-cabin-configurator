import { fill, type Dictionary } from '@/i18n';
import type { QuoteLine } from './pricing';
import { EXTRAS } from './cabin';

/** The words for one line of a quote, for example "Wood" and "Larch". */
export function describeLine(line: QuoteLine, t: Dictionary): { group: string; option: string } {
  const { options } = t;
  if (line.key === 'base') return { group: options.modules.label, option: fill(options.base, { n: line.option }) };
  if ((EXTRAS as readonly string[]).includes(line.key)) {
    return { group: options.extras.label, option: options.extras.values[line.key as keyof typeof options.extras.values] };
  }
  const group = options[line.key as 'wood' | 'windows' | 'roof' | 'interior'];
  return { group: group.label, option: (group.values as Record<string, string>)[line.option] };
}
