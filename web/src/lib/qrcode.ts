import QRCode from 'qrcode';

export async function toQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, { width: 160, margin: 1 });
}
