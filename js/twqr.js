// TWQR 台灣Pay QR Code 產生 —— 轉帳（158/02）與繳費（158/03）
//
// 格式來源：https://github.com/jefflin555/twpay 的 index.html
//
// 轉帳：TWQRP://<銀行代碼>NTTransfer/158/02/V1?D6=<帳號16碼>&D5=<銀行代碼>[&D1=<金額>][&D9=<備註>]&D10=901
// 繳費：TWQRP://<費用名稱>/158/03/V1?<機構固定參數>&D1=<金額>&D7=<銷帳編號>
//
// 欄位對照：
//   D1  金額（元 × 100，即固定兩位小數）      D9  備註（≤19 字）
//   D3  機構識別碼                            D10 幣別，901 = 新台幣
//   D5  收款銀行代碼                          D11 收款帳號資訊
//   D6  收款帳號（轉帳用，補零至 16 碼）      D15 手續費相關
//   D7  銷帳編號（繳費用）                    D16 說明文字

/**
 * 繳費機構清單。partial 為該機構的固定參數字串，直接沿用來源實作。
 * spec 決定最終產出：Regular 為純 TWQRP URI，其餘會包成該機構的 https 連結。
 */
const TWQR_BILLERS = [
  { code: '008A', name: '華南銀行信用卡費', label: '華南銀行信用卡費（免手續費）',
    partial: 'D3=Ac98MPe0FDlt&D11=00,0080081000005803000100012800058003&D15=000', spec: 'Regular',
    hint: '可輸入卡號或繳款編號，共 16 位' },
  { code: '008B', name: '華南銀行信用卡費', label: '樂天信用卡（走華南通路，免手續費）',
    partial: 'D3=Ac98MPe0FDlt&D11=00,0080081000005803000100012800058003&D15=000', spec: 'Regular',
    hint: '請輸入帳單上 9519 開頭的 16 碼銷帳編號' },
  { code: '006A', name: '合庫信用卡', label: '合作金庫信用卡費（免手續費）',
    partial: 'D3=AT65E2NDwehQ&D10=901&D11=00,0040040376980850178184719006041813&D15=000&D16=國民年金保險費&D12=99991231235959', spec: 'Regular',
    hint: '請輸入信用卡帳單上的銷帳編號' },
  { code: '007A', name: '信用卡費', label: '第一銀行信用卡費（免手續費）',
    partial: 'D3=Ae/pdiFSI3Ke&D11=00,0070071000081770110685007600817003&D15=000', spec: 'Regular',
    hint: '請輸入信用卡帳單上的銷帳編號' },
  { code: '009A', name: '彰化銀行信用卡費', label: '彰化銀行信用卡費（免手續費）',
    partial: 'D3=Af70SVlXU70v&D11=00,0099910000204040019001999900204003&D15=000', spec: 'Regular',
    hint: '請輸入信用卡帳單上的銷帳編號' },
  { code: '017A', name: '兆豐商銀信用卡費', label: '兆豐商銀信用卡費（手續費 10 元）',
    partial: 'D3=AQefGD3amu6l&D11=00,0170171126683296001000000100112003&D15=000', spec: 'Regular',
    hint: '請輸入信用卡帳單上的銷帳編號' },
  { code: '103A', name: '新光銀行信用卡繳款－ＶＩＳＡ　ＱＲ', label: '新光銀行信用卡費（免手續費）',
    partial: 'D3=Ac5FpKui64Zz&D11=00,1039910000104040011030999900104003', spec: 'Regular',
    hint: '請輸入信用卡帳單上的銷帳編號' },
  { code: '805A', name: '遠東商銀信用卡繳款-VisaQRCode', label: '遠東商銀信用卡費（免手續費）',
    partial: 'D3=AfAEmVIr4NSI&D11=00,8059910000069090010001999900069003&D15=000', spec: 'Regular',
    hint: '請輸入信用卡帳單上的銷帳編號' },
  { code: '807A', name: '永豐信用卡帳單繳費', label: '永豐銀行信用卡費（台灣Pay 專用，免手續費）',
    partial: 'D3=ARoA3fZ0L+Gs&D11=00,8078072559276081058105000103400003&D15=000', spec: 'Regular',
    hint: '請輸入信用卡帳單上的銷帳編號' },
  { code: '807B', name: '永豐信用卡帳單繳費', label: '永豐銀行信用卡費（手續費 10 元）',
    partial: 'D3=ARoA3fZ0L+Gs&D11=00,8078072559276081058105000103400003&D15=000', spec: 'Sinopac',
    hint: '請輸入信用卡帳單上的銷帳編號' },
  { code: '004C', name: '中華電信費', label: '中華電信帳單（免手續費）',
    partial: 'D3=AdAmrC93bHxt&D11=00,0040049697993350228114739400067805&D15=000&D14=5,0903,95,090325080', spec: 'Regular',
    hint: '請輸入帳單上的銷帳編號' },
  { code: '007G', name: '電信費', label: '亞太電信（已併入遠傳）',
    partial: 'D3=Ac4eLFwMl5pw&D11=00,0070071000319850020560013703198805&D15=0000&D16=亞太電信', spec: 'Regular',
    hint: '請輸入帳單上的銷帳編號' },
  { code: '017T', name: '台灣之星電信股份有限公司', label: '台灣之星（已併入台灣大哥大）',
    partial: 'D3=AaK0ZafgvcDL&D11=00,0170171170769567001000078600956805&D15=000', spec: 'Regular',
    hint: '請輸入帳單上的銷帳編號' },
  { code: '0061', name: '台灣自來水', label: '台灣自來水（免手續費）',
    partial: 'D3=ASap8GBcaZae&D4=99991231&D8=水費帳單&D10=901&D11=00,0060065224244455005500000100161803&D14=2,FN046286,201903', spec: 'Water',
    hint: '請輸入水費帳單上的銷帳編號' },
  { code: '0041', name: '衛生福利部中央健康保險署', label: '健保費（手續費 3 元）',
    partial: 'D3=AWV3cihi1B9q&D10=901&D11=00,0040040862840750238157236400155808&D15=000&D8=個人繳款單', spec: 'NHI',
    hint: '請輸入繳款單上的銷帳編號' },
  { code: '0040', name: '國保', label: '國民年金（手續費 3 元）',
    partial: 'D3=AT65E2NDwehQ&D10=901&D11=00,0040040376980850178184719006041813&D15=000&D16=國民年金保險費&D12=99991231235959', spec: 'Regular',
    hint: '請輸入繳款單上的銷帳編號' },
];

