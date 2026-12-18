// ====save_history_v1.3.js 說明====
// 用途：生產日報表按「送出」時，把表單資料傳給 php/save_history_v1.3.php
//       存檔：report/單號_製程編號.js（覆蓋成最新）；修改紀錄：report/history/hist-單號.js（一張製單一個檔，記哪個製程哪個欄位改前改後）
// 本版修改：多送欄位中文名稱（labels）和製程中文名稱（manu_name），修改紀錄裡就看得到中文；改叫 v1.3 的 PHP（取代 v1.2）
// 怎麼接：在 m106ah.html 最後一個 </script> 後面、</body> 前面加這一行就好，不用改其他地方（用過 v1.2 的話，把 v1.2 那行換成這行）
//     <script src="js/save_history_v1.3.js"></script>
// 運作：iframe 裡的生產日報表（m106、t0005、t0010a、t0010b）按送出 → askForSubmit() 送 postMessage 給 m106ah
//       → 這支收到後呼叫 save_history()
// 用到 m106ah 已經有的變數：form（iframe 裡的表單）、num（製程編號，例如 t0009、t0010a）、data（m106a 傳來的製單和人員）、getFormData()、manu_list（js/mo.js）
// 回傳：PHP 回 ok 就不跳訊息，其他都跳「存檔失敗：原因」
// 存檔的 PHP 要放在伺服器上能跑 PHP 的地方，GitHub Pages 不能跑 PHP

window.addEventListener("message", function(event){
    if (event.origin !== window.location.origin) { return; } // 只收同一個網站的 iframe
    if (event.data && event.data.type === "click"){
        save_history();
    }
});

function save_history(){
    if (!form || !num) { alert('存檔失敗：還沒選製程'); return; }
    $.post('./php/save_history_v1.3.php', {
        m_no: document.getElementById("m_no").value, // 來源：m106ah 的 #m_no｜用途：檔名前半
        manu_code: num,                              // 來源：m106ah 的 num｜用途：檔名後半
        manu_name: get_manu_name(),                  // 來源：日報表頁面的標題｜用途：修改紀錄顯示製程中文名稱
        user: data.userid,                           // 來源：m106a 選的製表人員｜用途：記錄是誰存的
        report: JSON.stringify(getFormData(form)),   // 來源：iframe 表單｜用途：要存的內容
        labels: JSON.stringify(get_labels(form))     // 來源：iframe 表單上的欄位名稱｜用途：修改紀錄顯示欄位中文名稱
    }, function(res){
        if (res.trim() != 'ok') { alert(res.indexOf('存檔完成') == 0 ? res : '存檔失敗：' + res); return; } // 存檔完成但紀錄沒寫到時，直接顯示 PHP 的訊息
    }).fail(function(){ alert('存檔失敗：連不到 save_history_v1.3.php'); });
}

// ====get_manu_name 說明====
// 用途：拿製程中文名稱。先拿日報表頁面最上面的標題（例如「褙膠(熱熔膠)」），沒有的話拿 manu_list 的 manu_name，都沒有就回空白（PHP 會改用製程編號）
function get_manu_name(){
    var h = form.ownerDocument.querySelector('h3');
    var name = h ? clean_text(h.textContent) : '';
    if (name === '' && typeof manu_list !== 'undefined'){
        for (var i = 0; i < manu_list.length; i++){
            if ('t' + manu_list[i].manu_code === num.substring(0, 5)){ name = clean_text(manu_list[i].manu_name); break; }
        }
    }
    return name;
}

// ====get_labels 說明====
// 用途：把表單每個欄位的 name 對到畫面上的中文名稱，回傳 { "m08-18": "製程完工數量(M)", ... }
// 找法：欄位所在那一列的左邊標題（.form-label）；同一列有好幾個欄位時，再加上欄位自己的小標（勾選框的文字、前面的小 label、結果/異常說明、日期、placeholder），都沒有就寫第幾格
// 找不到就不放，PHP 會改用欄位 name
function get_labels(form){
    var labels = {};
    var els = form.querySelectorAll('[name]');
    var rows = []; // 每一列有哪些欄位名稱
    for (var i = 0; i < els.length; i++){
        var row = els[i].closest('.form-row');
        if (!row) { continue; }
        var r = rows.indexOf(row);
        if (r < 0) { rows.push(row); row.names = []; }
        if (row.names.indexOf(els[i].name) < 0) { row.names.push(els[i].name); }
    }
    for (var j = 0; j < rows.length; j++){
        var row = rows[j];
        var title_el = row.querySelector('.form-label');
        var title = title_el ? clean_text(title_el.textContent).replace(/[:：]$/, '') : '';
        var subs = [];
        for (var k = 0; k < row.names.length; k++){
            var el = row.querySelector('[name="' + row.names[k] + '"]');
            subs.push(row.names.length > 1 ? get_sub(el) : '');
        }
        for (var k = 0; k < row.names.length; k++){
            var sub = subs[k];
            if (sub !== '' && subs.indexOf(sub) !== subs.lastIndexOf(sub)){ // 同一列小標重複（例如起迄都是「時」），加第幾個
                var n = 0;
                for (var m = 0; m <= k; m++){ if (subs[m] === sub) { n++; } }
                sub = sub + '(' + n + ')';
            }
            if (sub === '' && row.names.length > 1) { sub = '第' + (k + 1) + '格'; }
            var label = (title !== '' && sub !== '') ? title + '-' + sub : (title !== '' ? title : sub);
            if (label !== '') { labels[row.names[k]] = label.substring(0, 40); }
        }
    }
    return labels;
}

// 同一列有好幾個欄位時，找這個欄位自己的小標
function get_sub(el){
    var doc = el.ownerDocument;
    if (el.id && (el.type === 'checkbox')){
        var lb = doc.querySelector('label[for="' + el.id + '"]');
        if (lb && clean_text(lb.textContent) !== '') { return clean_text(lb.textContent); } // 勾選框：後面的文字，例如「凸點」
    }
    if (el.classList.contains('select-input') || el.classList.contains('radio-input')) { return '異常說明'; } // 選「異常」或「沒有」才能填的那格
    if (el.classList.contains('checkbox-input')) { return '其他說明'; } // 勾「其他」才能填的那格
    var p = el.previousElementSibling;
    while (p){
        if (p.matches('input, select, textarea')) { break; } // 碰到別的欄位就停，不拿別人的小標
        if (p.tagName === 'LABEL' && !p.classList.contains('form-label') && !p.htmlFor) { return clean_text(p.textContent); } // 例如「工時」「廠牌」
        p = p.previousElementSibling;
    }
    var group = el.closest('.form-group');
    if ((el.tagName === 'SELECT' || el.type === 'radio') && group && group.querySelector('.select-input, .radio-input')) { return '結果'; } // 正常/異常、有/沒有 那格
    if (el.type === 'date') { return '日期'; }
    if (el.placeholder) { return clean_text(el.placeholder); } // 例如「時」「分」
    return '';
}

function clean_text(s){
    return String(s || '').replace(/\s+/g, ' ').trim();
}
