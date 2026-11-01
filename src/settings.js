export const UPLOAD_LIMITS = [524288, 1048576, 2097152, 4194304];

export function uploadLimitAt(index) {
  return UPLOAD_LIMITS[Number(index)] ?? UPLOAD_LIMITS[1];
}

export function uploadLimitIndex(bytes) {
  const index = UPLOAD_LIMITS.indexOf(Number(bytes));
  return index < 0 ? 1 : index;
}

export function formatUploadLimit(bytes) {
  const value = Number(bytes);
  return value >= 1048576 ? `${value / 1048576} MB` : `${value / 1024} KB`;
}

export function formatSpacing(milliseconds) {
  const seconds = Number(milliseconds) / 1000;
  return `${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)} second${seconds === 1 ? '' : 's'}`;
}
