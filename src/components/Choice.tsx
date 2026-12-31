interface Props<T extends string> {
  label: string;
  options: readonly T[];
  names: Record<T, string>;
  value: T;
  disabled?: boolean;
  onChange: (value: T) => void;
}

/** Group of buttons of which exactly one is selected. */
export default function Choice<T extends string>({ label, options, names, value, disabled, onChange }: Props<T>) {
  return (
    <div className="controls" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} aria-pressed={o === value} disabled={disabled} onClick={() => onChange(o)}>
          {names[o]}
        </button>
      ))}
    </div>
  );
}
