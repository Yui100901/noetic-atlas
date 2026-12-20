// Background indexing saves diagnostics for later display. Keep a stable message
// key so a language switch also covers earlier attempts and PDF.js errors.
const networkMessages = new Set([
  'Failed to fetch',
  'Load failed',
  'NetworkError when attempting to fetch resource.',
]);

export function interruptedPdfRequest(reason: unknown): boolean {
  return reason instanceof TypeError && networkMessages.has(reason.message);
}

export function pdfDiagnostic(reason: unknown): string {
  const error = reason instanceof Error ? reason : undefined;
  const message = error?.message || (typeof reason === 'string' ? reason : '');
  if (networkMessages.has(message)) return '读取 PDF 数据时连接中断，请检查本地服务后重试。';
  if (
    error?.name === 'PasswordException' ||
    message === 'No password given' ||
    message === 'Incorrect Password'
  )
    return '此 PDF 需要密码，请提供可直接打开的 PDF。';
  if (
    error?.name === 'InvalidPDFException' ||
    message === 'Invalid PDF structure.' ||
    message === 'The PDF file is empty, i.e. its size is zero bytes.'
  )
    return '此 PDF 为空或文件结构无效，请检查文件后重新导入。';
  return message || '无法解析PDF';
}
