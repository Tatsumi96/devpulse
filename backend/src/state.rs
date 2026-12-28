//! État partagé : magasin de données et caches de calcul par projet.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use crate::analysis::{self, CodeStats};
use crate::git::{self, Commit};
use crate::store::{Project, Store};

/// Historique analysé pour une empreinte donnée de HEAD et des refs.
struct HistoryCache {
    key: String,
    commits: Arc<Vec<Commit>>,
}

/// Lignes de code, valables tant que l'historique et l'arbre de travail ne changent pas.
struct CodeCache {
    key: String,
    stats: Arc<CodeStats>,
}

pub struct AppState {
    pub store: Mutex<Store>,
    history: Mutex<HashMap<String, HistoryCache>>,
    code: Mutex<HashMap<String, CodeCache>>,
}

pub struct Snapshot {
    pub project: Project,
    pub repo: PathBuf,
    pub fingerprint: String,
    pub commits: Arc<Vec<Commit>>,
    tree_key: String,
}

impl AppState {
    pub fn new(store: Store) -> Self {
        Self { store: Mutex::new(store), history: Mutex::default(), code: Mutex::default() }
    }

    pub fn project(&self, id: &str) -> Option<Project> {
        self.store.lock().ok()?.project(id)
    }

    /// Lit l'état courant du dépôt ; l'historique n'est relu que s'il a changé.
    pub fn snapshot(&self, id: &str) -> Result<Snapshot, String> {
        let project = self.project(id).ok_or("Projet inconnu.")?;
        let repo = PathBuf::from(&project.path);
        if !repo.exists() {
            return Err(format!("Le dossier {} n'existe plus.", project.path));
        }
        let (history_key, tree_key) = git::fingerprints(&repo)?;

        let cached = self
            .history
            .lock()
            .ok()
            .and_then(|map| map.get(id).filter(|c| c.key == history_key).map(|c| c.commits.clone()));
        let commits = match cached {
            Some(commits) => commits,
            None => {
                let commits = Arc::new(git::commits(&repo)?);
                if let Ok(mut map) = self.history.lock() {
                    map.insert(id.to_owned(), HistoryCache { key: history_key.clone(), commits: commits.clone() });
                }
                commits
            }
        };
        Ok(Snapshot {
            fingerprint: crate::hash_text(&format!("{history_key}{tree_key}")),
            project,
            repo,
            commits,
            tree_key: format!("{history_key}{tree_key}"),
        })
    }

    pub fn code_stats(&self, snapshot: &Snapshot) -> Result<Arc<CodeStats>, String> {
        let id = &snapshot.project.id;
        let cache_key = format!("{}{:?}", snapshot.tree_key, snapshot.project.areas.iter().map(|a| &a.prefixes).collect::<Vec<_>>());
        if let Some(stats) = self.code.lock().ok().and_then(|m| m.get(id).filter(|c| c.key == cache_key).map(|c| c.stats.clone())) {
            return Ok(stats);
        }
        let tracked = git::tracked_files(&snapshot.repo)?;
        let stats = Arc::new(analysis::code_stats(&snapshot.project, &snapshot.repo, &tracked, &snapshot.commits));
        if let Ok(mut map) = self.code.lock() {
            map.insert(id.clone(), CodeCache { key: cache_key, stats: stats.clone() });
        }
        Ok(stats)
    }

    pub fn forget(&self, id: &str) {
        if let Ok(mut map) = self.history.lock() {
            map.remove(id);
        }
        if let Ok(mut map) = self.code.lock() {
            map.remove(id);
        }
    }
}
