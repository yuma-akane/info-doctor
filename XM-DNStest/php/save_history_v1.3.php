<?php
// ====save_history_v1.3 說明====
// 用途：生產日報表存檔，分兩件事
//   1. 存檔：report/單號_製程編號.js，只放最新一份，每次送出直接覆蓋
//   2. 修改紀錄：report/history/hist-單號.js，一張製單一個紀錄檔，所有製程都記在裡面
//      每次送出跟舊的存檔比，記下「哪個製程、哪個欄位、改前、改後」；第一次存記成新增；沒改就不記
//      製程和欄位都記編號加中文名稱（中文名稱由前端從畫面上抓，找不到就用編號）
// 呼叫的頁面：js/save_history_v1.3.js 的 save_history()（生產日報表按「送出」時）
// 回傳：成功回傳 ok，失敗回傳錯誤訊息
// 本版修改：修改紀錄多記製程中文名稱（manu_name）和欄位中文名稱（label）（取代 v1.2）
date_default_timezone_set('Asia/Taipei');

$m_no = isset($_POST["m_no"]) ? trim($_POST["m_no"]) : '';                // 來源：m106ah 的 #m_no｜用途：檔名前半
$manu_code = isset($_POST["manu_code"]) ? trim($_POST["manu_code"]) : ''; // 來源：m106ah 的 num（例如 t0009、t0010a）｜用途：檔名後半、JS 變數名
$user = isset($_POST["user"]) ? trim($_POST["user"]) : '';                // 來源：m106a 選的製表人員代號｜用途：記錄是誰存的
$report = isset($_POST["report"]) ? $_POST["report"] : '';                // 來源：iframe 生產日報表的表單資料（JSON 字串）｜用途：要存的內容
$manu_name = isset($_POST["manu_name"]) ? clean_text($_POST["manu_name"]) : ''; // 來源：日報表頁面標題｜用途：修改紀錄的製程中文名稱
$labels = isset($_POST["labels"]) ? json_decode($_POST["labels"], true) : null; // 來源：日報表畫面上的欄位名稱（JSON 字串）｜用途：修改紀錄的欄位中文名稱

// ====檢查：檔名只留英文、數字、- 和 _，不能用 / \ .. 寫到別的資料夾====
if (!preg_match('/^[A-Za-z0-9_-]{1,30}$/', $m_no)) { echo '單號格式不對'; exit; }
if (!preg_match('/^t[0-9]{4}[ab]?$/', $manu_code)) { echo '製程編號格式不對'; exit; }
if (!preg_match('/^[A-Za-z0-9_-]{0,20}$/', $user)) { echo '人員代號格式不對'; exit; }
$report = json_decode($report, true);
if (!is_array($report)) { echo '資料格式不對'; exit; }
if ($manu_name === '') { $manu_name = $manu_code; } // 找不到中文名稱就用製程編號
$label_list = array(); // 只留格式對的欄位名稱，中文名稱只留純文字、最多 40 字
if (is_array($labels)) {
    foreach ($labels as $k => $v) {
        if (count($label_list) >= 300) { break; }
        if (!preg_match('/^[A-Za-z0-9_-]{1,40}$/', (string)$k)) { continue; }
        $v = clean_text($v);
        if ($v !== '') { $label_list[$k] = $v; }
    }
}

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

// ====讀舊的存檔（覆蓋前先讀，拿來比對）====
if (!is_dir($folder_name) && !mkdir($folder_name, 0755)) { echo '建立資料夾失敗'; exit; }
$old_report = null; // null = 第一次存
if (file_exists("$folder_name/$file_js")) {
    $old = file_get_contents("$folder_name/$file_js");
    $old = json_decode(rtrim(substr($old, strlen($var_head)), "; \r\n"), true); // 拿掉開頭的 var xxx = 和結尾的 ;
    if (!is_array($old) || !isset($old["report"]) || !is_array($old["report"])) { echo '舊存檔讀不到，沒有存'; exit; } // 舊檔壞掉就不要蓋掉
    $old_report = $old["report"];
}

