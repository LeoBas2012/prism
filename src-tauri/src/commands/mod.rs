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

/// Elenco dei programmi aperti (CSV di `tasklist`), per riconoscere il gioco. Resta nell'app.
#[cfg(not(windows))]
#[tauri::command(async)]
pub fn processes() -> Reply<String> {
    // Il riconoscimento del gioco c'è solo su Windows: altrove l'elenco è vuoto.
    Ok(String::new())
}

#[cfg(windows)]
#[tauri::command(async)]
pub fn processes() -> Reply<String> {
    let tasklist = |extra: &[&str]| -> Reply<String> {
        let mut command = std::process::Command::new("tasklist");
        command.args(["/fo", "csv", "/nh"]).args(extra);
        #[cfg(windows)]
        std::os::windows::process::CommandExt::creation_flags(&mut command, 0x0800_0000); // niente finestra nera
        let output = command.output().map_err(|e| e.to_string())?;
        Ok(String::from_utf8_lossy(&output.stdout).into_owned())
    };
    let mut list = tasklist(&[])?;
    // Il titolo della finestra è lento da leggere: solo per Java (Minecraft).
    if list.contains("\"javaw.exe\"") {
        list.push_str(&tasklist(&["/v", "/fi", "imagename eq javaw.exe"])?);
    }
    Ok(list)
}
