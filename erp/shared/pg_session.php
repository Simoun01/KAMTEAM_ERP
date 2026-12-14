<?php
// KAM ERP shared library - signed-in sessions in the database (online only: Vercel keeps no files).
// The cookie value is never stored, only its SHA-256; the content is encrypted with APP_KEY.
declare(strict_types=1);

final class PgSession implements SessionHandlerInterface, SessionUpdateTimestampHandlerInterface
{
    private function key(string $id): string
    {
        return hash('sha256', $id);
    }

    public function open(string $path, string $name): bool
    {
        return true;
    }

    public function close(): bool
    {
        return true;
    }

    public function validateId(string $id): bool
    {
        return (bool) db_val('SELECT 1 FROM sessions_tb1 WHERE sessions_tb1.Key1 IN (?)', [$this->key($id)]);
    }

    public function read(string $id): string
    {
        $d = db_val('SELECT Data1 FROM sessions_tb1 WHERE sessions_tb1.Key1 IN (?) AND Seen1 > DATE_SUB(NOW(), INTERVAL ' . SESSION_MAX_SECONDS . ' SECOND)', [$this->key($id)]);
        return $d === null ? '' : (string) decrypt_field($d);
    }

    public function write(string $id, string $data): bool
    {
        // PostgreSQL only, so this one is sent as it is
        $st = db()->raw('INSERT INTO "sessions_tb1" ("Key1", "Data1") VALUES (?, ?)
            ON CONFLICT ("Key1") DO UPDATE SET "Data1" = EXCLUDED."Data1", "Seen1" = EXCLUDED."Seen1"');
        return $st->execute([$this->key($id), $data === '' ? '' : encrypt_field($data)]);
    }

    public function updateTimestamp(string $id, string $data): bool
    {
        return $this->write($id, $data);
    }

    public function destroy(string $id): bool
    {
        db_exec('DELETE FROM sessions_tb1 WHERE sessions_tb1.Key1 IN (?)', [$this->key($id)]);
        return true;
    }

    public function gc(int $max): int|false
    {
        return db_exec('DELETE FROM sessions_tb1 WHERE Seen1 < DATE_SUB(NOW(), INTERVAL ' . SESSION_MAX_SECONDS . ' SECOND)');
    }
}
