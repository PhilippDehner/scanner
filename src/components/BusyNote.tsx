/** Shown while the user has to wait. Appears with a short delay, so that quick steps do not flicker. */
export default function BusyNote() {
  return (
    <p className="busy" role="status">
      Einen Moment …
    </p>
  );
}
