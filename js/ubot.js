// 聯邦銀行信用卡帳單 —— 三段式繳費條碼組裝與檢查碼計算
//
// 三段結構：
//   第一段 (9碼)：代收期限 6 碼（民國 YYMMDD）+ 代收代號 C72
//   第二段 (16碼)：客戶編號 10 碼 + 000000
//   第三段 (15碼)：帳單年月 4 碼（民國 YYMM）+ 檢查碼 2 碼 + 金額 9 碼
//
// 規格來源：https://www.fuma.me/2019/09/creditcard-barcode.html

const UBOT_AGENCY_CODE = 'C72'; // 聯邦電子帳單固定代收代號

/**
 * 條碼字元轉數值（用於檢查碼計算）。
 * 數字取本身；字母分三組循環：A-I → 1-9、J-R → 1-9、S-Z → 2-9
 */
function charValue(ch) {
  if (ch >= '0' && ch <= '9') return Number(ch);
  const code = ch.charCodeAt(0);
  if (code >= 65 && code <= 73) return code - 64;  // A-I → 1-9
  if (code >= 74 && code <= 82) return code - 73;  // J-R → 1-9
  if (code >= 83 && code <= 90) return code - 81;  // S-Z → 2-9
  throw new Error(`檢查碼計算不支援此字元：「${ch}」`);
}

/**
 * 計算第三段的兩碼檢查碼。
 * 三段各自以「自身位置」計奇偶（1-indexed），第三段的檢查碼位置本身不計入。
 * @param {string} seg1 第一段（9碼）
 * @param {string} seg2 第二段（16碼）
 * @param {string} seg3 第三段，檢查碼那兩位請填佔位符（例如 "0808??000020000"）
 * @returns {string} 兩碼檢查碼
 */
function calcChecksum(seg1, seg2, seg3) {
  let oddSum = 0;
  let evenSum = 0;

  for (const seg of [seg1, seg2, seg3]) {
    for (let i = 0; i < seg.length; i++) {
      const ch = seg[i].toUpperCase();
      if (ch === '?' || ch === '@' || ch === '$') continue; // 佔位符不計入
      // i 為 0-based，故 i % 2 === 0 對應 1-indexed 的奇數位
      if (i % 2 === 0) oddSum += charValue(ch);
      else evenSum += charValue(ch);
    }
  }

  const oddRem = oddSum % 11;
  const evenRem = evenSum % 11;

  // 奇數位：餘 0 → A，餘 10 → B，其餘填數字
  const first = oddRem === 0 ? 'A' : oddRem === 10 ? 'B' : String(oddRem);
  // 偶數位：餘 0 → X，餘 10 → Y，其餘填數字
  const second = evenRem === 0 ? 'X' : evenRem === 10 ? 'Y' : String(evenRem);

  return first + second;
}

/**
 * 組出完整的三段條碼。
 * @param {object} p
 * @param {string} p.custId   客戶編號 10 碼（與 seg2 擇一）
 * @param {string} p.seg2     直接指定第二段 16 碼（優先於 custId）
 * @param {string} p.seg1     直接指定第一段 9 碼（優先於 dueDate）
 * @param {string} p.dueDate  代收期限 6 碼，民國 YYMMDD
 * @param {string} p.billYM   帳單年月 4 碼，民國 YYMM
 * @param {number|string} p.amount 金額（元，整數）
 * @returns {{seg1: string, seg2: string, seg3: string, checksum: string}}
 */
function buildUbotBarcodes(p) {
  // 第一段：可直接給完整 9 碼（連同代收代號一起沿用帳單上的值），或只給 6 碼期限
  let seg1;
  if (p.seg1 && String(p.seg1).trim()) {
    seg1 = String(p.seg1).trim().toUpperCase();
    parseSeg1(seg1); // 格式驗證
  } else {
    const dueDate = String(p.dueDate || '').trim();
    if (!/^\d{6}$/.test(dueDate)) throw new Error('代收期限需為 6 位數字（民國 YYMMDD）');
    seg1 = dueDate + UBOT_AGENCY_CODE;
  }

  const billYM = String(p.billYM || '').trim();
  if (!/^\d{4}$/.test(billYM)) throw new Error('帳單年月需為 4 位數字（民國 YYMM）');

  let seg2;
  if (p.seg2 && String(p.seg2).trim()) {
    seg2 = String(p.seg2).trim().toUpperCase();
    if (seg2.length !== 16) throw new Error('第二段條碼需為 16 碼');
  } else {
    const custId = String(p.custId || '').trim();
    if (!/^\d{10}$/.test(custId)) throw new Error('客戶編號需為 10 位數字');
    seg2 = custId + '000000';
  }

  const amountNum = Number(p.amount);
  if (!Number.isInteger(amountNum) || amountNum <= 0) throw new Error('金額需為大於 0 的整數');
  if (amountNum > 999999999) throw new Error('金額超過 9 位數上限');
  const amount = String(amountNum).padStart(9, '0');

  const seg3Placeholder = billYM + '??' + amount;
  const checksum = calcChecksum(seg1, seg2, seg3Placeholder);
  const seg3 = billYM + checksum + amount;

  return { seg1, seg2, seg3, checksum };
}

