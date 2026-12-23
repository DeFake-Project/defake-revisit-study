import { useWindowEvents } from '../store/hooks/useWindowEvents';

const FIELD_NAME = 'confirm_reviewed';

/**
 * A checkbox that people cannot see or reach, because software that fills in forms may tick it.
 * Ticking it only records an event. It never changes an answer, validation, or Next.
 *
 * `aria-hidden` keeps screen readers from announcing it. Software that reads only the accessibility
 * tree will also miss it, which is intended.
 */
export function HiddenCheck() {
  const windowEvents = useWindowEvents();

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute', left: -10000, width: 1, height: 1, overflow: 'hidden',
      }}
    >
      <label htmlFor={FIELD_NAME}>
        <input
          id={FIELD_NAME}
          type="checkbox"
          name={FIELD_NAME}
          tabIndex={-1}
          autoComplete="off"
          onChange={(event) => {
            if (event.currentTarget.checked && windowEvents && 'current' in windowEvents) {
              windowEvents.current?.push([Date.now(), 'honeypot', FIELD_NAME]);
            }
          }}
        />
        I have reviewed this page.
      </label>
    </div>
  );
}
