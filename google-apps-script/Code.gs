/**
 * SMYM Christmas Cake Fest 2026
 * Google Apps Script web app backend for Google Sheets.
 *
 * Setup:
 * 1. Open your Google Spreadsheet (Extensions > Apps Script).
 * 2. Replace Code.gs with this entire file.
 * 3. In the toolbar, select "setupSheets" and click "Run".
 *    This will create/update column headers in "Form Responses 1" (or "Orders"),
 *    update the "Products" catalog with all 12 cake varieties (22 sizes),
 *    and rebuild the live "Cake Summary" dashboard!
 * 4. Enter your cake rates in the "Products" sheet (Column D: Price (INR)).
 * 5. Click Deploy > Manage Deployments > Edit (Pencil) > Version: New version > Deploy.
 */

const PRODUCT_DEFAULTS = [
  { id: 'classic-plum-350', name: 'Classic Plum Cake', weight: '350 g', price: '', colIndex: 7, colLetter: 'G' },
  { id: 'classic-plum-700', name: 'Classic Plum Cake', weight: '700 g', price: '', colIndex: 8, colLetter: 'H' },
  { id: 'marble-350', name: 'Marble Cake', weight: '350 g', price: '', colIndex: 9, colLetter: 'I' },
  { id: 'marble-700', name: 'Marble Cake', weight: '700 g', price: '', colIndex: 10, colLetter: 'J' },
  { id: 'rich-plum-350', name: 'Rich Plum Cake', weight: '350 g', price: '', colIndex: 11, colLetter: 'K' },
  { id: 'rich-plum-700', name: 'Rich Plum Cake', weight: '700 g', price: '', colIndex: 12, colLetter: 'L' },
  { id: 'golden-marble-350', name: 'Golden Marble Delight', weight: '350 g', price: '', colIndex: 13, colLetter: 'M' },
  { id: 'golden-marble-700', name: 'Golden Marble Delight', weight: '700 g', price: '', colIndex: 14, colLetter: 'N' },
  { id: 'dates-carrot-350', name: 'Dates & Carrot Cake', weight: '350 g', price: '', colIndex: 15, colLetter: 'O' },
  { id: 'dates-carrot-700', name: 'Dates & Carrot Cake', weight: '700 g', price: '', colIndex: 16, colLetter: 'P' },
  { id: 'ruby-beet-350', name: 'Ruby Beet Cake', weight: '350 g', price: '', colIndex: 17, colLetter: 'Q' },
  { id: 'ruby-beet-700', name: 'Ruby Beet Cake', weight: '700 g', price: '', colIndex: 18, colLetter: 'R' },
  { id: 'pineapple-350', name: 'Tropical Pineapple Cake', weight: '350 g', price: '', colIndex: 19, colLetter: 'S' },
  { id: 'pineapple-700', name: 'Tropical Pineapple Cake', weight: '700 g', price: '', colIndex: 20, colLetter: 'T' },
  { id: 'english-fruit-350', name: 'English Fruit Cake', weight: '350 g', price: '', colIndex: 21, colLetter: 'U' },
  { id: 'english-fruit-700', name: 'English Fruit Cake', weight: '700 g', price: '', colIndex: 22, colLetter: 'V' },
  { id: 'royal-dates-nuts-350', name: 'Royal Dates & Nuts Cake', weight: '350 g', price: '', colIndex: 23, colLetter: 'W' },
  { id: 'royal-dates-nuts-700', name: 'Royal Dates & Nuts Cake', weight: '700 g', price: '', colIndex: 24, colLetter: 'X' },
  { id: 'golden-banana-350', name: 'Golden Banana Cake', weight: '350 g', price: '', colIndex: 25, colLetter: 'Y' },
  { id: 'golden-banana-700', name: 'Golden Banana Cake', weight: '700 g', price: '', colIndex: 26, colLetter: 'Z' },
  { id: 'reserve-rum-700', name: 'Reserve Rum Cake', weight: '700 g', price: '', colIndex: 27, colLetter: 'AA' },
  { id: 'royal-delight-plum-700', name: 'Royal Rich Delight Plum Cake', weight: '700 g', price: '', colIndex: 28, colLetter: 'AB' }
];

