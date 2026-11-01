function safeCell(value) {
  const text = String(value ?? "");
  return /^[\s\u0000-\u001f]*[=+\-@]/.test(text) ? `'${text}` : text;
}

export function csvCell(value) {
  return `"${safeCell(value).replaceAll('"', '""')}"`;
}

export function serializeCSV(rows) {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
