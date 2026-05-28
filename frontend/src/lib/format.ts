export function fmtVnd(v: number | undefined | null, withUnit = false): string {
  if (v === undefined || v === null) return '–'
  let result: string
  if (v >= 1_000_000_000) result = `${(v / 1_000_000_000).toFixed(1)} tỷ`
  else if (v >= 1_000_000) result = `${(v / 1_000_000).toFixed(0)} triệu`
  else result = v.toLocaleString('vi-VN')
  return withUnit ? `${result} VND` : result
}