const CAKE_START_COL = 7;
const CAKE_COUNT = PRODUCT_DEFAULTS.length; // 22
const TOTAL_CAKES_COL = CAKE_START_COL + CAKE_COUNT; // 29 (AC)
const TOTAL_AMOUNT_COL = TOTAL_CAKES_COL + 1;       // 30 (AD)
const PICKUP_DATE_COL = TOTAL_CAKES_COL + 2;        // 31 (AE)
const ORDER_STATUS_COL = TOTAL_CAKES_COL + 3;       // 32 (AF)
const PAYMENT_METHOD_COL = TOTAL_CAKES_COL + 4;     // 33 (AG)
const DELIVERED_AT_COL = TOTAL_CAKES_COL + 5;       // 34 (AH)
const LAST_EDITED_AT_COL = TOTAL_CAKES_COL + 6;     // 35 (AI)
const TOTAL_SHEET_COLS = LAST_EDITED_AT_COL;       // 35

const DEFAULT_SETTINGS = {
  pickupDate: '2026-12-21',
  orderDeadline: '',
  campaignOpen: true,
  pickupLocation: '12 Apostles Church, Chemmalamattom'
};

const ORDER_HEADERS = [
  'Order ID',
  'Submitted At',
  'Name',
  'House Name',
  'Phone Number',
  'Ward Number'
].concat(
  PRODUCT_DEFAULTS.map(p => p.name + ' (' + p.weight + ')')
).concat([
  'Total Cakes',
  'Total Amount (INR)',
  'Pickup Date',
  'Order Status',
  'Payment Method',
  'Delivered At',
  'Last Edited At'
]);

function doGet(e) {
  const action = e && e.parameter ? e.parameter.action : '';
  if (action === 'config') return jsonResponse(getPublicConfig());
  if (action === 'getOrders') return jsonResponse(getOrdersList());
  return jsonResponse({ success: true, service: 'SMYM Christmas Cake Fest order service' });
}

function doPost(e) {
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (payload.action === 'submitOrder') return jsonResponse(saveOrder(payload.order));
    if (payload.action === 'getOrders') return jsonResponse(getOrdersList());
    if (payload.action === 'updateOrder') return jsonResponse(updateOrder(payload));
    if (payload.action === 'deleteOrder') return jsonResponse(deleteOrder(payload.orderId));
    if (payload.action === 'markDelivered') return jsonResponse(markOrderDelivered(payload.orderId, payload.paymentMethod));
    if (payload.action === 'markPending') return jsonResponse(markOrderPending(payload.orderId));
    return jsonResponse({ success: false, message: 'Unknown action: ' + payload.action });
  } catch (err) {
    return jsonResponse({ success: false, message: err.message || 'Could not process the request.' });
  }
}

function getOrdersSheet(ss) {
  return ss.getSheetByName('Form Responses 1') || ss.getSheetByName('Orders') || ss.insertSheet('Form Responses 1');
}

