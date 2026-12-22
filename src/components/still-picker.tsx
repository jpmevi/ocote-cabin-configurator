'use client';

import Image from 'next/image';
import { useId, useState, type ReactNode } from 'react';
import styles from './still-picker.module.css';

export interface StillOption {
  value: string;
  name: string;
  note: string;
  color: string;
  image: string;
  alt: string;
}

/** A large picture with the choices that change it. All pictures share one viewpoint, so only the material moves. */
export function StillPicker({ options, legend, layout, children }: { options: StillOption[]; legend: string; layout: 'below' | 'beside'; children: ReactNode }) {
  const [value, setValue] = useState(options[0].value);
  const [seen, setSeen] = useState([options[0].value]);
  const name = useId();
  return (
    <div className={styles.picker} data-layout={layout}>
      {layout === 'below' && <div className={styles.above}>{children}</div>}
      <div className={styles.picture}>
        {options.filter((o) => seen.includes(o.value)).map((o) => (
          <Image key={o.value} src={o.image} alt={o.value === value ? o.alt : ''} aria-hidden={o.value !== value} data-shown={o.value === value} fill sizes={layout === 'beside' ? '(max-width: 799px) 100vw, 66vw' : '100vw'} />
        ))}
      </div>
      <div className={styles.side}>
        {layout === 'beside' && children}
        <fieldset>
          <legend className="visually-hidden">{legend}</legend>
          {options.map((o) => (
            <label key={o.value} className={styles.choice}>
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={o.value === value}
                onChange={() => {
                  setSeen((list) => (list.includes(o.value) ? list : [...list, o.value]));
                  setValue(o.value);
                }}
              />
              <span className={styles.swatch} style={{ backgroundColor: o.color }} />
              <span className={styles.name}>{o.name}</span>
              <span className={styles.note}>{o.note}</span>
            </label>
          ))}
        </fieldset>
      </div>
    </div>
  );
}