// ====1. 存檔：只留最新一份，直接覆蓋====
$ok = file_put_contents("$folder_name/$file_js", $var_head . json_encode($arr, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . ";\n", LOCK_EX);
if ($ok === false) { echo '寫檔失敗'; exit; }

// ====2. 修改紀錄====
echo save_historical("$folder_name/history", $m_no, $arr, $old_report, $manu_name, $label_list);

// ====save_historical 說明====
// 紀錄檔：report/history/hist-單號.js，內容是 var history_list = [ {...}, {...} ];
// 每一筆：time、user、manu_code（製程編號）、manu_name（製程中文名稱）、action（新增 / 修改）、changes（field 欄位、label 欄位中文名稱、before 改前、after 改後）
// 寫法照 historical_v1.1.php：檔案在就讀出來加一筆，不在就新建
function save_historical($folder_H, $m_no, $arr, $old_report, $manu_name, $label_list) {
    $changes = array();
    $new_report = $arr["report"];
    $fields = array_keys($new_report);
    if ($old_report !== null) {
        $fields = array_unique(array_merge(array_keys($old_report), $fields)); // 沒勾的勾選框不會送來，所以舊的欄位也要看
    }
    foreach ($fields as $field) {
        $before = ($old_report !== null && array_key_exists($field, $old_report)) ? $old_report[$field] : '';
        $after = array_key_exists($field, $new_report) ? $new_report[$field] : '';
        if ($old_report === null && $after === '') { continue; } // 第一次存：空白欄位不記
        if (json_encode($before, JSON_UNESCAPED_UNICODE) !== json_encode($after, JSON_UNESCAPED_UNICODE)) {
            $label = isset($label_list[$field]) ? $label_list[$field] : $field; // 找不到中文名稱就用欄位 name
            array_push($changes, array("field" => $field, "label" => $label, "before" => $before, "after" => $after));
        }
    }
    if ($old_report !== null && count($changes) == 0) { return 'ok'; } // 沒改就不記

    $record = array(
        "time" => $arr["time"],
        "user" => $arr["user"],
        "manu_code" => $arr["manu_code"],
        "manu_name" => $manu_name,
        "action" => ($old_report === null) ? '新增' : '修改',
        "changes" => $changes
    );
    $var_H = 'var history_list = ';
    if (!is_dir($folder_H) && !mkdir($folder_H, 0755)) { return '存檔完成，但建立紀錄資料夾失敗'; }
    $file_H = "$folder_H/hist-$m_no.js"; // 檔名：hist-單號.js
    if (file_exists($file_H)) {
        $array = file_get_contents($file_H);
        $array = json_decode(rtrim(substr($array, strlen($var_H)), "; \r\n"), true);
        if (!is_array($array)) { return '存檔完成，但舊紀錄讀不到，紀錄沒有加'; } // 舊紀錄壞掉就不要蓋掉
        array_push($array, $record);
    } else {
        $array = array($record);
    };
    $ok = file_put_contents($file_H, $var_H . json_encode($array, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . ";\n", LOCK_EX);
    return ($ok === false) ? '存檔完成，但紀錄寫入失敗' : 'ok';
}

// ====clean_text 說明====
// 用途：前端送來的中文名稱只留純文字：拿掉 HTML 和控制字元、空白縮成一個、最多 40 字；不是正常文字就回空白
function clean_text($s) {
    if (!is_string($s)) { return ''; }
    $s = strip_tags($s);
    $s = preg_replace('/[\x00-\x1F\x7F<>]/u', '', $s);
    if ($s === null) { return ''; } // 不是正常的 UTF-8
    $s = trim(preg_replace('/\s+/u', ' ', $s));
    preg_match('/^.{0,40}/us', $s, $m);
    return isset($m[0]) ? $m[0] : '';
}
