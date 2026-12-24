const DEVICE_ID_KEY = "mydita_device_id";
const DEVICE_LABEL_KEY = "mydita_device_label";

export function getDeviceId() {
  if (typeof window === "undefined") return "dev_server";
  let id = window.localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    const randomPart =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    id = `dev_${randomPart}`;
    window.localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export function getDeviceLabel() {
  if (typeof window === "undefined") return "Device";
  const saved = window.localStorage.getItem(DEVICE_LABEL_KEY);
  if (saved && saved.trim()) return saved.trim();
  const platform = navigator?.platform || "Device";
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator?.userAgent || "");
  return isMobile ? `Android (${platform})` : `Desktop (${platform})`;
}

export function setDeviceLabel(label) {
  if (typeof window === "undefined") return "";
  const cleaned = String(label || "").trim();
  if (cleaned) {
    window.localStorage.setItem(DEVICE_LABEL_KEY, cleaned);
  } else {
    window.localStorage.removeItem(DEVICE_LABEL_KEY);
  }
  return getDeviceLabel();
}

export function getDeviceStamp(mode = "CLERK") {
  return {
    updatedAt: new Date().toISOString(),
    updatedByDeviceId: getDeviceId(),
    updatedByDeviceLabel: getDeviceLabel(),
    updatedByMode: mode === "OWNER" ? "OWNER" : "CLERK",
  };
}

export function withDeviceStamp(record, mode = "CLERK", extra = {}) {
  return {
    ...record,
    ...extra,
    ...getDeviceStamp(mode),
  };
}