const TWQR_MIN_AMOUNT = 1;
const TWQR_MAX_AMOUNT = 9999999; // 台灣Pay 金額上限 9,999,999 元

function validateAmount(amount, required) {
  const s = String(amount ?? '').trim();
  if (s === '') {
    if (required) throw new Error('請輸入金額');
    return null; // 轉帳可留空，由掃碼者自行輸入
  }
  const n = Number(s);
  if (!Number.isInteger(n)) throw new Error('金額需為整數（元）');
  if (n < TWQR_MIN_AMOUNT || n > TWQR_MAX_AMOUNT) {
    throw new Error(`金額需介於 ${TWQR_MIN_AMOUNT} 至 ${TWQR_MAX_AMOUNT.toLocaleString()} 元`);
  }
  return n;
}

/**
 * 產生轉帳 QR 的內容字串。
 * @param {object} p bankCode 銀行代碼3碼, account 帳號, amount 金額(可省略), memo 備註(可省略)
 * @returns {string} TWQRP URI
 */
function buildTransferUri(p) {
  const bankCode = String(p.bankCode || '').trim();
  if (!/^\d{3}$/.test(bankCode)) throw new Error('銀行代碼需為 3 位數字');

  const rawAcc = String(p.account || '').trim();
  if (!/^\d{1,16}$/.test(rawAcc)) throw new Error('帳號需為 1–16 位數字');
  const account = rawAcc.padStart(16, '0');

  const amount = validateAmount(p.amount, false);
  const memo = String(p.memo || '').trim().slice(0, 19); // 備註上限 19 字，超過截斷

  let uri = `TWQRP://${bankCode}NTTransfer/158/02/V1?D6=${account}&D5=${bankCode}`;
  if (amount !== null) uri += `&D1=${amount}00`;
  if (memo) uri += `&D9=${memo}`;
  uri += '&D10=901';
  return uri;
}

