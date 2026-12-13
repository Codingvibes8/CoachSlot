import { after } from "next/server";

/**
 * Runs work after the response is flushed (emails, calendar sync) without
 * blocking the user. Falls back to fire-and-forget outside a request scope.
 */
export function queueBackground(task: () => Promise<unknown>, label = "background task") {
  const run = () => {
    void task().catch((error) => console.error(`[${label}] failed`, error));
  };

  try {
    after(run);
  } catch {
    run();
  }
}