function setupSheets() {
  const ss = getSpreadsheet();

  // 1. Setup or migrate Form Responses 1 (or Orders) sheet
  const orderSheet = getOrdersSheet(ss);
  setupOrMigrateOrderSheet_(orderSheet);

  const altSheet = ss.getSheetByName('Orders');
  if (altSheet && altSheet.getName() !== orderSheet.getName()) {
    setupOrMigrateOrderSheet_(altSheet);
  }

  // 2. Setup or update Products sheet (preserving any prices already entered for matching Product IDs)
  let products = ss.getSheetByName('Products');
  if (!products) products = ss.insertSheet('Products');

  const existingPrices = {};
  const existingAvail = {};
  if (products.getLastRow() > 1) {
    const oldRows = products.getRange(2, 1, products.getLastRow() - 1, 5).getValues();
    oldRows.forEach(r => {
      if (r[0]) {
        const id = String(r[0]).trim();
        existingPrices[id] = r[3];
        existingAvail[id] = r[4];
      }
    });
  }

  const prodHeaders = ['Product ID', 'Cake Name', 'Weight', 'Price (INR)', 'Available'];
  products.clearContents();
  products.getRange(1, 1, 1, prodHeaders.length).setValues([prodHeaders]);
  products.setFrozenRows(1);
  products.getRange(1, 1, 1, prodHeaders.length)
    .setFontWeight('bold')
    .setBackground('#4b1724')
    .setFontColor('#ffffff');

  const prodRows = PRODUCT_DEFAULTS.map(p => [
    p.id,
    p.name,
    p.weight,
    existingPrices.hasOwnProperty(p.id) ? existingPrices[p.id] : p.price,
    existingAvail.hasOwnProperty(p.id) ? existingAvail[p.id] : true
  ]);
  products.getRange(2, 1, prodRows.length, 5).setValues(prodRows);
  products.setColumnWidth(1, 180);
  products.setColumnWidth(2, 220);
  products.setColumnWidth(3, 90);
  products.setColumnWidth(4, 110);
  products.setColumnWidth(5, 90);

  // 3. Setup Settings sheet
  let settings = ss.getSheetByName('Settings');
  if (!settings) settings = ss.insertSheet('Settings');
  if (settings.getLastRow() === 0) {
    const setHeaders = ['Setting', 'Value'];
    settings.getRange(1, 1, 1, setHeaders.length).setValues([setHeaders]);
    settings.setFrozenRows(1);
    settings.getRange(1, 1, 1, setHeaders.length).setFontWeight('bold').setBackground('#4b1724').setFontColor('#ffffff');
    settings.getRange(2, 1, 4, 2).setValues([
      ['pickupDate', DEFAULT_SETTINGS.pickupDate],
      ['orderDeadline', DEFAULT_SETTINGS.orderDeadline],
      ['campaignOpen', 'true'],
      ['pickupLocation', DEFAULT_SETTINGS.pickupLocation]
    ]);
  }

  // 4. Setup Live Cake Summary tab
  setupSummarySheet_(ss, orderSheet.getName());

  return 'Setup completed! Updated Products sheet with all 12 varieties (22 SKUs), order sheet headers, and live Cake Summary.';
}

function setupOrMigrateOrderSheet_(sheet) {
  if (sheet.getLastRow() === 0) {
    ensureDeliveryColumns_(sheet);
    sheet.getRange(1, 1, 1, ORDER_HEADERS.length).setValues([ORDER_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, ORDER_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#4b1724')
      .setFontColor('#ffffff');
    return;
  }

  // Detect old 8-cake sheet where 'Total Cakes' was at Col 15 and expand to 22-cake layout
  const lastCol = sheet.getLastColumn();
  const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(v => String(v || '').trim());
  const oldTotalColIdx = headerRow.indexOf('Total Cakes');
  if (oldTotalColIdx === 14) { // Col 15 (0-based 14)
    const extraCols = CAKE_COUNT - 8; // 14 new cake columns
    sheet.insertColumnsBefore(15, extraCols);

    // Remap any existing rows from old 8 cake columns into matching new cake columns
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const oldToNewIdx = {
        0: 8,  // carrot-05 -> dates-carrot-350 (col 15, offset 8 from col 7)
        1: 9,  // carrot-1 -> dates-carrot-700 (col 16, offset 9)
        2: 12, // pineapple-05 -> pineapple-350 (col 19, offset 12)
        3: 13, // pineapple-1 -> pineapple-700 (col 20, offset 13)
        4: 2,  // marble-05 -> marble-350 (col 9, offset 2)
        5: 3,  // marble-1 -> marble-700 (col 10, offset 3)
        6: 0,  // plum-05 -> classic-plum-350 (col 7, offset 0)
        7: 1   // plum-1 -> classic-plum-700 (col 8, offset 1)
      };
      const oldCakeVals = sheet.getRange(2, 7, lastRow - 1, 8).getValues();
      const newCakeVals = oldCakeVals.map(r => {
        const out = new Array(CAKE_COUNT).fill(0);
        for (let k = 0; k < 8; k++) {
          const qty = Number(r[k]) || 0;
          if (qty > 0 && oldToNewIdx.hasOwnProperty(k)) {
            out[oldToNewIdx[k]] = qty;
          }
        }
        return out;
      });
      sheet.getRange(2, CAKE_START_COL, lastRow - 1, CAKE_COUNT).setValues(newCakeVals);
    }
  }

  ensureDeliveryColumns_(sheet);
  sheet.getRange(1, 1, 1, ORDER_HEADERS.length).setValues([ORDER_HEADERS]);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, ORDER_HEADERS.length)
    .setFontWeight('bold')
    .setBackground('#4b1724')
    .setFontColor('#ffffff');
}

