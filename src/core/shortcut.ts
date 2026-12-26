/** Whether a key press is meant for the browser or the system, such as Ctrl+R, Alt+Left or Cmd+C. */
export const isShortcut = (e: KeyboardEvent): boolean => e.ctrlKey || e.altKey || e.metaKey;
