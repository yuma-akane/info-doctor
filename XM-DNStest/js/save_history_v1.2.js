// ====save_history_v1.2.js 說明====
// 用途：生產日報表按「送出」時，把表單資料傳給 php/save_history_v1.2.php
//       存檔：report/單號_製程編號.js（覆蓋成最新）；修改紀錄：report/history/hist-單號.js（一張製單一個檔，記哪個製程哪個欄位改前改後）
// 本版修改：改叫 v1.2 的 PHP（取代 v1.1）
// 怎麼接：在 m106ah.html 最後一個 </script> 後面、</body> 前面加這一行就好，不用改其他地方
//     <script src="js/save_history_v1.2.js"></script>
// 運作：iframe 裡的生產日報表（m106、t0005、t0010a、t0010b）按送出 → askForSubmit() 送 postMessage 給 m106ah
//       → 這支收到後呼叫 save_history()
// 用到 m106ah 已經有的變數：form（iframe 裡的表單）、num（製程編號，例如 t0009、t0010a）、data（m106a 傳來的製單和人員）、getFormData()
// 回傳：PHP 回 ok 就不跳訊息，其他都跳「存檔失敗：原因」
// 存檔的 PHP 要放在伺服器上能跑 PHP 的地方，GitHub Pages 不能跑 PHP

// ====收到送出====
window.addEventListener("message", function(event){
    if (event.origin !== window.location.origin) { return; } // 只收同一個網站的 iframe
    if (event.data && event.data.type === "click"){
        save_history();
    }
});

// ====存檔====
function save_history(){
    if (!form || !num) { alert('存檔失敗：還沒選製程'); return; }
    $.post('./php/save_history_v1.2.php', {
        m_no: document.getElementById("m_no").value, // 來源：m106ah 的 #m_no（m106a 選的製單）｜用途：檔名前半
        manu_code: num,                               // 來源：m106ah 的 num（gohtml() 點的製程）｜用途：檔名後半
        user: data.userid,                            // 來源：m106ah 的 data（m106a 選的製表人員）｜用途：記錄是誰存的
        report: JSON.stringify(getFormData(form))     // 來源：iframe 生產日報表的表單｜用途：要存的內容
    }, function(res){
        if (res.trim() != 'ok') { alert(res.indexOf('存檔完成') == 0 ? res : '存檔失敗：' + res); return; } // 存檔完成但紀錄沒寫到時，直接顯示 PHP 的訊息
    }).fail(function(){ alert('存檔失敗：連不到 save_history_v1.2.php'); });
}