/**
 * 依帳單年月推估代收期限的「月份」—— 僅供參考，不可當預設值直接使用。
 *
 * 觀察到的規律是帳單年月 + 4 個月（繳款截止日約為帳單月 +1，再 +3 個月代收期限）：
 *   1505 → 1509（實例）、0806 → 0810、0807 → 0811、0808 → 0812
 *
 * 但「日」無法推算，實例中出現過 03、13、14 日，因期別與銀行作業而異。
 * 代收期限錯誤會導致檢查碼錯誤、條碼失效，因此務必以帳單第一段條碼上的實際值為準。
 *
 * @param {string} billYM 民國 YYMM
 * @returns {string} 民國 YYMM（僅月份，不含日）；格式錯誤時回傳空字串
 */
function suggestDueMonth(billYM) {
  if (!/^\d{4}$/.test(billYM)) return '';
  let year = Number(billYM.slice(0, 2));
  let month = Number(billYM.slice(2, 4)) + 4;
  while (month > 12) { month -= 12; year += 1; }
  return String(year).padStart(2, '0') + String(month).padStart(2, '0');
}

/**
 * 由帳單結帳日推算代收期限（第一段條碼的前 6 碼）。
 *
 * 規則：結帳日 + 15 天 = 繳款截止日；繳款截止日的月份 + 3 = 超商代收截止日（日不變）。
 *
 * 已用五組實例驗證（後三組出自公開文章，結帳日均為 29 日）：
 *   2026/04/19 → 繳款 05/04 → 150804
 *   2026/05/19 → 繳款 06/03 → 150903
 *   2019/06/29 → 繳款 07/14 → 081014
 *   2019/07/29 → 繳款 08/13 → 081113
 *   2019/08/29 → 繳款 09/13 → 081213
 * 同一個結帳日推出三個不同的日（14/13/13），差異來自各月天數，佐證規則成立；
 * 且相鄰結帳日會推出不同期限（4/18→150803、4/20→150805），可見推算為精確命中。
 *
 * 已知例外（農曆春節）：2026/02/19 結帳，本規則推出繳款截止 03/06（週五），
 * 但帳單實際為 03/09（週一），代收期限 150609 而非 150606。延後幅度不規則，
 * 故 1、2 月的結帳日一律回報警告，要求改為照抄帳單。
 *
 * @param {string} closingDate 帳單結帳日，西元 YYYY-MM-DD
 * @returns {{dueDate: string, payDeadline: string, warning: string}}
 *          dueDate 為民國 YYMMDD；warning 非空時表示推算落在不存在的日期，請改照抄帳單
 */
function deriveDueDate(closingDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(closingDate || '').trim());
  if (!m) throw new Error('結帳日格式需為 YYYY-MM-DD');
  const [, ys, ms, ds] = m;
  const y = Number(ys), mo = Number(ms), d = Number(ds);

  const close = new Date(Date.UTC(y, mo - 1, d));
  if (close.getUTCMonth() !== mo - 1 || close.getUTCDate() !== d) throw new Error('結帳日不是有效日期');

  // 結帳日 + 15 天 = 繳款截止日
  close.setUTCDate(close.getUTCDate() + 15);
  const payY = close.getUTCFullYear(), payM = close.getUTCMonth() + 1, payD = close.getUTCDate();

  // 繳款截止日的月份 + 3 = 代收截止日（日不變）
  let dueM = payM + 3, dueY = payY;
  if (dueM > 12) { dueM -= 12; dueY += 1; }

  // 檢查該日在目標月份是否存在（例如 11/30 + 3 個月 = 2/30 並不存在）
  const daysInMonth = new Date(Date.UTC(dueY, dueM, 0)).getUTCDate();
  let warning = '';
  if (payD > daysInMonth) {
    warning = `推算出的 ${dueY}/${dueM}/${payD} 不存在（該月僅 ${daysInMonth} 天），銀行實際如何處理未知，請改照抄帳單第一段`;
  } else if (mo === 1 || mo === 2) {
    // 已知實例：2026/02/19 結帳（春節連假期間），推算繳款截止為 03/06（五），
    // 帳單實際為 03/09（一），延後 3 天。延後幅度不規則，無法可靠推算。
    warning = '結帳日落在農曆春節前後，繳款截止日可能不規則延後（已知有延後 3 天至下週一的實例），此推算很可能不準，請務必照抄帳單第一段';
  }

  const rocYY = String(dueY - 1911).padStart(3, '0').slice(-2);
  const pad = n => String(n).padStart(2, '0');

  return {
    dueDate: rocYY + pad(dueM) + pad(payD),
    payDeadline: `${payY}-${pad(payM)}-${pad(payD)}`,
    warning,
  };
}

/**
 * 從完整的第一段條碼（9碼）拆出代收期限。
 * @param {string} seg1 例如 150903C72
 * @returns {string} 代收期限 6 碼
 */
function parseSeg1(seg1) {
  const s = String(seg1 || '').trim().toUpperCase();
  if (!/^\d{6}[0-9A-Z]{3}$/.test(s)) throw new Error('第一段條碼需為 6 位數字 + 3 碼代收代號（例如 150903C72）');
  return s.slice(0, 6);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { charValue, calcChecksum, buildUbotBarcodes, suggestDueMonth, deriveDueDate, parseSeg1, UBOT_AGENCY_CODE };
}
