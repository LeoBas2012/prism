mod commands;
mod db;

use std::sync::Mutex;
use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let conn = db::open(&dir.join("prism.db"))?;
            app.manage(commands::Db(Mutex::new(conn)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_messages,
            commands::send_message,
            commands::edit_message,
            commands::delete_message,
            commands::seed_messages,
            commands::get_kv,
            commands::set_kv,
        ])
        .run(tauri::generate_context!())
        .expect("errore durante l'avvio di Prism");
}
