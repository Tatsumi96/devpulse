//! DevPulse : serveur local qui suit des dépôts git et sert les données du tableau de bord.

mod analysis;
mod api;
mod git;
mod graph;
mod projects;
mod state;
mod store;
mod watcher;

use std::hash::{DefaultHasher, Hash, Hasher};
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;

use crate::state::AppState;
use crate::store::Store;

const DEFAULT_PORT: u16 = 7878;

pub fn hash_text(text: &str) -> String {
    let mut hasher = DefaultHasher::new();
    text.hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

#[tokio::main]
async fn main() {
    let data_dir = std::env::var("DEVPULSE_DATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../data"));
    let port = std::env::var("DEVPULSE_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(DEFAULT_PORT);

    let store = match Store::open(data_dir.clone()) {
        Ok(store) => store,
        Err(error) => {
            eprintln!("[devpulse] {error}");
            std::process::exit(1);
        }
    };
    let state = Arc::new(AppState::new(store));
    tokio::spawn(watcher::run(state.clone()));

    // Écoute locale seulement : l'outil lit des dépôts privés.
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    let listener = match tokio::net::TcpListener::bind(address).await {
        Ok(listener) => listener,
        Err(error) => {
            eprintln!("[devpulse] Port {port} indisponible : {error}");
            std::process::exit(1);
        }
    };
    println!("[devpulse] API sur http://{address} — données dans {}", data_dir.display());
    if let Err(error) = axum::serve(listener, api::router(state)).await {
        eprintln!("[devpulse] Arrêt du serveur : {error}");
    }
}