function ensureDeliveryColumns_(sheet) {
  const maxCols = sheet.getMaxColumns();
  if (maxCols < TOTAL_SHEET_COLS) {
    sheet.insertColumnsAfter(maxCols, TOTAL_SHEET_COLS - maxCols);
  }
  const lastCol = sheet.getLastColumn();
  if (lastCol < PAYMENT_METHOD_COL || !sheet.getRange(1, PAYMENT_METHOD_COL).getValue()) {
    sheet.getRange(1, PAYMENT_METHOD_COL).setValue('Payment Method')
      .setFontWeight('bold')
      .setBackground('#4b1724')
      .setFontColor('#ffffff');
  }
  if (lastCol < DELIVERED_AT_COL || !sheet.getRange(1, DELIVERED_AT_COL).getValue()) {
    sheet.getRange(1, DELIVERED_AT_COL).setValue('Delivered At')
      .setFontWeight('bold')
      .setBackground('#4b1724')
      .setFontColor('#ffffff');
  }
  if (lastCol < LAST_EDITED_AT_COL || !sheet.getRange(1, LAST_EDITED_AT_COL).getValue()) {
    sheet.getRange(1, LAST_EDITED_AT_COL).setValue('Last Edited At')
      .setFontWeight('bold')
      .setBackground('#4b1724')
      .setFontColor('#ffffff');
  }
}

