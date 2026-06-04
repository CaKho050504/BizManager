/** Xuất dữ liệu ra file CSV với BOM UTF-8 để Excel đọc đúng tiếng Việt */
export function exportCSV(
  rows: Record<string, any>[],
  headers: { key: string; label: string }[],
  filename: string,
) {
  if (!rows.length) return

  const headerRow = headers.map(h => `"${h.label}"`).join(',')
  const dataRows  = rows.map(row =>
    headers.map(h => {
      const v = row[h.key] ?? ''
      const str = String(v).replace(/"/g, '""')
      return `"${str}"`
    }).join(',')
  )

  const csv  = [headerRow, ...dataRows].join('\r\n')
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
  const url  = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href     = url
  link.download = filename.endsWith('.csv') ? filename : filename + '.csv'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
