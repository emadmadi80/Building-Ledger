(function () {
  'use strict';
  var MAX_FILES = 2, MAX_BYTES = 2 * 1024 * 1024, MAX_WIDTH = 1000, TARGET = 300 * 1024, QUALITY = 0.3;
  var EXT = /\.(jpe?g|png|img|heic|webp)$/i, DB_NAME = 'building-ledger-receipts-v1', STORE = 'images';
  var draft = { items: [], processing: false, error: '' }, cache = {}, dbPromise = null;
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var copy = function (items) { return (items || []).map(function (x) { return Object.assign({}, x); }); };
  var statusText = function (x) { return x.status === 'uploaded' ? 'مرفوعة' : x.status === 'needs-upload' ? 'تحتاج للرفع' : 'محلية'; };
  var statusClass = function (x) { return x.status === 'uploaded' ? 't-ok' : x.status === 'needs-upload' ? 't-mid' : 't-bal'; };
  var db = function () {
    if (dbPromise) return dbPromise;
    if (!window.indexedDB) return Promise.resolve(null);
    dbPromise = new Promise(function (resolve) {
      var req; try { req = indexedDB.open(DB_NAME, 1); } catch (_) { resolve(null); return; }
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' }); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
    });
    return dbPromise;
  };
  var put = function (item) {
    if (!item || !item.data) return Promise.resolve(false);
    cache[item.id] = item.data;
    return db().then(function (database) {
      if (!database) return false;
      return new Promise(function (resolve) {
        var tx = database.transaction(STORE, 'readwrite'), req = tx.objectStore(STORE).put({ id: item.id, data: item.data, type: item.type, name: item.name, addedAt: item.addedAt });
        req.onsuccess = function () { resolve(true); }; req.onerror = function () { resolve(false); };
      });
    });
  };
  var load = function (id) {
    if (cache[id]) return Promise.resolve(cache[id]);
    return db().then(function (database) {
      if (!database) return '';
      return new Promise(function (resolve) {
        var req = database.transaction(STORE, 'readonly').objectStore(STORE).get(id);
        req.onsuccess = function () { var row = req.result; cache[id] = row && row.data || ''; resolve(cache[id] || ''); };
        req.onerror = function () { resolve(''); };
      });
    });
  };
  var persist = function (item) {
    return put(item).then(function (stored) {
      if (stored) { item.storage = 'indexeddb'; item.storageKey = item.id; delete item.data; }
      return item;
    });
  };
  var remove = function (id) {
    if (!id) return Promise.resolve(false);
    delete cache[id];
    return db().then(function (database) {
      if (!database) return false;
      return new Promise(function (resolve) {
        var tx = database.transaction(STORE, 'readwrite'), req = tx.objectStore(STORE).delete(id);
        req.onsuccess = function () { resolve(true); }; req.onerror = function () { resolve(false); };
      });
    });
  };
  var clearAll = function () {
    cache = {};
    return db().then(function (database) {
      if (!database) return false;
      return new Promise(function (resolve) {
        var tx = database.transaction(STORE, 'readwrite'), req = tx.objectStore(STORE).clear();
        req.onsuccess = function () { resolve(true); }; req.onerror = function () { resolve(false); };
      });
    });
  };
  var getData = function (item) { return item && item.data || (item && item.storageKey && cache[item.storageKey]) || ''; };
  var hydrate = function (items) {
    var list = items || [], tasks = [];
    list.forEach(function (item) {
      if (item.data && !item.storageKey) tasks.push(persist(item));
      else if (item.storageKey) tasks.push(load(item.storageKey));
    });
    return Promise.all(tasks).then(function () { return list; });
  };
  var field = function () { return '<div class="receipt-field"><label>صور الفاتورة (حتى صورتين)</label><p class="hint">الصيغ: JPG/JPEG وPNG وIMG وHEIC وWebP. الحد الأقصى للصورة قبل الضغط 2 ميجابايت، وسيتم ضغطها تلقائيًا إلى عرض 1000px وجودة 30% تقريبًا وحجم مستهدف أقل من 300 كيلوبايت.</p><input id="e_receipts" type="file" accept=".jpg,.jpeg,.png,.img,.heic,.webp,image/jpeg,image/png,image/webp,image/heic" multiple capture="environment"><div id="receipt_preview"></div></div>'; };
  var readImage = function (file) {
    return new Promise(function (resolve, reject) {
      if (file.size > MAX_BYTES) { reject(new Error('حجم صورة الفاتورة أكبر من 2 ميجابايت: ' + file.name)); return; }
      if (!EXT.test(file.name)) { reject(new Error('صيغة غير مدعومة: ' + file.name)); return; }
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { try { var scale = Math.min(1, MAX_WIDTH / img.naturalWidth), canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale)); var ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height); var q = QUALITY, data = canvas.toDataURL('image/jpeg', q); while (data.length * 0.75 > TARGET && q > 0.12) { q = Math.max(0.12, q - 0.06); data = canvas.toDataURL('image/jpeg', q); } URL.revokeObjectURL(url); resolve({ id: 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7), name: file.name, type: 'image/jpeg', size: Math.round(data.length * 0.75), width: canvas.width, height: canvas.height, quality: q, data: data, status: window.DriveBackup && window.DriveBackup.getBackupSettings && window.DriveBackup.getBackupSettings().uploadReceipts ? 'needs-upload' : 'local', addedAt: Date.now() }); } catch (e) { URL.revokeObjectURL(url); reject(e); } };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('تعذّر قراءة الصورة ' + file.name + '؛ قد لا يدعم المتصفح ترميز HEIC. حوّلها إلى JPG أو PNG ثم أعد المحاولة.')); }; img.src = url;
    });
  };
  var render = function () { var box = document.querySelector('#receipt_preview'); if (!box) return; box.innerHTML = draft.error ? '<div class="note receipt-error">' + esc(draft.error) + '</div>' : ''; if (draft.processing) box.innerHTML += '<p class="hint">جارٍ ضغط ونقل صور الفواتير إلى التخزين الآمن...</p>'; box.innerHTML += draft.items.map(function (x, i) { var src = getData(x); return '<div class="receipt-item">' + (src ? '<img src="' + src + '" alt="معاينة فاتورة">' : '<span class="receipt-missing">صورة محفوظة محليًا</span>') + '<div class="receipt-meta"><b>' + esc(x.name || 'صورة فاتورة') + '</b><small>' + Math.round((x.size || 0) / 1024) + ' ك.ب · ' + statusText(x) + '</small></div><button type="button" class="mini t-no" data-receipt-remove="' + i + '">حذف</button></div>'; }).join(''); };
  var mount = function (existing) { draft = { items: copy(existing), processing: true, error: '' }; render(); hydrate(draft.items).then(function () { draft.processing = false; render(); }).catch(function () { draft.processing = false; render(); }); };
  var add = function (files) { var list = Array.prototype.slice.call(files || []), room = MAX_FILES - draft.items.length; draft.error = ''; if (!list.length) return; if (window.toast) window.toast('يمكن إضافة صورتين فقط لكل مصروف، والحد الأقصى للصورة قبل الضغط 2 ميجابايت.'); if (list.length > room) { draft.error = 'يمكن إضافة صورتين فقط لكل مصروف. تم تجاهل الصور الزائدة.'; list = list.slice(0, room); } if (!list.length) { render(); return; } draft.processing = true; render(); list.reduce(function (chain, file) { return chain.then(function () { return readImage(file).then(function (item) { return persist(item).then(function () { draft.items.push(item); }); }, function (e) { draft.error = e.message; }); }); }, Promise.resolve()).then(function () { draft.processing = false; render(); }); };
  var get = function () { return copy(draft.items); };
  var ready = function () { return !draft.processing; };
  var preview = function (item) { var id = item.storageKey || item.id, overlay = document.createElement('div'); overlay.className = 'receipt-lightbox'; overlay.innerHTML = '<div class="receipt-lightbox-panel"><button class="receipt-lightbox-close" aria-label="إغلاق">✕</button><h3>' + esc(item.name || 'صورة فاتورة') + '</h3><div class="receipt-lightbox-image"><span>جارٍ تحميل الصورة...</span></div><div class="receipt-lightbox-actions"><button class="btn g receipt-download">تنزيل</button><button class="btn g receipt-share">مشاركة</button></div></div>'; document.body.appendChild(overlay); var imgBox = overlay.querySelector('.receipt-lightbox-image'); load(id).then(function (data) { if (!data) { imgBox.textContent = 'تعذّر تحميل الصورة من التخزين المحلي.'; return; } var img = document.createElement('img'); img.src = data; img.alt = item.name || 'صورة فاتورة'; imgBox.innerHTML = ''; imgBox.appendChild(img); overlay.querySelector('.receipt-download').onclick = function () { var a = document.createElement('a'); a.href = data; a.download = item.name || 'receipt.jpg'; a.click(); }; overlay.querySelector('.receipt-share').onclick = function () { if (navigator.share) { navigator.share({ title: 'صورة فاتورة', text: item.name || 'صورة فاتورة' }).catch(function () {}); } else if (window.toast) window.toast('المشاركة غير متاحة في هذا المتصفح'); }; }); overlay.querySelector('.receipt-lightbox-close').onclick = function () { overlay.remove(); }; overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); }; };
  var gallery = function (items) { return (items || []).length ? '<div class="receipt-gallery">' + items.map(function (x) { var src = getData(x); return '<button type="button" class="receipt-thumb" data-receipt-open="' + esc(x.storageKey || x.id) + '"><span>' + (src ? '<img src="' + src + '" alt="صورة فاتورة">' : '<span class="receipt-missing">معاينة</span>') + '</span><span class="tag ' + statusClass(x) + '">' + statusText(x) + '</span></button>'; }).join('') + '</div>' : '<p class="hint">لا توجد صور فاتورة.</p>'; };
  document.addEventListener('change', function (e) { if (e.target.id === 'e_receipts') { add(e.target.files); e.target.value = ''; } });
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-receipt-remove]'); if (b) { var rem = draft.items.splice(+b.dataset.receiptRemove, 1)[0]; if (rem) remove(rem.storageKey || rem.id); draft.error = ''; render(); return; } var p = e.target.closest('[data-receipt-open]'); if (p) { var item = (window.S && (window.S.exp || []).map(function (x) { return x.receipts || []; }).reduce(function (a, b) { return a.concat(b); }, []).filter(function (x) { return (x.storageKey || x.id) === p.dataset.receiptOpen; })[0]) || { id: p.dataset.receiptOpen, storageKey: p.dataset.receiptOpen }; preview(item); } });
  window.ReceiptImages = { MAX_FILES: MAX_FILES, MAX_BYTES: MAX_BYTES, TARGET: TARGET, QUALITY: QUALITY, field: field, mount: mount, get: get, ready: ready, gallery: gallery, statusText: statusText, hydrate: hydrate, getDataSync: getData, remove: remove, clearAll: clearAll };
})();
