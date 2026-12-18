<?php
// ====save_history_v1.0 說明====
// 用途：把生產日報表的資料存成 JS 檔，檔名是「單號_製程編號.js」，每次送出往後加一筆
// 呼叫的頁面：js/save_history_v1.0.js 的 save_history()（生產日報表按「送出」時）
// 回傳：成功回傳 ok，失敗回傳錯誤訊息
// 寫法照 historical_v1.1.php：檔案在就讀出來加一筆，不在就新建一個
// 存的位置：XM-DNStest/report/，檔案內容是 var 製程編號 = [ {...}, {...} ];
date_default_timezone_set('Asia/Taipei');

$m_no = isset($_POST["m_no"]) ? trim($_POST["m_no"]) : '';                // 來源：m106ah 的 #m_no｜用途：檔名前半
$manu_code = isset($_POST["manu_code"]) ? trim($_POST["manu_code"]) : ''; // 來源：m106ah 的 num（例如 t0009、t0010a）｜用途：檔名後半、JS 變數名
$user = isset($_POST["user"]) ? trim($_POST["user"]) : '';                // 來源：m106a 選的製表人員代號｜用途：記錄是誰存的
$report = isset($_POST["report"]) ? $_POST["report"] : '';                // 來源：iframe 生產日報表的表單資料（JSON 字串）｜用途：要存的內容

// ====檢查：檔名只留英文、數字、- 和 _，不能用 / \ .. 寫到別的資料夾====
if (!preg_match('/^[A-Za-z0-9_-]{1,30}$/', $m_no)) { echo '單號格式不對'; exit; }
if (!preg_match('/^t[0-9]{4}[ab]?$/', $manu_code)) { echo '製程編號格式不對'; exit; }
if (!preg_match('/^[A-Za-z0-9_-]{0,20}$/', $user)) { echo '人員代號格式不對'; exit; }
$report = json_decode($report, true);
if (!is_array($report)) { echo '資料格式不對'; exit; }

$folder_name = __DIR__ . '/../report';
if (!is_dir($folder_name) && !mkdir($folder_name, 0755)) { echo '建立資料夾失敗'; exit; }
$file_name = $folder_name . '/' . $m_no . '_' . $manu_code . '.js';
$var_head = 'var ' . $manu_code . ' = ';

$arr = array(
    "m_no" => $m_no,
    "manu_code" => $manu_code,
    "user" => $user,
    "time" => date('Y-m-d H:i:s', time()),
    "report" => $report
);
if (file_exists($file_name)) {
    $array = file_get_contents($file_name);
    $array = rtrim(substr($array, strlen($var_head)), "; \r\n"); // 拿掉開頭的 var xxx = 和結尾的 ;
    $array = json_decode($array, true);
    if (!is_array($array)) { echo '舊檔讀不到，沒有存'; exit; } // 舊檔壞掉就不要蓋掉
    array_push($array, $arr);
} else {
    $array = array($arr);
};
$ok = file_put_contents($file_name, $var_head . json_encode($array, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . ";\n", LOCK_EX);
echo ($ok === false) ? '寫檔失敗' : 'ok';
