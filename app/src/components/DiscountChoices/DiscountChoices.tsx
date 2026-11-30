"use client";

import { Toggle } from "@base-ui/react/toggle";
import BankChip from "@/components/BankChip/BankChip";
import { discountOptions, inOptionOrder, type DiscountProvider } from "./utils/options";
import styles from "./DiscountChoices.module.scss";

type Props = {
  providers: DiscountProvider[];
  /** Lo marcado (ids de proveedor: `itau`). */
  selected: string[];
  /** Proveedores que conservan su chip aunque ya no tengan beneficios (lo elegido en la URL). */
  keep?: string[];
  /** La elección nueva, en el orden de las opciones. */
  onChange: (keys: string[]) => void;
};

/**
 * Un chip por banco (su nombre en BankChip, con el color del banco), sin distinguir débito y crédito: la ficha muestra
 * el porcentaje de cada tipo. Varios a la vez. Lo usan el panel de Descuentos de la barra y el paso de tarjetas de la
 * bienvenida de la home.
 */
const DiscountChoices = (props: Props) => {
  const options = discountOptions(props.providers, props.keep);

  const toggle = (id: string, pressed: boolean) => {
    const next = pressed ? [...props.selected, id] : props.selected.filter((item) => item !== id);
    props.onChange(inOptionOrder(options, next));
  };

  return (
    <ul className={styles.options}>
      {options.map((provider) => (
        <li key={provider.id}>
          <Toggle
            className={styles.chip}
            pressed={props.selected.includes(provider.id)}
            onPressedChange={(pressed) => toggle(provider.id, pressed)}
            aria-label={provider.name}
          >
            <BankChip id={provider.id} name={provider.name} />
          </Toggle>
        </li>
      ))}
    </ul>
  );
};

export default DiscountChoices;
