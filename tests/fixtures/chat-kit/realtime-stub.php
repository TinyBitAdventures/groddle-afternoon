<?php
/** A stand-in for the realtime server (php -S): keeps each signed call it gets in REALTIME_STUB_LOG and says yes. */
$call = (string) ($_GET['call'] ?? '');
$body = json_decode((string) file_get_contents('php://input'), true);
file_put_contents((string) getenv('REALTIME_STUB_LOG'), json_encode([$call, $body, ($_SERVER['HTTP_X_GRODDLE_SERVICE'] ?? '') !== '']) . "\n", FILE_APPEND);
header('Content-Type: application/json');
echo json_encode(match ($call) {
    'chat_delete' => ['status' => 'deleted', 'author' => $body['author'] ?? 0, 'text' => $body['text'] ?? '', 'room' => $body['room'] ?? ''],
    'web_say' => ($body['free'] ?? false) ? ['status' => 'sent', 'line' => ['lid' => 99, 'id' => $body['player'], 'name' => $body['name'], 'text' => $body['text'], 'at' => 1]] : ['status' => 'slow_mode', 'message' => 'Slow mode is on here. You can say your next line in 9 seconds.'],
    'greeter' => ['status' => 'sent'],
    default => ['status' => 'ok'],
});
