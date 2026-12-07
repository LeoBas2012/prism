use rusqlite::{params, Connection, OptionalExtension, Result};
use serde::{Deserialize, Serialize};
use std::path::Path;

pub const MAX_CONTENT: usize = 4000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: String,
    pub channel_id: String,
    pub author_id: String,
    pub content: String,
    pub created_at: i64,
    pub edited_at: Option<i64>,
}

pub fn open(path: &Path) -> Result<Connection> {
    let conn = Connection::open(path)?;
    migrate(&conn)?;
    Ok(conn)
}

fn migrate(conn: &Connection) -> Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS messages (
            id         TEXT PRIMARY KEY,
            channel_id TEXT NOT NULL,
            author_id  TEXT NOT NULL,
            content    TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            edited_at  INTEGER
        );
        CREATE INDEX IF NOT EXISTS messages_by_channel ON messages (channel_id, created_at);
        CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
    )
}

/// Ultimi 200 messaggi del canale, dal più vecchio al più recente.
// shortcut: niente paginazione; aggiungerla quando un canale supera i 200 messaggi.
pub fn list(conn: &Connection, channel_id: &str) -> Result<Vec<Message>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM (SELECT id, channel_id, author_id, content, created_at, edited_at
         FROM messages WHERE channel_id = ?1 ORDER BY created_at DESC LIMIT 200)
         ORDER BY created_at",
    )?;
    let rows = stmt.query_map([channel_id], |r| {
        Ok(Message {
            id: r.get(0)?,
            channel_id: r.get(1)?,
            author_id: r.get(2)?,
            content: r.get(3)?,
            created_at: r.get(4)?,
            edited_at: r.get(5)?,
        })
    })?;
    rows.collect()
}

pub fn insert(conn: &Connection, m: &Message) -> Result<()> {
    conn.execute(
        "INSERT INTO messages VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![m.id, m.channel_id, m.author_id, m.content, m.created_at, m.edited_at],
    )?;
    Ok(())
}

/// Modifica solo se l'autore coincide. `false` se nessuna riga è cambiata.
pub fn edit(conn: &Connection, id: &str, author_id: &str, content: &str, at: i64) -> Result<bool> {
    let n = conn.execute(
        "UPDATE messages SET content = ?3, edited_at = ?4 WHERE id = ?1 AND author_id = ?2",
        params![id, author_id, content, at],
    )?;
    Ok(n == 1)
}

pub fn delete(conn: &Connection, id: &str, author_id: &str) -> Result<bool> {
    let n = conn.execute(
        "DELETE FROM messages WHERE id = ?1 AND author_id = ?2",
        params![id, author_id],
    )?;
    Ok(n == 1)
}

/// Inserisce i messaggi demo una sola volta nella vita del database.
pub fn seed(conn: &mut Connection, messages: &[Message]) -> Result<()> {
    let tx = conn.transaction()?;
    if get_kv(&tx, "seeded")?.is_none() {
        for m in messages {
            insert(&tx, m)?;
        }
        set_kv(&tx, "seeded", "1")?;
    }
    tx.commit()
}

pub fn get_kv(conn: &Connection, key: &str) -> Result<Option<String>> {
    conn.query_row("SELECT value FROM kv WHERE key = ?1", [key], |r| r.get(0))
        .optional()
}

pub fn set_kv(conn: &Connection, key: &str, value: &str) -> Result<()> {
    conn.execute(
        "INSERT INTO kv VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2",
        [key, value],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn msg(id: &str, at: i64) -> Message {
        Message {
            id: id.into(),
            channel_id: "c".into(),
            author_id: "me".into(),
            content: "ciao".into(),
            created_at: at,
            edited_at: None,
        }
    }

    fn mem() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        migrate(&c).unwrap();
        c
    }

    #[test]
    fn list_is_chronological() {
        let c = mem();
        insert(&c, &msg("b", 2)).unwrap();
        insert(&c, &msg("a", 1)).unwrap();
        let ids: Vec<_> = list(&c, "c").unwrap().into_iter().map(|m| m.id).collect();
        assert_eq!(ids, ["a", "b"]);
    }

    #[test]
    fn only_the_author_can_edit_or_delete() {
        let c = mem();
        insert(&c, &msg("a", 1)).unwrap();
        assert!(!edit(&c, "a", "altro", "x", 2).unwrap());
        assert!(!delete(&c, "a", "altro").unwrap());
        assert!(edit(&c, "a", "me", "nuovo", 2).unwrap());
        assert_eq!(list(&c, "c").unwrap()[0].content, "nuovo");
        assert!(delete(&c, "a", "me").unwrap());
        assert!(list(&c, "c").unwrap().is_empty());
    }

    #[test]
    fn seed_runs_once() {
        let mut c = mem();
        seed(&mut c, &[msg("a", 1)]).unwrap();
        delete(&c, "a", "me").unwrap();
        seed(&mut c, &[msg("a", 1)]).unwrap();
        assert!(list(&c, "c").unwrap().is_empty());
    }
}