function setupSummarySheet_(ss, orderSheetName) {
  let summary = ss.getSheetByName('Cake Summary');
  if (!summary) summary = ss.insertSheet('Cake Summary');
  summary.clear();

  // Title Banner
  summary.getRange('A1:E1').merge()
    .setValue('SMYM CHEMMALAMATTOM - CHRISTMAS CAKE FEST 2026 (LIVE BAKERY SUMMARY)')
    .setFontWeight('bold')
    .setBackground('#4b1724')
    .setFontColor('#ffffff')
    .setHorizontalAlignment('center');

  // Table Headers
  const headers = ['Product ID', 'Cake Variety', 'Weight', 'Total Boxes Ordered (Live)', 'Order Sheet Column'];
  summary.getRange(3, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold')
    .setBackground('#d7b66f')
    .setFontColor('#321b16');

  const sName = "'" + orderSheetName + "'";
  const rows = PRODUCT_DEFAULTS.map(p => [
    p.id,
    p.name,
    p.weight,
    '=SUM(' + sName + '!' + p.colLetter + '2:' + p.colLetter + ')',
    'Column ' + p.colLetter
  ]);

  const firstDataRow = 4;
  const lastDataRow = firstDataRow + rows.length - 1; // 25
  rows.push(['TOTAL', 'ALL CAKES', 'All Sizes', '=SUM(D' + firstDataRow + ':D' + lastDataRow + ')', 'Total Boxes']);
  rows.push(['REVENUE', 'GRAND TOTAL', 'INR', '=SUM(' + sName + '!AD2:AD)', 'Total Amount']);

  summary.getRange(firstDataRow, 1, rows.length, headers.length).setValues(rows);
  summary.getRange(lastDataRow + 1, 1, 2, headers.length)
    .setFontWeight('bold')
    .setBackground('#f8f1e7');

  summary.setColumnWidth(1, 180);
  summary.setColumnWidth(2, 220);
  summary.setColumnWidth(3, 90);
  summary.setColumnWidth(4, 210);
  summary.setColumnWidth(5, 130);

  // Ward distribution formula
  const wardBannerRow = lastDataRow + 5;
  summary.getRange(wardBannerRow, 1, 1, 4).merge()
    .setValue('WARD-WISE DISTRIBUTION BREAKDOWN (AUTOMATIC)')
    .setFontWeight('bold')
    .setBackground('#4b1724')
    .setFontColor('#ffffff');

  summary.getRange(wardBannerRow + 1, 1).setFormula(
    '=QUERY(' + sName + '!A1:AI, "SELECT F, COUNT(A), SUM(AC), SUM(AD) WHERE A IS NOT NULL AND F IS NOT NULL GROUP BY F ORDER BY F LABEL F \'Ward Number\', COUNT(A) \'Total Families Ordered\', SUM(AC) \'Total Cakes\', SUM(AD) \'Total Amount (INR)\'", 1)'
  );
}

function getCatalogProducts_(ss) {
  const productSheet = ss.getSheetByName('Products');
  if (productSheet && productSheet.getLastRow() > 1) {
    const rows = productSheet.getRange(2, 1, productSheet.getLastRow() - 1, 5).getValues();
    const list = rows.filter(r => r[0]).map(r => ({
      id: String(r[0]).trim(),
      name: String(r[1]).trim(),
      weight: String(r[2]).trim(),
      price: r[3] === '' ? null : Number(r[3]),
      available: String(r[4]).toLowerCase() !== 'false'
    }));
    if (list.length > 0) return list;
  }
  return PRODUCT_DEFAULTS.map(p => ({
    id: p.id,
    name: p.name,
    weight: p.weight,
    price: p.price === '' ? null : Number(p.price),
    available: true
  }));
}

function getPublicConfig() {
  const ss = getSpreadsheet();
  const products = getCatalogProducts_(ss);
  const settings = getSettings_();
  return { success: true, products: products.filter(p => p.available), settings };
}

function getOrdersList() {
  try {
    const ss = getSpreadsheet();
    const sheet = getOrdersSheet(ss);
    const lastRow = sheet.getLastRow();
    const catalogProducts = getCatalogProducts_(ss);
    if (lastRow <= 1) {
      return { success: true, orders: [], products: catalogProducts };
    }

    const lastCol = sheet.getLastColumn();
    const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(v => String(v || '').trim());
    const data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

    const catalogMap = {};
    catalogProducts.forEach(p => {
      catalogMap[p.id] = p;
    });

    // Support both new 35-col layout and legacy 21-col layout safely
    const isLegacyLayout = headerRow.indexOf('Total Cakes') === 14;
    const totalCakesCol = isLegacyLayout ? 15 : TOTAL_CAKES_COL;
    const totalAmountCol = isLegacyLayout ? 16 : TOTAL_AMOUNT_COL;
    const pickupDateCol = isLegacyLayout ? 17 : PICKUP_DATE_COL;
    const statusCol = isLegacyLayout ? 18 : ORDER_STATUS_COL;
    const paymentCol = isLegacyLayout ? 19 : PAYMENT_METHOD_COL;
    const deliveredCol = isLegacyLayout ? 20 : DELIVERED_AT_COL;
    const editedCol = isLegacyLayout ? 21 : LAST_EDITED_AT_COL;

    const specsToRead = isLegacyLayout
      ? [
          { id: 'carrot-05', name: 'Carrot Cake', weight: '½ kg', colIndex: 7 },
          { id: 'carrot-1', name: 'Carrot Cake', weight: '1 kg', colIndex: 8 },
          { id: 'pineapple-05', name: 'Pineapple Cake', weight: '½ kg', colIndex: 9 },
          { id: 'pineapple-1', name: 'Pineapple Cake', weight: '1 kg', colIndex: 10 },
          { id: 'marble-05', name: 'Marble Cake', weight: '½ kg', colIndex: 11 },
          { id: 'marble-1', name: 'Marble Cake', weight: '1 kg', colIndex: 12 },
          { id: 'plum-05', name: 'Plum Cake', weight: '½ kg', colIndex: 13 },
          { id: 'plum-1', name: 'Plum Cake', weight: '1 kg', colIndex: 14 }
        ]
      : PRODUCT_DEFAULTS;

    const orders = [];
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const orderId = String(row[0] || '').trim();
      if (!orderId) continue;

      const items = [];
      let itemsTotalCakes = 0;
      let itemsTotalAmount = 0;
      let allItemsPriced = true;
      specsToRead.forEach(spec => {
        const colIdx = spec.colIndex - 1;
        const qty = colIdx < lastCol ? (Number(row[colIdx]) || 0) : 0;
        if (qty > 0) {
          const prod = catalogMap[spec.id] || spec;
          const unitPrice = Number(prod.price) || 0;
          const subtotal = unitPrice ? unitPrice * qty : 0;
          itemsTotalCakes += qty;
          itemsTotalAmount += subtotal;
          if (!(unitPrice > 0)) allItemsPriced = false;
          items.push({
            id: spec.id,
            name: prod.name || spec.name,
            weight: prod.weight || spec.weight,
            quantity: qty,
            unitPrice: unitPrice,
            subtotal: subtotal
          });
        }
      });

      const submittedAtRaw = row[1];
      let submittedAt = '';
      if (submittedAtRaw instanceof Date) {
        submittedAt = Utilities.formatDate(submittedAtRaw, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
      } else {
        submittedAt = String(submittedAtRaw || '');
      }

      const deliveredAtRaw = lastCol >= deliveredCol ? row[deliveredCol - 1] : '';
      let deliveredAt = '';
      if (deliveredAtRaw instanceof Date) {
        deliveredAt = Utilities.formatDate(deliveredAtRaw, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
      } else {
        deliveredAt = String(deliveredAtRaw || '');
      }

      const lastEditedRaw = lastCol >= editedCol ? row[editedCol - 1] : '';
      let lastEditedAt = '';
      if (lastEditedRaw instanceof Date) {
        lastEditedAt = Utilities.formatDate(lastEditedRaw, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
      } else {
        lastEditedAt = String(lastEditedRaw || '');
      }

      orders.push({
        rowIndex: i + 2,
        orderId: orderId,
        submittedAt: submittedAt,
        name: String(row[2] || '').trim(),
        houseName: String(row[3] || '').trim(),
        phone: String(row[4] || '').trim(),
        ward: Number(row[5]) || '',
        items: items,
        totalCakes: items.length > 0 ? itemsTotalCakes : (lastCol >= totalCakesCol ? (Number(row[totalCakesCol - 1]) || 0) : 0),
        totalAmount: (items.length > 0 && allItemsPriced) ? itemsTotalAmount : (lastCol >= totalAmountCol ? (Number(row[totalAmountCol - 1]) || 0) : 0),
        pickupDate: lastCol >= pickupDateCol ? (row[pickupDateCol - 1] instanceof Date ? Utilities.formatDate(row[pickupDateCol - 1], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(row[pickupDateCol - 1] || '')) : '',
        status: lastCol >= statusCol ? String(row[statusCol - 1] || 'New').trim() : 'New',
        paymentMethod: lastCol >= paymentCol ? String(row[paymentCol - 1] || '').trim() : '',
        deliveredAt: deliveredAt,
        lastEditedAt: lastEditedAt
      });
    }

    orders.reverse();
    return { success: true, orders: orders, products: catalogProducts };
  } catch (err) {
    return { success: false, message: 'Error reading orders: ' + err.message };
  }
}

function getSheetStatusCols_(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(v => String(v || '').trim());
  const isLegacy = headerRow.indexOf('Total Cakes') === 14;
  return {
    isLegacy: isLegacy,
    statusCol: isLegacy ? 18 : ORDER_STATUS_COL,
    totalCols: isLegacy ? Math.max(lastCol, 21) : Math.max(lastCol, TOTAL_SHEET_COLS)
  };
}

function markOrderDelivered(orderId, paymentMethod) {
  if (!orderId) throw new Error('Order ID is required.');
  const method = paymentMethod === 'GPay' ? 'GPay' : 'Cash';

  const ss = getSpreadsheet();
  const sheet = getOrdersSheet(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('No orders found in sheet.');

  const cols = getSheetStatusCols_(sheet);
  if (!cols.isLegacy) ensureDeliveryColumns_(sheet);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    let targetRow = -1;
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim().toUpperCase() === String(orderId).trim().toUpperCase()) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) throw new Error('Order not found with reference: ' + orderId);

    const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');

    sheet.getRange(targetRow, cols.statusCol, 1, 3).setValues([['Delivered', method, nowStr]]);
    sheet.getRange(targetRow, 1, 1, cols.totalCols).setBackground('#d9ead3');

    return {
      success: true,
      orderId: orderId,
      status: 'Delivered',
      paymentMethod: method,
      deliveredAt: nowStr
    };
  } finally {
    lock.releaseLock();
  }
}

function markOrderPending(orderId) {
  if (!orderId) throw new Error('Order ID is required.');

  const ss = getSpreadsheet();
  const sheet = getOrdersSheet(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('No orders found in sheet.');

  const cols = getSheetStatusCols_(sheet);
  if (!cols.isLegacy) ensureDeliveryColumns_(sheet);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    let targetRow = -1;
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim().toUpperCase() === String(orderId).trim().toUpperCase()) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) throw new Error('Order not found with reference: ' + orderId);

    sheet.getRange(targetRow, cols.statusCol, 1, 3).setValues([['New', '', '']]);
    sheet.getRange(targetRow, 1, 1, cols.totalCols).setBackground('#ffffff');

    return {
      success: true,
      orderId: orderId,
      status: 'New',
      paymentMethod: '',
      deliveredAt: ''
    };
  } finally {
    lock.releaseLock();
  }
}

