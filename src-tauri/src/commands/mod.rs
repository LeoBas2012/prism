use crate::db;
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::State;

pub struct Db(pub Mutex<Connection>);

type Reply<T> = Result<T, String>;

fn with<T>(db: State<Db>, f: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> Reply<T> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    f(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_kv(db: State<Db>, key: String) -> Reply<Option<String>> {
    with(db, |c| db::get_kv(c, &key))
}

#[tauri::command]
pub fn set_kv(db: State<Db>, key: String, value: String) -> Reply<()> {
    with(db, |c| db::set_kv(c, &key, &value))
}