/**
 * 產生繳費 QR 的內容字串（信用卡費、電信費、水費等）。
 * 回傳的是「要寫進 QR 的實際內容」（percent-encoded，與真實帳單一致），
 * 若要顯示給人看可用 decodeURIComponent() 還原。
 * @param {object} p billerCode 機構代碼(如 008A), account 銷帳編號, amount 金額
 * @returns {string} 要編入 QR 的字串（percent-encoded，或該機構專屬的 https 連結）
 */
function buildBillUri(p) {
  const biller = TWQR_BILLERS.find(b => b.code === String(p.billerCode || '').trim());
  if (!biller) throw new Error('查無此繳費機構');

  const account = String(p.account || '').trim();
  if (!/^[0-9A-Za-z]{1,20}$/.test(account)) throw new Error('銷帳編號格式不正確');

  const amount = validateAmount(p.amount, true);

  const uri = `TWQRP://${biller.name}/158/03/V1?${biller.partial}&D1=${amount}00&D7=${account}`;

  // 繳費 QR 的內容為 percent-encoded 字串。
  // 原因：URI 的 authority 含中文（如「華南銀行信用卡費」），依 URI 規範必須
  // 編碼才合法。此與真實華南帳單掃描結果逐字相符。
  // 部分機構的 QR 內容另外包了自家網址（掃到的仍是編碼後的 TWQRP 串接其後）。
  switch (biller.spec) {
    case 'Water':
      return `https://www.water.gov.tw/member_mobilesearch_act.aspx?${encodeURIComponent(uri)}`;
    case 'Sinopac':
      return `https://paybill.sinopac.com/CreditCard/BarcodeQueryBill/${account}?${encodeURIComponent(uri)}`;
    case 'NHI':
      return `https://cloudicweb.nhi.gov.tw/nhiapp/PayBill/pay.aspx?billtype=02&billno=${account}&billamt=${amount}?${encodeURIComponent(uri)}`;
    default:
      return encodeURIComponent(uri);
  }
}

/**
 * 把文字編成 QR Code 並輸出 SVG。
 * @param {string} text 要編碼的內容
 * @param {object} opts scale: 每個模組的像素, border: 靜區模組數, ecc: 糾錯等級名稱
 * @returns {string} SVG 標記
 */
function qrToSvg(text, opts = {}) {
  const scale = opts.scale ?? 6;
  const border = opts.border ?? 4;
  const eccName = opts.ecc ?? 'MEDIUM';
  const ecc = qrcodegen.QrCode.Ecc[eccName];
  if (!ecc) throw new Error('糾錯等級不正確');

  const qr = qrcodegen.QrCode.encodeText(text, ecc);
  const dim = (qr.size + border * 2) * scale;

  let path = '';
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.getModule(x, y)) {
        path += `M${(x + border) * scale},${(y + border) * scale}h${scale}v${scale}h-${scale}z`;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}" role="img" aria-label="QR Code"><rect width="${dim}" height="${dim}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TWQR_BILLERS, buildTransferUri, buildBillUri, qrToSvg, TWQR_MIN_AMOUNT, TWQR_MAX_AMOUNT };
}