function deleteOrder(orderId) {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) throw new Error('Order ID is required.');

  const ss = getSpreadsheet();
  const sheet = getOrdersSheet(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('No orders found in sheet.');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    let targetRow = -1;
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim().toUpperCase() === cleanId.toUpperCase()) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) throw new Error('Order not found with reference: ' + cleanId);

    sheet.deleteRow(targetRow);

    return {
      success: true,
      orderId: cleanId,
      deleted: true
    };
  } finally {
    lock.releaseLock();
  }
}

function updateOrder(payload) {
  const orderId = String((payload && payload.orderId) || '').trim();
  if (!orderId) throw new Error('Order ID is required.');
  if (!payload || !Array.isArray(payload.items)) throw new Error('Updated cake items are required.');

  const ss = getSpreadsheet();
  const sheet = getOrdersSheet(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('No orders found in sheet.');

  setupOrMigrateOrderSheet_(sheet);

  const catalogProducts = getCatalogProducts_(ss);
  const productMap = {};
  catalogProducts.forEach(p => {
    productMap[p.id] = p;
  });

  const qtyMap = {};
  PRODUCT_DEFAULTS.forEach(p => {
    qtyMap[p.id] = 0;
  });

  let total = 0;
  let totalQty = 0;
  const seen = {};
  const updatedItems = [];

  payload.items.forEach(item => {
    const id = String((item && item.id) || '').trim();
    const qty = Number(item && item.quantity);
    if (!id || qty === 0) return;

    const p = productMap[id];
    if (!p || !qtyMap.hasOwnProperty(id)) {
      throw new Error('Unknown cake type: ' + id);
    }
    if (seen[id]) {
      throw new Error('Duplicate cake item: ' + p.name + ' (' + p.weight + ')');
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      throw new Error('Quantity for ' + p.name + ' (' + p.weight + ') must be between 1 and 99.');
    }
    const unitPrice = Number(p.price) || 0;
    if (!(unitPrice > 0)) {
      throw new Error('Price for ' + p.name + ' (' + p.weight + ') is not configured in the Products sheet.');
    }

    seen[id] = true;
    qtyMap[id] = qty;
    totalQty += qty;
    total += unitPrice * qty;
  });

  if (totalQty < 1) {
    throw new Error('An order must have at least one cake.');
  }

  PRODUCT_DEFAULTS.forEach(spec => {
    const qty = qtyMap[spec.id] || 0;
    if (qty > 0) {
      const p = productMap[spec.id] || spec;
      const unitPrice = Number(p.price) || 0;
      updatedItems.push({
        id: spec.id,
        name: p.name || spec.name,
        weight: p.weight || spec.weight,
        quantity: qty,
        unitPrice: unitPrice,
        subtotal: unitPrice * qty
      });
    }
  });

  let updatedCustomer = null;
  if (payload.customer) {
    const c = payload.customer;
    const name = cleanText_(c.name, 100);
    const phone = cleanText_(c.phone, 18);
    const houseName = cleanText_(c.houseName, 100);
    const ward = Number(c.ward);
    if (!name || !/^[0-9+() -]{7,18}$/.test(phone) || !houseName || !Number.isInteger(ward) || ward < 1 || ward > 30) {
      throw new Error('Please check the customer details (name, phone, house name, and ward 1–30).');
    }
    updatedCustomer = { name: name, houseName: houseName, phone: phone, ward: ward };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    let targetRow = -1;
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim().toUpperCase() === orderId.toUpperCase()) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) throw new Error('Order not found with reference: ' + orderId);

    const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');

    if (updatedCustomer) {
      sheet.getRange(targetRow, 3, 1, 4).setValues([[
        updatedCustomer.name,
        updatedCustomer.houseName,
        updatedCustomer.phone,
        updatedCustomer.ward
      ]]);
    }

    const rowValues = PRODUCT_DEFAULTS.map(p => qtyMap[p.id] || 0);
    rowValues.push(totalQty, total);
    sheet.getRange(targetRow, CAKE_START_COL, 1, CAKE_COUNT + 2).setValues([rowValues]);
    sheet.getRange(targetRow, LAST_EDITED_AT_COL).setValue(nowStr);

    return {
      success: true,
      orderId: orderId,
      items: updatedItems,
      totalCakes: totalQty,
      totalAmount: total,
      lastEditedAt: nowStr,
      customer: updatedCustomer
    };
  } finally {
    lock.releaseLock();
  }
}

