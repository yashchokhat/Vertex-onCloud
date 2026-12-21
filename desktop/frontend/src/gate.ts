// The first real paint starts the minimum display time. Checks run in parallel.
export function gate(
  paint: number,
  preview: boolean,
  show: () => void,
  hold: (resume: () => void) => void,
  timeout: () => void,
) {
  let finished = false;
  let wait: ReturnType<typeof setTimeout> | undefined;
  const deadline = setTimeout(() => {
    finished = true;
    timeout();
  }, 10000);
  return {
    ready() {
      if (finished) return;
      finished = true;
      clearTimeout(deadline);
      wait = setTimeout(
        preview ? () => hold(show) : show,
        Math.max(0, 1200 - (performance.now() - paint)),
      );
    },
    cancel() {
      finished = true;
      clearTimeout(deadline);
      clearTimeout(wait);
    },
  };
}
export function newer(
  next: { attempt: number; step: number; error: string },
  previous?: { attempt: number; step: number; error: string },
) {
  return (
    !previous ||
    next.attempt > previous.attempt ||
    (next.attempt === previous.attempt &&
      !previous.error &&
      (next.step > previous.step || !!next.error))
  );
}
export const fadeDuration = (reduced: boolean) => (reduced ? 0 : 180);
