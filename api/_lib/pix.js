'use strict';

const QRCode = require('qrcode');

function unwrapCharge(input) {
  let data = input && typeof input === 'object' ? input : {};
  for (let i = 0; i < 3; i += 1) {
    const nested = data.charge || data.data;
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) break;
    data = Object.assign({}, data, nested);
  }
  return data;
}

function extrairPix(input) {
  const data = unwrapCharge(input);
  const nestedPix = data.pix_data && typeof data.pix_data === 'object' ? data.pix_data
    : data.pix && typeof data.pix === 'object' ? data.pix
    : data.pix_code && typeof data.pix_code === 'object' ? data.pix_code
    : data.qr_code && typeof data.qr_code === 'object' ? data.qr_code : {};
  const pix = nestedPix;
  return {
    id: data.id || data.charge_id || data.transaction_id || data.chargeId,
    status: data.status || 'pending',
    expiresAt: data.expires_at || data.expiration_date || data.expire_date || data.expiresAt,
    qrCode: data.pix_qr_code || data.qr_code_base64 || data.qrcode_base64 || data.qr_code || data.qrcode || data.qrCode
      || pix.qr_code_base64 || pix.qrcode_base64 || pix.qr_code || pix.qrcode || pix.qrCode,
    qrCodeLink: data.pix_qr_code_link || data.qr_code_url || data.qrCodeUrl || data.qrcode_url
      || pix.qr_code_url || pix.qrcode_url || pix.qrCodeUrl,
    pixCopiaCola: data.pix_copia_cola || (typeof data.pix_code === 'string' ? data.pix_code : '') || data.pixCopiaCola || data.copy_paste
      || (typeof data.pix === 'string' ? data.pix : '')
      || pix.pix_copia_cola || pix.pix_code || pix.pixCopiaCola || pix.copy_paste
  };
}

async function garantirQrCode(pagamento) {
  if (!pagamento) return pagamento;
  if (/^data:image\//i.test(String(pagamento.qrCode || ''))) return pagamento;
  if (!pagamento.qrCode && /^data:image\//i.test(String(pagamento.qrCodeLink || ''))) {
    pagamento.qrCode = pagamento.qrCodeLink;
    pagamento.qrCodeLink = '';
    return pagamento;
  }

  let candidate = String(pagamento.qrCode || '').trim();
  if (/^https?:\/\//i.test(candidate)) {
    if (!pagamento.qrCodeLink) pagamento.qrCodeLink = candidate;
    pagamento.qrCode = '';
    candidate = '';
  }
  const isPixPayload = (value) => /^(000201|BR\.GOV\.BCB\.PIX)/i.test(String(value || '').trim());

  if (candidate && isPixPayload(candidate)) {
    pagamento.qrCode = await QRCode.toDataURL(candidate, { errorCorrectionLevel: 'M', margin: 2, width: 280 });
    return pagamento;
  }

  if (candidate && /^[A-Za-z0-9+/=\r\n]+$/.test(candidate)) {
    pagamento.qrCode = 'data:image/png;base64,' + candidate.replace(/\s/g, '');
    return pagamento;
  }
  if (candidate) pagamento.qrCode = '';

  if (isPixPayload(pagamento.pixCopiaCola)) {
    pagamento.qrCode = await QRCode.toDataURL(String(pagamento.pixCopiaCola).trim(), {
      errorCorrectionLevel: 'M', margin: 2, width: 280
    });
  }
  return pagamento;
}

module.exports = { extrairPix, garantirQrCode };
