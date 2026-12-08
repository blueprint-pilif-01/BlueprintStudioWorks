import { ApiError, getAuthHeaders } from "@/lib/api"

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001"

/**
 * Downloads a file that needs the signed-in session (a signed contract's PDF)
 * and hands it to the browser under the given name.
 */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, { headers: getAuthHeaders() })
  if (!res.ok) {
    const payload = await res.json().catch(() => ({ error: res.statusText }))
    throw new ApiError(payload.error || `Request failed ${res.status}`, res.status, payload)
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** contract-BLU-CON-014.pdf */
export function contractPdfName(contractNumber: string | null | undefined, id: number) {
  return `contract-${contractNumber || id}.pdf`
}
