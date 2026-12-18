<?php
// ====save_history_v1.1 說明====
// 用途：生產日報表存檔，分兩件事
//   1. 存檔：report/單號_製程編號.js，只放最新一份，每次送出直接覆蓋
//   2. 修改紀錄：report/history/單號_製程編號.js，每次送出往後加一筆（暫定寫法，之後會照 akane 的說法改）
// 呼叫的頁面：js/save_history_v1.1.js 的 save_history()（生產日報表按「送出」時）
// 回傳：成功回傳 ok，失敗回傳錯誤訊息
// 本版修改：存檔改成覆蓋，修改紀錄拆成 save_historical()（取代 v1.0 的全部往後加）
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
$file_js = $m_no . '_' . $manu_code . '.js';
$var_head = 'var ' . $manu_code . ' = ';
$arr = array(
    "m_no" => $m_no,
    "manu_code" => $manu_code,
    "user" => $user,
    "time" => date('Y-m-d H:i:s', time()),
    "report" => $report
);

// ====1. 存檔：只留最新一份，直接覆蓋====
if (!is_dir($folder_name) && !mkdir($folder_name, 0755)) { echo '建立資料夾失敗'; exit; }
$ok = file_put_contents("$folder_name/$file_js", $var_head . json_encode($arr, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . ";\n", LOCK_EX);
if ($ok === false) { echo '寫檔失敗'; exit; }

// ====2. 修改紀錄（暫定）====
$res = save_historical("$folder_name/history", $file_js, $var_head, $arr);
echo $res;

// ====save_historical 說明====
// 暫定寫法：照 historical_v1.1.php，檔案在就讀出來加一筆，不在就新建
// 之後要改紀錄的留法，只改這個函式就好
function save_historical($folder_H, $file_js, $var_head, $arr) {
    if (!is_dir($folder_H) && !mkdir($folder_H, 0755)) { return '存檔完成，但建立紀錄資料夾失敗'; }
    $file_H = "$folder_H/$file_js";
    if (file_exists($file_H)) {
        $array = file_get_contents($file_H);
        $array = rtrim(substr($array, strlen($var_head)), "; \r\n"); // 拿掉開頭的 var xxx = 和結尾的 ;
        $array = json_decode($array, true);
        if (!is_array($array)) { return '存檔完成，但舊紀錄讀不到，紀錄沒有加'; } // 舊紀錄壞掉就不要蓋掉
        array_push($array, $arr);
    } else {
        $array = array($arr);
    };
    $ok = file_put_contents($file_H, $var_head . json_encode($array, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . ";\n", LOCK_EX);
    return ($ok === false) ? '存檔完成，但紀錄寫入失敗' : 'ok';
}