function saveOrder(order) {
  if (!order || !order.customer || !Array.isArray(order.items)) throw new Error('Order information is incomplete.');
  const settings = getSettings_();
  if (!settings.campaignOpen) throw new Error('Pre-orders are currently closed.');
  if (settings.orderDeadline && new Date() > new Date(settings.orderDeadline + 'T23:59:59')) throw new Error('The order deadline has passed.');

  const c = order.customer;
  const name = cleanText_(c.fullName, 100);
  const phone = cleanText_(c.phone, 18);
  const house = cleanText_(c.houseName, 100);
  const ward = Number(c.ward);
  if (!name || !/^[0-9+() -]{7,18}$/.test(phone) || !house || !Number.isInteger(ward) || ward < 1 || ward > 30) {
    throw new Error('Please check your customer details and try again.');
  }
  if (order.items.length < 1 || order.items.length > PRODUCT_DEFAULTS.length) throw new Error('Please select at least one valid cake.');

  const ss = getSpreadsheet();
  const catalogProducts = getCatalogProducts_(ss);
  const productMap = {};
  catalogProducts.forEach(p => {
    productMap[p.id] = p;
  });

  const qtyMap = {};
  PRODUCT_DEFAULTS.forEach(p => {
    qtyMap[p.id] = 0;
  });

  let total = 0;
  let totalQty = 0;
  const seen = {};

  order.items.forEach(item => {
    const p = productMap[String(item.id)];
    const qty = Number(item.quantity);
    if (!p || !p.available || seen[p.id] || !Number.isInteger(qty) || qty < 1 || qty > 9 || !(Number(p.price) > 0)) {
      throw new Error('One selected cake is unavailable or does not have a confirmed price. Please refresh or contact SMYM.');
    }
    seen[p.id] = true;
    if (qtyMap.hasOwnProperty(p.id)) {
      qtyMap[p.id] = qty;
    }
    total += Number(p.price) * qty;
    totalQty += qty;
  });

  if (Number(order.total) !== total) throw new Error('The order total has changed. Please refresh the page and review your order.');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const orderId = 'SMYM-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyMMdd') + '-' + Utilities.getUuid().slice(0, 6).toUpperCase();
    const orderSheet = getOrdersSheet(ss);
    setupOrMigrateOrderSheet_(orderSheet);

    const row = [
      orderId,
      new Date(),
      name,
      house,
      phone,
      ward
    ].concat(
      PRODUCT_DEFAULTS.map(p => qtyMap[p.id] || 0)
    ).concat([
      totalQty,
      total,
      settings.pickupDate,
      'New',
      '', // Payment Method
      '', // Delivered At
      ''  // Last Edited At
    ]);

    orderSheet.appendRow(row);

    return { success: true, orderId: orderId };
  } finally {
    lock.releaseLock();
  }
}

