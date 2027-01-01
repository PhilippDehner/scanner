interface Props {
  label: string;
  multiple: boolean;
  disabled: boolean;
  onPick: (files: File[]) => void;
}

/** Button that lets the user choose photos from the device. */
export default function PhotoPicker({ label, multiple, disabled, onPick }: Props) {
  return (
    <label className="button">
      {label}
      <input
        type="file"
        accept="image/*"
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // Allows choosing the same photos again
          e.target.value = '';
          if (files.length) onPick(files);
        }}
      />
    </label>
  );
}
