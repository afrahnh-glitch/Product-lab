/* أخطاء موحدة للعميل */
export class ClientError extends Error {
  code: string
  retryable: boolean
  status: number
  constructor(code: string, message: string, status = 0, retryable = false) {
    super(message)
    this.code = code
    this.status = status
    this.retryable = retryable
  }
}


export function errorMessage(e: unknown) {
  if (e instanceof ClientError) return e.message
  return 'حدث خطأ غير متوقع.'
}