function getSettings_() {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName('Settings');
  const result = Object.assign({}, DEFAULT_SETTINGS);
  if (sheet && sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues().forEach(r => {
      if (r[0] !== '') result[String(r[0])] = r[1];
    });
  }
  result.campaignOpen = String(result.campaignOpen).toLowerCase() === 'true';
  result.pickupDate = result.pickupDate instanceof Date ? Utilities.formatDate(result.pickupDate, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(result.pickupDate || '');
  result.orderDeadline = result.orderDeadline instanceof Date ? Utilities.formatDate(result.orderDeadline, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(result.orderDeadline || '');
  result.pickupLocation = String(result.pickupLocation || DEFAULT_SETTINGS.pickupLocation);
  return result;
}

function getSpreadsheet() {
  let id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) {
    try {
      const active = SpreadsheetApp.getActiveSpreadsheet();
      if (active) return active;
    } catch (e) {}
    throw new Error('Missing SPREADSHEET_ID in Apps Script Project Settings > Script properties.');
  }
  id = id.trim();
  const match = id.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (match) id = match[1];
  return SpreadsheetApp.openById(id);
}

function cleanText_(value, maxLength) {
  return String(value == null ? '' : value).replace(/[<>\u0000-\u001F]/g, '').trim().slice(0, maxLength);
}

function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
