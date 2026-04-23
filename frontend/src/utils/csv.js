/**
 * CSV export utility.
 * Converts an array of objects to a downloadable CSV file.
 *
 * @param {Object[]} data     - Array of row objects
 * @param {string}   filename - Downloaded filename (without .csv)
 * @param {string[]} [columns] - Optional column order. Defaults to object keys.
 * @param {Object}   [headers] - Optional column display name map { key: 'Display Label' }
 */
export function exportToCSV(data, filename = 'export', columns = null, headers = {}) {
  if (!data || data.length === 0) return;

  const cols = columns || Object.keys(data[0]);
  const headerRow = cols.map(c => `"${headers[c] || c}"`).join(',');

  const rows = data.map(row =>
    cols.map(col => {
      const val = row[col] == null ? '' : String(row[col]);
      // Escape double quotes and wrap in quotes if contains comma/newline/quote
      return val.includes(',') || val.includes('\n') || val.includes('"')
        ? `"${val.replace(/"/g, '""')}"`
        : `"${val}"`;
    }).join(',')
  );

  const csvContent = [headerRow, ...rows].join('\r\n');
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href     = url;
  link.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
