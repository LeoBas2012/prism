use crate::db::{self, Message, MAX_CONTENT};
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::State;

pub struct Db(pub Mutex<Connection>);

type Reply<T> = Result<T, String>;

fn with<T>(db: State<Db>, f: impl FnOnce(&mut Connection) -> rusqlite::Result<T>) -> Reply<T> {
    let mut conn = db.0.lock().map_err(|e| e.to_string())?;
    f(&mut conn).map_err(|e| e.to_string())
}

fn check(content: &str) -> Reply<()> {
    if content.trim().is_empty() || content.chars().count() > MAX_CONTENT {
        return Err(format!("Il messaggio deve avere tra 1 e {MAX_CONTENT} caratteri"));
    }
    Ok(())
}

fn owned(changed: bool) -> Reply<()> {
    changed.then_some(()).ok_or_else(|| "Messaggio non trovato o non tuo".into())
}

#[tauri::command]
pub fn list_messages(db: State<Db>, channel_id: String) -> Reply<Vec<Message>> {
    with(db, |c| db::list(c, &channel_id))
}

#[tauri::command]
pub fn send_message(db: State<Db>, message: Message) -> Reply<()> {
    check(&message.content)?;
    with(db, |c| db::insert(c, &message))
}

#[tauri::command]
pub fn edit_message(db: State<Db>, id: String, author_id: String, content: String, edited_at: i64) -> Reply<()> {
    check(&content)?;
    owned(with(db, |c| db::edit(c, &id, &author_id, &content, edited_at))?)
}

#[tauri::command]
pub fn delete_message(db: State<Db>, id: String, author_id: String) -> Reply<()> {
    owned(with(db, |c| db::delete(c, &id, &author_id))?)
}

#[tauri::command]
pub fn seed_messages(db: State<Db>, messages: Vec<Message>) -> Reply<()> {
    with(db, |c| db::seed(c, &messages))
}

#[tauri::command]
pub fn get_kv(db: State<Db>, key: String) -> Reply<Option<String>> {
    with(db, |c| db::get_kv(c, &key))
}

#[tauri::command]
pub fn set_kv(db: State<Db>, key: String, value: String) -> Reply<()> {
    with(db, |c| db::set_kv(c, &key, &value))
}
