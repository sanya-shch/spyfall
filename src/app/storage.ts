const NAME_KEY = "spyfall:name";

// localStorage can throw (private mode, blocked cookies): never crash the UI.
export function loadName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* ignore */
  }
}

const FEEDBACK_KEY = "spyfall:feedback";

// Sounds and vibration are on unless the player turned them off.
export function loadFeedbackEnabled(): boolean {
  try {
    return localStorage.getItem(FEEDBACK_KEY) !== "off";
  } catch {
    return true;
  }
}

export function saveFeedbackEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(FEEDBACK_KEY, enabled ? "on" : "off");
  } catch {
    /* ignore */
  }
}
